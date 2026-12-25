// How the lower jaw moves: one rigid motion of the mandible from three controls — opening, forwards, sideways.
// Pure maths, shared by the builder that checks it on the model (tools/jaw/build.ts) and the app (JawLayer).
//
// Each condyle glides along its own path (`path`: forward cm → how far it goes down, measured on the model so that the
// condyle keeps its distance to the fossa and the articular eminence); the jaw then turns about the line through both
// condyles. Sideways: the condyle of the side the jaw moves to stays and turns, the other one glides forwards.
import * as THREE from 'three';

export interface JawData {
  /** centre of the left condyle at rest (cm); the right one is its mirror image */
  condyle: [number, number, number];
  /** lower central incisors: the point that is traced */
  incisor: [number, number, number];
  /** glide path of a condyle: [forwards, down] in cm, from rest to its furthest point */
  path: [number, number][];
  /** rotation at full opening (rad) */
  turn: number;
  /** glide at full opening, at full protrusion, and of the balancing side at full sideways movement (cm) */
  glide: { open: number; forward: number; side: number };
  /** the disc at a condylar glide of i/12 of the path: forwards, down (cm), tipped (rad, about the condyle's centre) */
  disc?: [number, number, number][];
  /** small opening (rad) the front teeth need to pass each other: at full protrusion, at full sideways movement */
  clear: { forward: number; side: number };
}
export interface JawPose {
  /** 0 = teeth together … 1 = wide open */
  open: number;
  /** 0 … 1 */
  forward: number;
  /** −1 = to the patient's right … 1 = to the left */
  side: number;
}
export const JAW_REST: JawPose = { open: 0, forward: 0, side: 0 };

/** Share of the glide at an opening o: the condyle glides from the start, but the first part of opening is mostly
 *  rotation and most of the glide comes later. */
export const glideShare = (o: number) => o * o * (1.6 - 0.6 * o);

function along(d: JawData, s: number): THREE.Vector3 {
  const p = d.path, L = p[p.length - 1][0];
  const x = Math.min(1, Math.max(0, s / L)) * (p.length - 1), i = Math.min(p.length - 2, Math.floor(x)), f = x - i;
  return new THREE.Vector3(0, -(p[i][1] + (p[i + 1][1] - p[i][1]) * f), Math.min(s, L));
}

/** Where the condyle centres are, and the matrix that moves the mandible, in a pose. */
export function jawMotion(d: JawData, j: JawPose) {
  const open = Math.min(1, Math.max(0, j.open));
  // wide open there is little room left to glide further
  const room = 1 - 0.85 * glideShare(open);
  const both = d.glide.open * glideShare(open) + d.glide.forward * j.forward * room;
  const sideL = d.glide.side * Math.max(0, -j.side) * room * (1 - 0.7 * j.forward), sideR = d.glide.side * Math.max(0, j.side) * room * (1 - 0.7 * j.forward);
  const L0 = new THREE.Vector3(...d.condyle), R0 = new THREE.Vector3(-d.condyle[0], d.condyle[1], d.condyle[2]);
  const L = L0.clone().add(along(d, both + sideL)), R = R0.clone().add(along(d, both + sideR));
  // the condylar axis (right → left) before and after
  const a0 = L0.clone().sub(R0).normalize(), a1 = L.clone().sub(R).normalize();
  const turn = d.turn * open + d.clear.forward * j.forward * (1 - open) + d.clear.side * Math.abs(j.side) * (1 - open);
  const q = new THREE.Quaternion().setFromAxisAngle(a1, turn).multiply(new THREE.Quaternion().setFromUnitVectors(a0, a1));
  // held at the condyle that glides less (the working side turns in place), or at the middle
  const w = 0.5 + 0.5 * Math.max(-1, Math.min(1, j.side * 4));
  const from = R0.clone().lerp(L0, w), to = R.clone().lerp(L, w);
  const m = new THREE.Matrix4().makeRotationFromQuaternion(q);
  const p = to.clone().sub(from.applyMatrix4(m));
  m.setPosition(p);
  return { matrix: m, left: L, right: R, turn, glideL: both + sideL, glideR: both + sideR };
}
export const incisorAt = (d: JawData, j: JawPose) => new THREE.Vector3(...d.incisor).applyMatrix4(jawMotion(d, j).matrix);

/** How a disc moves when its condyle has glided `glide` cm (the condyle turning under it does not move it). */
export function discMatrix(d: JawData, glide: number, side: 'left' | 'right'): THREE.Matrix4 {
  const t = d.disc!, L = d.path[d.path.length - 1][0];
  const x = Math.min(1, Math.max(0, glide / L)) * (t.length - 1), i = Math.min(t.length - 2, Math.floor(x)), f = x - i;
  const [dz, dy, phi] = [0, 1, 2].map((k) => t[i][k] + (t[i + 1][k] - t[i][k]) * f);
  const c = new THREE.Vector3(side === 'left' ? d.condyle[0] : -d.condyle[0], d.condyle[1], d.condyle[2]);
  return new THREE.Matrix4()
    .makeTranslation(c.x, c.y - dy, c.z + dz)
    .multiply(new THREE.Matrix4().makeRotationX(phi))
    .multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z));
}

// ---------------------------------------------------------------- what a guide step says about it (guides.ts)
export type JawAxis = 'open' | 'forward' | 'side';
export interface JawStep {
  /** the pose the step shows (and holds when not playing) */
  pose: Partial<JawPose>;
  /** played to and fro from `from` (default: teeth together) to `pose`; "chew" = a chewing cycle */
  play?: 'to-fro' | 'both-sides' | 'chew';
  from?: Partial<JawPose>;
  /** sliders offered */
  controls?: JawAxis[];
  /** lines drawn: the path of the lower front teeth, of the condyle */
  trace?: ('incisor' | 'condyle')[];
}

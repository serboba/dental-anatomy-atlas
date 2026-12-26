// Rigid motions of surgery pieces — one definition for the collision checks (tools/surgery/mechanics.ts) and
// the animation (src/atlas/SurgeryLayer.tsx), so what is checked is exactly what is shown.
import * as THREE from 'three';
import type { Vec3 } from '../anatomy/frame';

export interface Motion {
  offsets: Vec3[];
  axis: Vec3;
  degrees: number;
}

/** Pose (as a matrix) at progress s ∈ [0, 1]: moved along the offsets, turned about `axis` through `pivot`
 *  (the turn is complete by s = 0.625, while the piece is still close to its place). */
export function poseAt(mo: Motion, pivot: THREE.Vector3 | Vec3, s: number): THREE.Matrix4 {
  const pv = Array.isArray(pivot) ? new THREE.Vector3(...pivot) : pivot;
  const n = mo.offsets.length;
  const k = Math.min(n - 1.0001, Math.max(0, s * (n - 1)));
  const i = Math.floor(k);
  const a = new THREE.Vector3(...mo.offsets[i]);
  const b = new THREE.Vector3(...mo.offsets[Math.min(i + 1, n - 1)]);
  const off = a.lerp(b, k - i);
  const rot = new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(...mo.axis).normalize(), THREE.MathUtils.degToRad(mo.degrees * Math.min(1, s * 1.6)));
  return new THREE.Matrix4().makeTranslation(pv.x + off.x, pv.y + off.y, pv.z + off.z).multiply(rot).multiply(new THREE.Matrix4().makeTranslation(-pv.x, -pv.y, -pv.z));
}

/** Simple extraction: where the tooth is in a visual state — rocked while it is loosened (`luxate` 0→1 plays two
 *  cheek–tongue rocks and ends back in place), lifted along its way out (`wholeOut`), and finally turned about
 *  `inspect.axis` through its centre there to show the root (`inspect`). Same function for the checks
 *  (tools/surgery/extraction.ts) and the animation (src/atlas/SurgeryLayer.tsx). */
export function extractionPose(
  whole: Motion & { pivot: Vec3 },
  lux: { axis: Vec3; pivot: Vec3; degrees: number },
  insp: { axis: Vec3; degrees: number },
  vs: { luxate?: number; wholeOut?: number; inspect?: number },
): THREE.Matrix4 {
  const l = vs.luxate ?? 0;
  const rock = l > 0 && l < 1 ? lux.degrees * Math.sin(Math.PI * l) * Math.sin(4 * Math.PI * l) : 0;
  const lp = new THREE.Vector3(...lux.pivot);
  const mL = new THREE.Matrix4()
    .makeTranslation(lp.x, lp.y, lp.z)
    .multiply(new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(...lux.axis).normalize(), THREE.MathUtils.degToRad(rock)))
    .multiply(new THREE.Matrix4().makeTranslation(-lp.x, -lp.y, -lp.z));
  const mW = poseAt(whole, whole.pivot, vs.wholeOut ?? 0);
  const i = vs.inspect ?? 0;
  if (i <= 0) return mW.multiply(mL);
  const end = whole.offsets[whole.offsets.length - 1];
  const c = new THREE.Vector3(whole.pivot[0] + end[0], whole.pivot[1] + end[1], whole.pivot[2] + end[2]);
  const mI = new THREE.Matrix4()
    .makeTranslation(c.x, c.y, c.z)
    .multiply(new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(...insp.axis).normalize(), THREE.MathUtils.degToRad(insp.degrees * i)))
    .multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z));
  return mI.multiply(mW).multiply(mL);
}

/** A flap peeled off the bone (Caldwell-Luc), one column of it: `h` the point of its base on the bone side, `a` the axis
 *  the tissue bends about there, `d` the direction from the base to the free edge along the bone, `S` its length. */
export interface PeelFrame {
  h: THREE.Vector3;
  a: THREE.Vector3;
  d: THREE.Vector3;
  S: number;
}
/** Length over which the lifted tissue bends (cm): a soft roll, not a fold. */
export const PEEL_BEND = 0.5;
/** How much of the lift is gone once the flap lies folded back (the rest keeps its ends off the bone). */
export const LIFT_OFF = 0.65;
const sstep = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};
/** Where the flap still holds to the bone at progress F (distance from its base): the peeling front runs from the free
 *  edge (F = 0) up to the base (F ≥ 0.85). */
export const peelFront = (F: number, S: number) => S * (1 - sstep(0, 0.85, F));
export const peelTurn = (F: number, turn: number) => turn * sstep(0, 0.75, F);
/** Position of a flap point at progress F ∈ [0, 1]. The shader in SurgeryLayer.tsx (patch, `localHinge`) computes the
 *  same, so what the kit checks is what is shown. `lift`: on its
 *  way the freed part is also held off the bone by this much (over a ridge); mostly gone again when the flap lies folded back. */
export function peelPoint(p: THREE.Vector3, f: PeelFrame, turn: number, F: number, lift?: THREE.Vector3): THREE.Vector3 {
  const v = p.clone().sub(f.h);
  const s = v.dot(f.d), sf = peelFront(F, f.S), t = s - sf;
  if (F <= 0 || t <= 0 || turn <= 0) return p.clone();
  const th = Math.max(1e-4, peelTurn(F, turn)), k = th / PEEL_BEND;
  const phi = k * Math.min(t, PEEL_BEND), rest = Math.max(0, t - PEEL_BEND);
  const e = new THREE.Vector3().crossVectors(f.a, f.d);
  const w = v.addScaledVector(f.d, -s).applyAxisAngle(f.a, phi);
  const q = f.h
    .clone()
    .addScaledVector(f.d, sf + Math.sin(phi) / k + rest * Math.cos(phi))
    .addScaledVector(e, (1 - Math.cos(phi)) / k + rest * Math.sin(phi))
    .add(w);
  return lift ? q.addScaledVector(lift, sstep(0, 0.5 * PEEL_BEND, t) * (1 - LIFT_OFF * sstep(0.6, 1, F))) : q;
}

const mixTo = (a: number, b: number, t: number) => a + (b - a) * t;
/** One drill going down to its mark and out again (implant): `tip` is its depth as a share of the bed's length (negative:
 *  above the ridge), `hole` the depth reached so far. It is drawn back a little three times on the way (cooling). */
export function drillCycle(t: number): { tip: number; hole: number } {
  if (t <= 0) return { tip: -1.2, hole: 0 };
  if (t < 0.15) return { tip: mixTo(-0.9, 0, sstep(0, 0.15, t)), hole: 0 };
  if (t < 0.68) {
    const x = (t - 0.15) / 0.53;
    // down in three bites, each followed by a short way back
    const bite = Math.min(2, Math.floor(x * 3)), f = x * 3 - bite;
    const from = bite / 3, to = (bite + 1) / 3;
    const down = f < 0.72 ? mixTo(from, to, sstep(0, 0.72, f)) : to;
    const back = bite < 2 && f >= 0.72 ? 0.16 * Math.sin((Math.PI * (f - 0.72)) / 0.28) : 0;
    return { tip: down - back, hole: down };
  }
  return { tip: mixTo(1, -0.9, sstep(0.68, 1, t)), hole: 1 };
}
/** The bed in a visual state: the widths that are open (radius, depth as a share of the length) and the drill at work. */
export function bedAt(drills: number[], vs: { drill?: number; widen?: number }): { holes: { k: number; depth: number }[]; tool: { k: number; tip: number } | null } {
  const p = vs.drill ?? 0, w = vs.widen ?? 0;
  if (p <= 0) return { holes: [], tool: null };
  if (p < 1) {
    const c = drillCycle(p);
    return { holes: c.hole > 0 ? [{ k: 0, depth: c.hole }] : [], tool: { k: 0, tip: c.tip } };
  }
  const n = drills.length - 1;
  if (w <= 0) return { holes: [{ k: 0, depth: 1 }], tool: null };
  if (w >= 1) return { holes: [{ k: n, depth: 1 }], tool: null };
  const i = Math.min(n - 1, Math.floor(w * n));
  const c = drillCycle(w * n - i);
  const holes = [{ k: i, depth: 1 }];
  if (c.hole > 0) holes.unshift({ k: i + 1, depth: c.hole });
  return { holes, tool: { k: i + 1, tip: c.tip } };
}
/** The implant on its way in: height above its place (cm) and turns still to go (0.8 mm per turn once it bites). */
export function fixtureAt(t: number, length: number): { up: number; turn: number } {
  const up = t < 0.22 ? mixTo(length + 1.1, length, sstep(0, 0.22, t)) : length * (1 - sstep(0.22, 0.92, t));
  return { up, turn: (Math.min(up, length) / 0.08) * 2 * Math.PI };
}

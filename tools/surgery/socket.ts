// The neck and the socket of an erupted lower tooth, measured on the model (shared by extraction.ts and sectioned.ts).
import * as THREE from 'three';
import type { MeshBVH } from 'three-mesh-bvh';
import type { Vec3 } from '../../src/anatomy/frame.ts';
import { bladeAt } from '../../src/surgery/motion.ts';

const r3 = (v: THREE.Vector3): Vec3 => [+v.x.toFixed(4), +v.y.toFixed(4), +v.z.toFixed(4)];

export interface ToothShape {
  /** points of the tooth's outer surface */
  pts: THREE.Vector3[];
  pivot: THREE.Vector3;
  ax: THREE.Vector3;
  buccal: THREE.Vector3;
  mesial: THREE.Vector3;
  bvh: MeshBVH;
  inside: (p: THREE.Vector3) => boolean;
  box: THREE.Box3;
}
export const BINS = 48;
const heightOf = (s: ToothShape) => (p: THREE.Vector3) => p.clone().sub(s.pivot).dot(s.ax);

/** `steady`: directions where the gum was only met far below the rest (between the roots, a neighbour) count as gaps. */
export function gumMargin(s: ToothShape, gumBvh: MeshBVH, steady = false) {
  const { pts, pivot, ax, buccal, mesial } = s;
  const hOf = heightOf(s), hMax = Math.max(...pts.map(hOf));
  // ---- the gum margin all round the neck: where the tooth surface meets the gingiva, highest point per direction
  const top: (THREE.Vector3 | null)[] = new Array(BINS).fill(null);
  const ang = (p: THREE.Vector3) => {
    const r = p.clone().sub(pivot).projectOnPlane(ax);
    return Math.atan2(r.dot(mesial), r.dot(buccal));
  };
  const tmp = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 };
  for (const p of pts) {
    if (!gumBvh.closestPointToPoint(p, tmp, 0, 0.04)) continue;
    const b = ((Math.floor(((ang(p) + Math.PI) / (2 * Math.PI)) * BINS) % BINS) + BINS) % BINS;
    if (!top[b] || hOf(p) > hOf(top[b]!)) top[b] = p.clone();
  }
  if (steady) {
    const hs = top.filter(Boolean).map((p) => hOf(p!)).sort((a, b) => a - b), mid = hs[hs.length >> 1];
    for (let b = 0; b < BINS; b++) if (top[b] && Math.abs(hOf(top[b]!) - mid) > 0.3) top[b] = null;
  }
  const have = top.filter(Boolean).length;
  // fill gaps from the neighbouring bins (radius and height interpolated), then smooth the height a little
  const polar = top.map((p) => (p ? { r: p.clone().sub(pivot).projectOnPlane(ax).length(), h: hOf(p) } : null));
  for (let b = 0; b < BINS; b++) {
    if (polar[b]) continue;
    let i = 1;
    while (!polar[(b - i + BINS) % BINS] && i < BINS) i++;
    let j = 1;
    while (!polar[(b + j) % BINS] && j < BINS) j++;
    const A = polar[(b - i + BINS) % BINS], B = polar[(b + j) % BINS];
    if (A && B) polar[b] = { r: A.r + ((B.r - A.r) * i) / (i + j), h: A.h + ((B.h - A.h) * i) / (i + j) };
  }
  const loop: THREE.Vector3[] = [];
  // starting distal, round the cheek side first (the blade's way), then the tongue side
  for (let k = 0; k < BINS && polar.every(Boolean); k++) {
    const b = (k + BINS / 4) % BINS;
    const h = (polar[(b + BINS - 1) % BINS]!.h + 2 * polar[b]!.h + polar[(b + 1) % BINS]!.h) / 4;
    const a = ((b + 0.5) / BINS) * 2 * Math.PI - Math.PI;
    const dirR = buccal.clone().multiplyScalar(Math.cos(a)).add(mesial.clone().multiplyScalar(Math.sin(a)));
    // drawn on the gum's edge as seen: straight down onto the gingiva just outside the tooth (the papillae between
    // the teeth stand higher than where the tooth meets the gum)
    const base = pivot.clone().addScaledVector(dirR, polar[b]!.r + 0.025);
    const hit = gumBvh.raycastFirst(new THREE.Ray(base.clone().addScaledVector(ax, hMax + 0.2), ax.clone().negate()), THREE.DoubleSide);
    const hh = hit ? hOf(hit.point) : -Infinity;
    loop.push(hh > h - 0.3 && hh < h + 0.5 ? hit!.point.clone().addScaledVector(ax, 0.01) : pivot.clone().addScaledVector(ax, h).addScaledVector(dirR, polar[b]!.r + 0.012));
  }
  if (loop.length) loop.push(loop[0].clone());
  return { loop, polar, have, ang };
}

// The socket. The model has none: the bone's and the gum's surfaces run straight through the tooth. Their
// triangles inside the tooth are dropped, and the hole is lined with the root's own surface below the gum margin,
// turned inside out (a socket has the shape of its root), set 0.4 mm outside it (the ligament space) — hidden by the bone and gum while the tooth is in.
export function dropInside(g: THREE.BufferGeometry, s: ToothShape) {
  const p = g.getAttribute('position'), ix = g.getIndex()!;
  const drop: number[] = [], keep: number[] = [];
  const box = s.box.clone().expandByScalar(0.02);
  for (let t = 0; t < ix.count / 3; t++) {
    const vs = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(p, ix.getX(3 * t + k)));
    const c = vs[0].clone().add(vs[1]).add(vs[2]).divideScalar(3);
    if (box.containsPoint(c) && s.inside(c)) drop.push(t);
    else keep.push(ix.getX(3 * t), ix.getX(3 * t + 1), ix.getX(3 * t + 2));
  }
  return { drop, keep, sourceTris: ix.count / 3 };
}

// the bone is coarse (its triangles are mm across): the ones touching the tooth are dropped and replaced by finer
// pieces — split where they cross the tooth's surface — keeping only the pieces outside it: a clean socket opening
export function recutBone(g: THREE.BufferGeometry, s: ToothShape, marginH0: number) {
  const hOf = heightOf(s), tmp = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 };
  const p = g.getAttribute('position'), ix = g.getIndex()!;
  const drop: number[] = [], keep: number[] = [], pieces: number[] = [];
  const box = s.box.clone().expandByScalar(0.1);
  // the socket: the tooth's volume widened by 0.5 mm (the ligament space; and the bone mesh's slivers along the root)
  const out = (q: THREE.Vector3) => !(box.containsPoint(q) && (s.inside(q) || s.bvh.closestPointToPoint(q, tmp, 0, 0.05) !== null));
  const refine = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, depth: number) => {
    const cen = a.clone().add(b).add(c).divideScalar(3);
    const ins = [a, b, c, cen].map((q) => !out(q));
    const size = Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a));
    const far = !ins.some(Boolean) && (s.bvh.closestPointToPoint(cen, tmp, 0, size)?.distance ?? Infinity) > size;
    if (far) return void pieces.push(...a.toArray(), ...b.toArray(), ...c.toArray());
    if (ins.every(Boolean)) return;
    if (depth === 0 || size < 0.025) {
      if (!ins[3]) pieces.push(...a.toArray(), ...b.toArray(), ...c.toArray());
      return;
    }
    const ab = a.clone().lerp(b, 0.5), bc = b.clone().lerp(c, 0.5), ca = c.clone().lerp(a, 0.5);
    refine(a, ab, ca, depth - 1);
    refine(ab, b, bc, depth - 1);
    refine(ca, bc, c, depth - 1);
    refine(ab, bc, ca, depth - 1);
  };
  for (let t = 0; t < ix.count / 3; t++) {
    const vs = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(p, ix.getX(3 * t + k)));
    const tb = new THREE.Box3().setFromPoints(vs);
    const cen = vs[0].clone().add(vs[1]).add(vs[2]).divideScalar(3);
    const size = Math.max(vs[0].distanceTo(vs[1]), vs[1].distanceTo(vs[2]), vs[2].distanceTo(vs[0]));
    const touches = tb.intersectsBox(box) && ([cen, ...vs].some((q) => !out(q)) || (s.bvh.closestPointToPoint(cen, tmp, 0, size) !== null));
    // deep in the bone (more than 2 mm below the gum margin) nothing is seen: the coarse rule (centre inside) will do
    const deep = Math.max(...vs.map(hOf)) < marginH0 - 0.2;
    if (!touches || (deep && out(cen))) {
      keep.push(ix.getX(3 * t), ix.getX(3 * t + 1), ix.getX(3 * t + 2));
      continue;
    }
    drop.push(t);
    if (!deep) refine(vs[0], vs[1], vs[2], 5);
  }
  return { drop, keep, pieces, sourceTris: ix.count / 3 };
}

/** How the scalpel is held on its way round the neck: at each of n places the direction tip → handle that keeps blade and
 *  handle clear of the tooth and its neighbours, turning as little as possible from one place to the next. `eye`: where the
 *  viewer looks from — the handle keeps out of that line, or it would cover the tooth. */
export function bladeWay(loop: THREE.Vector3[], s: ToothShape, crowns: MeshBVH[], n = 64, eye?: THREE.Vector3) {
  const curve = new THREE.CatmullRomCurve3(loop, false, 'centripetal');
  const tmp = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 };
  const dirs: THREE.Vector3[] = [];
  for (let el = 12; el <= 84; el += 8) for (let az = 0; az < 360; az += 12) {
    const e = (el * Math.PI) / 180, a = (az * Math.PI) / 180;
    dirs.push(s.ax.clone().multiplyScalar(Math.sin(e)).addScaledVector(s.buccal, Math.cos(e) * Math.cos(a)).addScaledVector(s.mesial, Math.cos(e) * Math.sin(a)));
  }
  // (the operator's hand is in front of the mouth, on the cheek side)
  const liked = s.ax.clone().multiplyScalar(0.8).addScaledVector(s.buccal, 0.5).addScaledVector(s.mesial, 0.5).normalize();
  const gapAt = (p: THREE.Vector3, d: THREE.Vector3) => {
    let gap = Infinity;
    // the narrow blade, then the thicker handle
    for (const [x, w] of [[0.12, 0.01], [0.3, 0.03], [0.55, 0.06], [0.85, 0.08], [1.3, 0.12], [1.9, 0.2], [2.6, 0.3]] as const) for (const b of crowns) gap = Math.min(gap, b.closestPointToPoint(p.clone().addScaledVector(d, x), tmp)!.distance - w);
    return gap;
  };
  const cost: number[][] = [], gaps: number[][] = [], from: number[][] = [];
  for (let i = 0; i < n; i++) {
    const p = curve.getPointAt(i / (n - 1));
    const g = dirs.map((d) => {
      const ray = new THREE.Ray(p.clone().addScaledVector(d, 0.05), d);
      if (crowns.some((b) => b.raycastFirst(ray, THREE.DoubleSide))) return -1;
      // (and half-way to the places next to it: the blade moves on without a stop)
      for (const o of [-0.5, 0.5]) {
        const q = curve.getPointAt(Math.min(1, Math.max(0, (i + o) / (n - 1))));
        if (crowns.some((b) => b.raycastFirst(new THREE.Ray(q.addScaledVector(d, 0.05), d), THREE.DoubleSide))) return -0.9;
      }
      return gapAt(p, d);
    });
    gaps.push(g);
    from.push([]);
    cost.push(dirs.map((d, k) => {
      const own = (g[k] < 0 ? 40 + (g[k] > -1 ? -40 * g[k] : 20) : 0) + (g[k] < 0.03 && g[k] > -1 ? 150 * (0.03 - g[k]) : 0) + 0.6 * d.angleTo(liked) + (eye ? 40 * Math.max(0, d.dot(eye) - 0.6) : 0);
      if (!i) return own;
      let b = 0, bv = Infinity;
      for (let j = 0; j < dirs.length; j++) {
        const t = d.angleTo(dirs[j]), v = cost[i - 1][j] + 3 * t + (t > 0.7 ? 8 : 0);
        if (v < bv) [b, bv] = [j, v];
      }
      from[i][k] = b;
      return own + bv;
    }));
  }
  let k = cost[n - 1].indexOf(Math.min(...cost[n - 1]));
  const pick: number[] = [];
  for (let i = n - 1; i >= 0; i--) (pick.unshift(k), (k = from[i][k]));
  const way = pick.map((x) => dirs[x]);
  // ---- judged as it is played, between the places too
  let hits = 0, worst = Infinity;
  const N = 4 * n;
  for (let i = 0; i <= N; i++) {
    const { dir, back } = bladeAt(way.map(r3), i / N);
    const p = curve.getPointAt(i / N).addScaledVector(dir, back);
    if (crowns.some((b) => b.raycastFirst(new THREE.Ray(p.clone().addScaledVector(dir, 0.05), dir), THREE.DoubleSide))) hits++;
    else worst = Math.min(worst, gapAt(p, dir));
  }
  return { dirs: way, hits, places: N + 1, worst };
}

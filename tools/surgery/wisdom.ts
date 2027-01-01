// Surgical removal of an impacted lower wisdom tooth (38) through an envelope flap, built and checked on the atlas model.
//
// The field is described from the operator's side: `D` points out of the mouth towards the operator (forwards, up and to
// the cheek), a point is (a, b, h) = right (backwards), up, and height towards the operator. Bone, gum and teeth are
// height maps in that view, so every surface built here is one clean sheet:
//   - the flap: columns that run from the cut (along the gum margin of 37, then backwards to the cheek side) down to the
//     fold; each peels off the bone about its own piece of the fold. No release: it eases off at both ends of the cut
//   - the bone over the crown: a fine sheet that the bur opens along its path; behind it one solid cavity (the drilled
//     space and the tooth's socket), computed as a volume and drawn as its wall
//   - the tooth, cut across at its neck; the ways out of the crown and of the roots are searched and checked
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import type { Vec3 } from '../../src/anatomy/frame.ts';
import { VISUAL_ORDER, midState, type BinRef, type KitCheck, type KitMotion, type SurgeryKit, type VisualState } from '../../src/surgery/kit.ts';
import { peelFront, peelPoint, poseAt, type PeelFrame } from '../../src/surgery/motion.ts';
import type { SurgeryDef } from '../../src/surgery/types.ts';
import type { Model } from '../scene/model.ts';
import { lowerGum, mergeArrays, numbedBy } from './common.ts';
import type { Check } from './field.ts';
import { geometryOf, insideOf, obstacle, planNeedle } from './mechanics.ts';
import { curveTarget, geoArrays, planViews, resolvedGuide, surfaceTarget, type Part, type Target } from './views.ts';

const r3 = (v: THREE.Vector3): Vec3 => [+v.x.toFixed(4), +v.y.toFixed(4), +v.z.toFixed(4)];
const V = (a: readonly number[] | ArrayLike<number>, i = 0) => new THREE.Vector3(a[i], a[i + 1], a[i + 2]);
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const deg = (x: number) => (x * Math.PI) / 180;
const DEBUG = !!process.env.KIT_DEBUG;

const GUM = 0.18; // gum where the model has none (cm)
const PDL = 0.025; // the socket is this much wider than the tooth
const PRESS = 0.03; // soft tissue may be pressed in this far

type P2 = [number, number];

/** A map over (a, b), sampled on a grid. */
class Grid {
  readonly na: number;
  readonly nb: number;
  readonly v: Float64Array;
  readonly a0: number;
  readonly b0: number;
  readonly step: number;
  constructor(a0: number, b0: number, a1: number, b1: number, step: number, f?: (a: number, b: number) => number) {
    [this.a0, this.b0, this.step] = [a0, b0, step];
    this.na = Math.round((a1 - a0) / step) + 1;
    this.nb = Math.round((b1 - b0) / step) + 1;
    this.v = new Float64Array(this.na * this.nb).fill(NaN);
    if (f) for (let j = 0; j < this.nb; j++) for (let i = 0; i < this.na; i++) this.v[j * this.na + i] = f(a0 + i * step, b0 + j * step);
  }
  at(a: number, b: number): number {
    const x = (a - this.a0) / this.step, y = (b - this.b0) / this.step;
    if (x < 0 || y < 0 || x > this.na - 1 || y > this.nb - 1) return NaN;
    const i = Math.min(this.na - 2, Math.floor(x)), j = Math.min(this.nb - 2, Math.floor(y)), f = x - i, g = y - j, k = j * this.na + i;
    const q = [this.v[k], this.v[k + 1], this.v[k + this.na], this.v[k + this.na + 1]], w = [(1 - f) * (1 - g), f * (1 - g), (1 - f) * g, f * g];
    let s = 0, n = 0;
    for (let c = 0; c < 4; c++) if (Number.isFinite(q[c])) ((s += q[c] * w[c]), (n += w[c]));
    return n > 0.25 ? s / n : NaN;
  }
  blur(n: number, keep?: (i: number, j: number) => number) {
    for (let it = 0; it < n; it++) {
      const c = this.v.slice();
      for (let j = 0; j < this.nb; j++) for (let i = 0; i < this.na; i++) {
        const k = j * this.na + i;
        if (!Number.isFinite(c[k])) continue;
        let s = 4 * c[k], w = 4;
        for (const [x, y] of [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]]) {
          if (x < 0 || y < 0 || x >= this.na || y >= this.nb) continue;
          const o = c[y * this.na + x];
          if (Number.isFinite(o)) ((s += o), w++);
        }
        this.v[k] = mix(s / w, c[k], keep ? keep(i, j) : 0);
      }
    }
    return this;
  }
}

/** Splits triangles at a region's border: the source triangles to leave out, and the small pieces outside to draw instead. */
function carve(g: THREE.BufferGeometry, tris: Iterable<number>, near: (p: THREE.Vector3, r: number) => boolean, inside: (p: THREE.Vector3) => boolean, leaf = 0.05) {
  const a = geoArrays(g), nA = g.getAttribute('normal');
  let vol = 0;
  for (let t = 0; t < a.tris.length; t += 3) vol += V(a.pos, 3 * a.tris[t]).dot(V(a.pos, 3 * a.tris[t + 1]).cross(V(a.pos, 3 * a.tris[t + 2])));
  const flip = vol < 0;
  const gone: number[] = [], pos: number[] = [], nrm: number[] = [], inPos: number[] = [], inNrm: number[] = [];
  type T3 = [THREE.Vector3, THREE.Vector3, THREE.Vector3];
  for (const t of tris) {
    const ids = [0, 1, 2].map((k) => a.tris[3 * t + k]);
    if (flip) ids.reverse();
    const p = ids.map((i) => V(a.pos, 3 * i)) as T3;
    const c = p[0].clone().add(p[1]).add(p[2]).divideScalar(3);
    if (!near(c, Math.max(...p.map((x) => x.distanceTo(c))))) continue;
    const face = new THREE.Vector3().crossVectors(p[1].clone().sub(p[0]), p[2].clone().sub(p[0])).normalize();
    const n = ids.map((i) => {
      const v = nA ? new THREE.Vector3().fromBufferAttribute(nA, i) : face.clone();
      return v.dot(face) < 0 ? v.negate() : v;
    }) as T3;
    const out: [T3, T3][] = [], inn: [T3, T3][] = [];
    let hit = false;
    const go = (q: T3, m: T3) => {
      const mid = [0, 1, 2].map((k) => q[k].clone().lerp(q[(k + 1) % 3], 0.5)) as T3;
      const cen = q[0].clone().add(q[1]).add(q[2]).divideScalar(3);
      const s = [...q, ...mid, cen].map(inside), size = Math.max(...[0, 1, 2].map((k) => q[k].distanceTo(q[(k + 1) % 3])));
      const all = s.every(Boolean), none = !s.some(Boolean);
      if ((all || none) && size < 0.25) {
        if (all) ((hit = true), inn.push([q, m]));
        else out.push([q, m]);
        return;
      }
      if (size < leaf) {
        // (a piece across the border is kept: it overlaps the new surface, no gap)
        out.push([q, m]);
        return;
      }
      const mn = [0, 1, 2].map((k) => m[k].clone().add(m[(k + 1) % 3]).normalize()) as T3;
      go([q[0], mid[0], mid[2]], [m[0], mn[0], mn[2]]);
      go([mid[0], q[1], mid[1]], [mn[0], m[1], mn[1]]);
      go([mid[2], mid[1], q[2]], [mn[2], mn[1], m[2]]);
      go([mid[0], mid[1], mid[2]], [mn[0], mn[1], mn[2]]);
    };
    go(p, n);
    if (!hit) continue;
    gone.push(t);
    for (const [q, m] of out) for (let k = 0; k < 3; k++) (pos.push(...q[k].toArray()), nrm.push(...m[k].toArray()));
    for (const [q, m] of inn) for (let k = 0; k < 3; k++) (inPos.push(...q[k].toArray()), inNrm.push(...m[k].toArray()));
  }
  return { gone, pos, nrm, inPos, inNrm };
}

/** The surface f = 0 of a volume sampled on a grid (surface nets), its normals towards f < 0. */
function surfaceNet(n: [number, number, number], f: Float32Array, at: (i: number, j: number, k: number) => THREE.Vector3) {
  const [nx, ny, nz] = n, id = (i: number, j: number, k: number) => (k * ny + j) * nx + i;
  const cell = new Int32Array(nx * ny * nz).fill(-1), pts: THREE.Vector3[] = [], tris: number[] = [];
  const E: [number, number, number, number, number, number][] = [];
  for (let c = 0; c < 8; c++) for (const [x, y, z] of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) {
    const i = c & 1, j = (c >> 1) & 1, k = c >> 2;
    if (i + x < 2 && j + y < 2 && k + z < 2) E.push([i, j, k, i + x, j + y, k + z]);
  }
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let s = 0, x = 0, y = 0, z = 0;
    for (const [a, b, c, d, e, g] of E) {
      const u = f[id(i + a, j + b, k + c)], v = f[id(i + d, j + e, k + g)];
      if (u < 0 === v < 0) continue;
      const t = u / (u - v);
      x += mix(a, d, t);
      y += mix(b, e, t);
      z += mix(c, g, t);
      s++;
    }
    if (!s) continue;
    cell[id(i, j, k)] = pts.length;
    pts.push(at(i + x / s, j + y / s, k + z / s));
  }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const u = f[id(i, j, k)] < 0;
    for (const [d, q] of [[id(i + 1, j, k), [id(i, j - 1, k - 1), id(i, j, k - 1), id(i, j, k), id(i, j - 1, k)]], [id(i, j + 1, k), [id(i - 1, j, k - 1), id(i - 1, j, k), id(i, j, k), id(i, j, k - 1)]], [id(i, j, k + 1), [id(i - 1, j - 1, k), id(i, j - 1, k), id(i, j, k), id(i - 1, j, k)]]] as [number, number[]][]) {
      if (u === f[d] < 0) continue;
      const c = q.map((x) => cell[x]);
      if (c.some((x) => x < 0)) continue;
      if (u) tris.push(c[0], c[2], c[1], c[0], c[3], c[2]);
      else tris.push(c[0], c[1], c[2], c[0], c[2], c[3]);
    }
  }
  return { pts, tris };
}

const NECK = 0.72; // the neck: 7.2 mm below the cusps

/** The tooth in the position this surgery needs (SurgeryDef.wisdom.pose): its vertices. */
function toothPose(m: Model, d: SurgeryDef): { id: string; pos: Float32Array } | null {
  const o = d.wisdom?.pose;
  if (!o) return null;
  const id = m.structures.find((s) => s.fdi === d.wisdom!.tooth)!.id, p = m.geometries.get(id)!.getAttribute('position'), c = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) c.add(v.fromBufferAttribute(p, i));
  c.divideScalar(p.count);
  const mir = c.x > 0 ? 1 : -1, up = new THREE.Vector3(0, 1, 0);
  let ax = new THREE.Vector3(-0.5 * mir, 0, 0.86); // (towards the crown: forwards and inwards)
  for (let it = 0; it < 60; it++) {
    const w = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) w.addScaledVector(v.fromBufferAttribute(p, i).sub(c), v.dot(ax));
    ax = w.normalize();
  }
  const sideways = new THREE.Vector3().crossVectors(ax, up).normalize(), flat = new THREE.Vector3(ax.x, 0, ax.z).normalize();
  const turn = new THREE.Matrix4().makeRotationAxis(sideways, deg(o.upright));
  let top = -Infinity;
  for (let i = 0; i < p.count; i++) top = Math.max(top, v.fromBufferAttribute(p, i).sub(c).dot(ax));
  const to = c.clone().addScaledVector(up, o.up).addScaledVector(flat, -o.back).addScaledVector(sideways, o.cheek * Math.sign(sideways.x * mir));
  const pos = new Float32Array(3 * p.count);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).sub(c);
    const h = v.dot(ax) - (top - NECK);
    if (h < 0) v.addScaledVector(ax, h * (o.roots - 1));
    v.applyMatrix4(turn).add(to).toArray(pos, 3 * i);
  }
  return { id, pos };
}

export function buildWisdom(atlas: Model, d: SurgeryDef, store: (type: 'f32' | 'u32', data: ArrayLike<number>) => BinRef) {
  const spec = d.wisdom!, pose = toothPose(atlas, d), m = pose ? atlas.withMoved(pose.id, pose.pos) : atlas;
  const stays = spec.stumpBelow !== undefined; // (coronectomy: the roots are left)
  const checks: Check[] = [];
  const byFdi = new Map(m.structures.filter((s) => s.fdi).map((s) => [s.fdi!, s.id]));
  const toothId = byFdi.get(spec.tooth)!, [n7, n6] = spec.neighbours, id7 = byFdi.get(n7)!, id6 = byFdi.get(n6)!;
  const side = m.byId.get(toothId)!.side as 'left' | 'right', q = Math.floor(spec.tooth / 10);
  const lowerTeeth = m.structures.filter((s) => s.fdi && Math.floor(s.fdi / 10) >= 3 && s.id !== toothId).map((s) => s.id);
  const mand = m.bvh('mandible'), t8 = m.bvh(toothId), t7 = m.bvh(id7), t6 = m.bvh(id6);
  const in8 = insideOf(t8), in7 = insideOf(t7), in6 = insideOf(t6);
  const tmp = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 };
  const dist = (b: MeshBVH, p: THREE.Vector3) => (b.closestPointToPoint(p, tmp), tmp.distance);
  const nearest = (b: MeshBVH, p: THREE.Vector3) => (b.closestPointToPoint(p, tmp), tmp.point.clone());
  const meshOf = (id: string) => geoArrays(m.geometries.get(id)!);

  // ---- the operator's frame
  const mir = side === 'left' ? 1 : -1;
  const D = new THREE.Vector3(0.42 * mir, 0.5, 0.75).normalize();
  const U = new THREE.Vector3(0, 1, 0).addScaledVector(D, -D.y).normalize();
  const A = new THREE.Vector3().crossVectors(U, D).multiplyScalar(mir).normalize(); // backwards
  const O = new THREE.Vector3(3.4 * mir, -0.7, -0.1);
  const at = (a: number, b: number, h: number) => O.clone().addScaledVector(A, a).addScaledVector(U, b).addScaledVector(D, h);
  const loc = (p: THREE.Vector3) => {
    const v = p.clone().sub(O);
    return { a: v.dot(A), b: v.dot(U), h: v.dot(D) };
  };
  const hit = (bvh: MeshBVH) => (a: number, b: number) => {
    const h = bvh.raycastFirst(new THREE.Ray(at(a, b, 1.6), D.clone().negate()), THREE.DoubleSide);
    return h ? 1.6 - h.distance : NaN;
  };
  const gum0 = lowerGum(m), gArr = meshOf('gingiva');
  const gumB = new MeshBVH(geometryOf(gArr.pos, gum0.keep));
  const R4: [number, number, number, number, number] = [-2.4, -2.2, 2, 1.9, 0.025];
  const Hb = new Grid(...R4, hit(mand)), Hg = new Grid(...R4, hit(gumB)), H7 = new Grid(...R4, hit(t7)), H6 = new Grid(...R4, hit(t6)), H8 = new Grid(...R4, hit(t8));

  // ---- the tooth's axis (first principal axis, towards the crown) and where it is cut
  const tooth = meshOf(toothId);
  const pts8 = Array.from({ length: tooth.pos.length / 3 }, (_, i) => V(tooth.pos, 3 * i));
  const c8 = pts8.reduce((a, p) => a.add(p), new THREE.Vector3()).divideScalar(pts8.length);
  const ax = (() => {
    let v = new THREE.Vector3(-0.5 * mir, spec.pose ? 0.8 : 0, 0.86);
    for (let it = 0; it < 40; it++) {
      const w = new THREE.Vector3();
      for (const p of pts8) {
        const e = p.clone().sub(c8);
        w.addScaledVector(e, e.dot(v));
      }
      v = w.normalize();
    }
    return v;
  })();
  const along = (p: THREE.Vector3) => p.clone().sub(c8).dot(ax); // + = towards the crown
  const [root0, crown1] = [Math.min(...pts8.map(along)), Math.max(...pts8.map(along))];
  const neck = crown1 - NECK;
  const cutP = c8.clone().addScaledVector(ax, neck);

  // ---- the opening in the bone: over the crown and a little past the neck, wider on the cheek side
  const P = 0.02, W4: [number, number, number, number, number] = pose ? [-0.75, -0.5, 1.45, 1.6, P] : [-0.75, -1, 1.25, 1, P];
  const inCrown = new Grid(...W4, (a, b) => {
    const hs = t8.raycast(new THREE.Ray(at(a, b, 1.6), D.clone().negate()), THREE.DoubleSide);
    return hs.some((h) => along(h.point) > neck - 0.08) ? 1 : 0;
  });
  const cellPts = (want: number) => {
    const o: P2[] = [];
    for (let j = 0; j < inCrown.nb; j++) for (let i = 0; i < inCrown.na; i++) if (inCrown.v[j * inCrown.na + i] === want) {
      const nb = [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]].some(([x, y]) => x >= 0 && y >= 0 && x < inCrown.na && y < inCrown.nb && inCrown.v[y * inCrown.na + x] !== want);
      if (nb) o.push([inCrown.a0 + i * P, inCrown.b0 + j * P]);
    }
    return o;
  };
  const edgeIn = cellPts(1), edgeOut = cellPts(0);
  const near2 = (l: P2[], a: number, b: number) => Math.sqrt(l.reduce((s, p) => Math.min(s, (p[0] - a) ** 2 + (p[1] - b) ** 2), Infinity));
  const sdCrown = new Grid(...W4, (a, b) => (inCrown.at(a, b) > 0.5 ? -near2(edgeOut, a, b) : near2(edgeIn, a, b))).blur(6);
  const cb = edgeIn.reduce((s, p) => s + p[1], 0) / edgeIn.length;
  // (kept off 37)
  const f2 = new Grid(...W4, (a, b) => Math.max(sdCrown.at(a, b) - mix(0.05, 0.11, smooth(cb + 0.15, cb - 0.2, b)), Number.isFinite(H7.at(a, b)) ? 0.08 : -9)).blur(4);

  // ---- the bone sheet
  const bone = (a: number, b: number) => {
    const h = Hb.at(a, b);
    return Number.isFinite(h) ? h : NaN;
  };
  const Hp = new Grid(...W4, bone);
  const raise = new Grid(...W4, (a, b) => {
    // (the approximate tooth stands out of the bone in two small spots: covered)
    const t = H8.at(a, b), h = Hb.at(a, b);
    return Number.isFinite(t) && Number.isFinite(h) ? Math.max(0, t + 0.05 - h) : 0;
  });
  for (let it = 0; it < 6; it++) {
    const c = raise.v.slice();
    raise.blur(1);
    for (let k = 0; k < c.length; k++) raise.v[k] = Math.max(raise.v[k], c[k]);
  }
  for (let k = 0; k < Hp.v.length; k++) Hp.v[k] += raise.v[k];
  const REG = 0.24; // the sheet reaches this far beyond the opening
  const f2at = (i: number, j: number) => f2.v[j * f2.na + i];
  Hp.blur(5, (i, j) => smooth(REG - 0.12, REG - 0.03, f2at(i, j)));
  const inSheet = (a: number, b: number) => {
    const x = Math.floor((a - Hp.a0) / P), y = Math.floor((b - Hp.b0) / P);
    if (x < 1 || y < 1 || x > Hp.na - 3 || y > Hp.nb - 3) return false;
    return [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]].every(([i, j]) => Number.isFinite(Hp.v[j * Hp.na + i]) && (f2at(i, j) < REG || raise.v[j * Hp.na + i] > 0.002));
  };
  /** the bone's surface as drawn: the sheet where it lies, else the jaw's own */
  const surf = (a: number, b: number) => (inSheet(a, b) ? Hp.at(a, b) : bone(a, b));

  // ---- the cavity: what the bur takes (down to the middle of the tooth) and the socket
  const nPl = D.clone().addScaledVector(ax, -D.dot(ax)).normalize();
  const cl = loc(c8), nl = [nPl.dot(A), nPl.dot(U), nPl.dot(D)];
  // (an upright tooth: everything in front of the crown, down to where the crown is widest as the operator sees it — so it
  // can leave towards them)
  const wide8 = loc(cutP.clone().addScaledVector(ax, NECK / 2)).h;
  const floorH = (a: number, b: number) => (pose ? wide8 : cl.h - ((a - cl.a) * nl[0] + (b - cl.b) * nl[1]) / nl[2]);
  const sd8 = (p: THREE.Vector3) => dist(t8, p) * (in8(p) ? -1 : 1);
  const vol = (p: THREE.Vector3) => {
    const l = loc(p);
    const drill = Math.max(Number.isFinite(f2.at(l.a, l.b)) ? f2.at(l.a, l.b) : 9, floorH(l.a, l.b) - l.h);
    const socket = sd8(p) - PDL;
    return { v: Math.max(Math.min(drill, socket), 0.03 - dist(t7, p) * (in7(p) ? -1 : 1)), socket: socket < drill };
  };
  const box = new THREE.Box3();
  for (const p of pts8) {
    const l = loc(p);
    box.expandByPoint(new THREE.Vector3(l.a, l.b, l.h));
  }
  const VS = 0.026;
  const lo = box.min.clone().subScalar(0.17), hi = box.max.clone().addScalar(0.17);
  hi.z += 0.35;
  const nv3 = [0, 1, 2].map((k) => Math.ceil((hi.getComponent(k) - lo.getComponent(k)) / VS) + 1) as [number, number, number];
  const F = new Float32Array(nv3[0] * nv3[1] * nv3[2]);
  for (let k = 0, x = 0; k < nv3[2]; k++) for (let j = 0; j < nv3[1]; j++) for (let i = 0; i < nv3[0]; i++) F[x++] = vol(at(lo.x + i * VS, lo.y + j * VS, lo.z + k * VS)).v;
  const volAt = (p: THREE.Vector3) => {
    const l = loc(p), x = [(l.a - lo.x) / VS, (l.b - lo.y) / VS, (l.h - lo.z) / VS], i = x.map(Math.floor);
    if (i.some((c, k) => c < 0 || c >= nv3[k] - 1)) return 9;
    let s = 0;
    for (let c = 0; c < 8; c++) {
      const o = [c & 1, (c >> 1) & 1, c >> 2];
      s += o.reduce((w, e, k) => w * (e ? x[k] - i[k] : 1 - x[k] + i[k]), 1) * F[((i[2] + o[2]) * nv3[1] + i[1] + o[1]) * nv3[0] + i[0] + o[0]];
    }
    return s;
  };
  const net = surfaceNet(nv3, F, (i, j, k) => at(lo.x + i * VS, lo.y + j * VS, lo.z + k * VS));
  const cavPos: number[] = [], cavN: number[] = [], cavRaw: number[] = [], cavTris: number[] = [];
  {
    const over = net.pts.map((p) => {
      const l = loc(p), s = surf(l.a, l.b);
      if (!Number.isFinite(s) || l.h <= s - 0.002) return false;
      p.addScaledVector(D, s - 0.002 - l.h);
      return true;
    });
    const map = new Map<number, number>();
    const use = (k: number) => {
      if (!map.has(k)) {
        map.set(k, map.size);
        const p = net.pts[k], e = 0.02;
        const g = new THREE.Vector3(...[0, 1, 2].map((c) => volAt(p.clone().setComponent(c, p.getComponent(c) + e)) - volAt(p.clone().setComponent(c, p.getComponent(c) - e)))).normalize().negate();
        cavPos.push(...p.toArray());
        cavN.push(...g.toArray());
        cavRaw.push(vol(p).socket ? 1 : 0);
      }
      return map.get(k)!;
    };
    for (let t = 0; t < net.tris.length; t += 3) {
      const x = [net.tris[t], net.tris[t + 1], net.tris[t + 2]];
      if (x.every((k) => over[k])) continue;
      cavTris.push(...x.map(use));
    }
  }

  // ---- the bone sheet as a mesh; the bur's way over it
  const burPath: THREE.Vector3[] = [];
  const path2: P2[] = [];
  {
    // round the edge of the crown: from the front along the cheek side, behind it, and last the thin rest on the tongue side
    const rimC: P2[] = [];
    for (let j = 0; j < f2.nb; j++) for (let i = 0; i < f2.na; i++) if (f2at(i, j) < -0.05 && f2at(i, j) > -0.09) rimC.push([f2.a0 + i * P, f2.b0 + j * P]);
    const mid = [0, 1].map((k) => (Math.min(...rimC.map((x) => x[k])) + Math.max(...rimC.map((x) => x[k]))) / 2), N = 72;
    for (let k = 0; k < N; k++) {
      const th = deg(135 + (360 * (k + 0.5)) / N), c = rimC.filter((x) => Math.cos(Math.atan2(x[1] - mid[1], x[0] - mid[0]) - th) > 0.995);
      if (c.length) path2.push([0, 1].map((q2) => c.reduce((v, x) => v + x[q2], 0) / c.length) as P2);
    }
  }
  const orderAt = (a: number, b: number) => {
    // (just behind the bur, never ahead of it)
    const k = path2.reduce((b2, p, i) => (Math.hypot(p[0] - a, p[1] - b) < Math.hypot(path2[b2][0] - a, path2[b2][1] - b) ? i : b2), 0);
    return Math.min(1, (k + 1.5) / path2.length);
  };
  const patchPos: number[] = [], patchN: number[] = [], patchAt: number[] = [], patchTris: number[] = [];
  {
    const id = new Map<number, number>();
    const use = (i: number, j: number) => {
      const k = j * Hp.na + i;
      if (!id.has(k)) {
        id.set(k, id.size);
        const a = Hp.a0 + i * P, b = Hp.b0 + j * P, h = Hp.v[k], f = f2.v[k];
        patchPos.push(...at(a, b, h).toArray());
        const g = (x: number, y: number) => (Number.isFinite(Hp.v[y * Hp.na + x]) ? Hp.v[y * Hp.na + x] : h);
        patchN.push(...D.clone().addScaledVector(A, -(g(i + 1, j) - g(i - 1, j)) / (2 * P)).addScaledVector(U, -(g(i, j + 1) - g(i, j - 1)) / (2 * P)).normalize().toArray());
        patchAt.push(f > 0 ? 1 + 20 * f : mix(0.96 * orderAt(a, b), 1, smooth(-0.02, 0, f))); // (nothing opens before the bur is there)
      }
      return id.get(k)!;
    };
    for (let j = 1; j < Hp.nb - 2; j++) for (let i = 1; i < Hp.na - 2; i++) {
      if (!inSheet(Hp.a0 + (i + 0.5) * P, Hp.b0 + (j + 0.5) * P)) continue;
      const [a, b, c, e] = [use(i, j), use(i + 1, j), use(i, j + 1), use(i + 1, j + 1)];
      if (mir > 0) patchTris.push(a, b, c, b, e, c);
      else patchTris.push(a, c, b, b, c, e);
    }
  }
  for (const [a, b] of path2) if (Number.isFinite(surf(a, b))) burPath.push(at(a, b, mix(surf(a, b), floorH(a, b), 0.1)));
  // the jaw's own triangles under the sheet and in the cavity
  const mg = m.geometries.get('mandible')!, mTris = mg.getIndex()!.count / 3;
  const mid8 = at((box.min.x + box.max.x) / 2, (box.min.y + box.max.y) / 2, (box.min.z + box.max.z) / 2);
  const cut = carve(mg, Array(mTris).keys(), (p, r) => p.distanceTo(mid8) < 1.7 + r, (p) => {
    const l = loc(p);
    if (inSheet(l.a, l.b) && l.h > Hb.at(l.a, l.b) - 0.05) return true;
    return volAt(p) < 0.004;
  });
  {
    const n0 = patchPos.length / 3;
    patchPos.push(...cut.pos);
    patchN.push(...cut.nrm);
    for (let k = 0; k < cut.pos.length / 3; k++) (patchAt.push(9), patchTris.push(n0 + k));
    // the jaw's surface elsewhere round the opened space (towards 37 and the tongue): it goes with the drilling
    for (let k = 0; k < cut.inPos.length; k += 9) {
      const c = [0, 1, 2].reduce((v, x) => v.add(V(cut.inPos, k + 3 * x)), new THREE.Vector3()).divideScalar(3), l = loc(c);
      if ((inSheet(l.a, l.b) && l.h > Hb.at(l.a, l.b) - 0.05) || sd8(c) < 0) continue;
      for (let x = 0; x < 3; x++) {
        patchTris.push(patchPos.length / 3);
        patchPos.push(...cut.inPos.slice(k + 3 * x, k + 3 * x + 3));
        patchN.push(...cut.inNrm.slice(k + 3 * x, k + 3 * x + 3));
        patchAt.push(0.96 * orderAt(l.a, l.b));
      }
    }
  }
  checks.push({ layer: 'region', what: 'opening in the bone over the crown (as far as the neck of the tooth)', ok: burPath.length > 20 && cavTris.length > 3000, value: cavTris.length / 3, unit: 'wall triangles' });

  // ---- the cut: along the gum margin on the cheek side of 37, then backwards and towards the cheek
  const margin = (own: Grid, c: P2, ang: number): P2 => {
    let r = 0.2;
    for (; r < 1; r += 0.01) {
      const a = c[0] + r * Math.cos(ang), b = c[1] + r * Math.sin(ang), t = own.at(a, b), g = Hg.at(a, b);
      if (!Number.isFinite(t) || (Number.isFinite(g) && g > t)) break;
    }
    return [c[0] + (r - 0.06) * Math.cos(ang), c[1] + (r - 0.06) * Math.sin(ang)];
  };
  const ctr = (id: string): P2 => {
    const g = meshOf(id), l = Array.from({ length: g.pos.length / 3 }, (_, i) => V(g.pos, 3 * i)).filter((_, i, a) => i % 3 === 0 && a.length > 0);
    const top = Math.max(...l.map((p) => p.y)), cr = l.filter((p) => p.y > top - 0.45).map(loc);
    return [cr.reduce((s, p) => s + p.a, 0) / cr.length, cr.reduce((s, p) => s + p.b, 0) / cr.length];
  };
  const c7 = ctr(id7), c6 = ctr(id6);
  const m6 = [-62, -45, -28, -14].map((x) => margin(H6, c6, deg(x))), m7 = [-126, -112, -98, -84, -70, -56, -42, -28, -16, -6].map((x) => margin(H7, c7, deg(x)));
  const corner = m7[m7.length - 1];
  const tail: P2[] = ([[0.17, 0.29], [0.42, 0.6], [0.66, 0.89], [0.88, 1.12], [1.1, 1.34], [1.3, 1.56]] as P2[]).map(([x, y]) => [corner[0] + x, corner[1] + y]);
  const line = new THREE.CatmullRomCurve3([...m6, ...m7, ...tail].map(([a, b]) => new THREE.Vector3(a, b, 0)), false, 'centripetal');
  const total = line.getLength(), NU = Math.round(total / 0.035);
  const Pc: P2[] = line.getSpacedPoints(NU).map((p) => [p.x, p.y]);
  const colNear = (p: P2) => Pc.reduce((k, x, i) => (Math.hypot(x[0] - p[0], x[1] - p[1]) < Math.hypot(Pc[k][0] - p[0], Pc[k][1] - p[1]) ? i : k), 0);
  const i0 = colNear(m7[0]), iC = colNear(corner), i1 = colNear(tail[2]); // (it ends in front of the sharp edge of the ramus)
  const cols = [...Array(NU + 1).keys()];
  // the fold: below the cheek-side bone, then up beside the ramus
  const foldCtl: P2[] = ([[-1.45, -1.9], [-0.95, -1.62], [-0.5, -1.36], [-0.05, -1.2], [0.42, -1.0], [0.85, -0.58], [1.18, -0.08], [1.42, 0.45], [1.6, 0.95]] as P2[]);
  const foldC = new THREE.CatmullRomCurve3(foldCtl.map(([a, b]) => new THREE.Vector3(a, b, 0)), false, 'centripetal');
  // (each column runs square to the cut: straight down below 37, outwards behind it)
  const uAt = (a: number) => {
    let u = 0;
    while (u < 1 && foldC.getPointAt(u).x < a) u += 0.002;
    return u;
  };
  const key: [number, number][] = [[0, 0], [i0, uAt(-1.42)], [Math.round(mix(i0, iC, 0.5)), uAt(-0.92)], [iC, uAt(0.02)], [i1, uAt(1.12)], [NU, 1]];
  let uQ = cols.map((i) => {
    const k = Math.max(0, key.findIndex((x) => x[0] >= i) - 1), [x0, u0] = key[k], [x1, u1] = key[k + 1];
    return mix(u0, u1, (i - x0) / Math.max(1, x1 - x0));
  });
  for (let it = 0; it < 30; it++) uQ = uQ.map((u, i) => (i === 0 || i === NU ? u : (uQ[i - 1] + 2 * u + uQ[i + 1]) / 4));
  const Qc: P2[] = uQ.map((u) => {
    const p = foldC.getPointAt(u);
    return [p.x, p.y];
  });
  const STRIP = 0.42, N1 = 9, N2 = 26, N3 = 8;
  const jC = N1, jF = N1 + 1, jH = jF + N2, NR = jH + N3 + 1; // rows: strip … jC | jF … fold jH … jH+N3
  // how wide the still strip above the cut is (it ends at 37)
  const wide = cols.map((i) => {
    if (i < iC - 1) return 0;
    const dir = [Pc[i][0] - Qc[i][0], Pc[i][1] - Qc[i][1]], n = Math.hypot(dir[0], dir[1]);
    let w = 0;
    for (; w < STRIP; w += 0.01) {
      const a = Pc[i][0] + (w * dir[0]) / n, b = Pc[i][1] + (w * dir[1]) / n, t = H7.at(a, b);
      if (Number.isFinite(t) && !(Hg.at(a, b) > t)) break;
      if (!Number.isFinite(Hb.at(a, b)) && !Number.isFinite(Hg.at(a, b))) break;
    }
    return w;
  });
  const plan = (i: number, j: number): P2 => {
    const p = Pc[i], f = Qc[i], dir = [p[0] - f[0], p[1] - f[1]], n = Math.hypot(dir[0], dir[1]);
    const s = j <= jC ? wide[i] * (1 - j / jC) : j <= jH ? (-n * (j - jF)) / N2 : -n - (0.4 * (j - jH)) / N3;
    return [p[0] + (s * dir[0]) / n, p[1] + (s * dir[1]) / n];
  };
  // heights: the model's own gum where it has some, else the bone plus a gum's thickness; softened
  const inH: number[][] = [], outH: number[][] = [], ownG: number[][] = [];
  for (const i of cols) {
    inH.push([]);
    outH.push([]);
    ownG.push([]);
    for (let j = 0; j < NR; j++) {
      // (on the tooth's edge: read just outside it)
      const e = plan(i, j === jF && i < iC ? jF + 1 : j), b = surf(e[0], e[1]), g = Hg.at(e[0], e[1]);
      const real = Number.isFinite(g) && (!Number.isFinite(b) || (g > b + 0.02 && g < b + 0.7));
      ownG[i].push(real ? 1 : 0);
      inH[i].push(b);
      outH[i].push(real ? g : b + GUM);
    }
  }
  const fill = (g: number[][]) => {
    for (let it = 0; it < 60; it++) for (const i of cols) for (let j = 0; j < NR; j++) if (!Number.isFinite(g[i][j])) {
      const v = [g[i - 1]?.[j], g[i + 1]?.[j], g[i][j - 1], g[i][j + 1]].filter((x) => x !== undefined && Number.isFinite(x)) as number[];
      if (v.length) g[i][j] = v.reduce((a, b) => a + b, 0) / v.length;
    }
  };
  fill(inH);
  fill(outH);
  const soften = (g: number[][], n: number, keep: (i: number, j: number) => number) => {
    for (let it = 0; it < n; it++) {
      const c = g.map((x) => x.slice());
      for (const i of cols) for (let j = 0; j < NR; j++) {
        const L = c[Math.max(0, i - 1)][j], R = c[Math.min(NU, i + 1)][j];
        const up = i < iC && j === jF ? c[i][j] : c[i][j === jF ? jC - 1 : Math.max(0, j - 1)], dn = c[i][j === jC ? jF + 1 : Math.min(NR - 1, j + 1)];
        g[i][j] = mix((L + R + up + dn + 4 * c[i][j]) / 8, c[i][j], keep(i, j));
      }
      for (const i of cols) if (i >= iC) g[i][jC] = g[i][jF] = (g[i][jC] + g[i][jF]) / 2;
    }
  };
  const fade = (i: number, j: number) => smooth(0, 7, i) * smooth(0, 7, NU - i) * (j > jH ? 1 - smooth(1.5, N3, j - jH) : 1) * (j < jC && wide[i] > 0.12 ? mix(1, smooth(0, 3.5, j), smooth(0.12, 0.25, wide[i])) : 1);
  soften(outH, 9, (i, j) => (ownG[i][j] ? 0.35 : 0));
  soften(inH, 5, () => 0);
  for (const i of cols) for (let j = 0; j < NR; j++) {
    const [a, b] = plan(i, j), s = surf(a, b), g = Hg.at(a, b);
    if (Number.isFinite(s)) inH[i][j] = Math.max(inH[i][j], s);
    inH[i][j] += 0.012;
    outH[i][j] = Math.max(outH[i][j], inH[i][j] + (i < iC + 2 && j <= jF + 1 ? 0.05 : 0.09));
    // it runs out into the model's gum: a hair above it
    if (ownG[i][j]) outH[i][j] = mix(Math.max(g, inH[i][j] + 0.02) + 0.006, outH[i][j], smooth(0.1, 0.95, fade(i, j)));
    // (never thicker than gum is; along the tooth a thin edge)
    const down = (j - jF) / N2, thick = i < iC ? mix(0.05, 0.3, smooth(0, 0.3, down)) : mix(0.05, 0.26, Math.max(smooth(0, 0.3, down), smooth(iC, iC + 6, i)));
    inH[i][j] = Math.max(inH[i][j], outH[i][j] - thick);
  }

  // ---- the shell
  const pos: number[] = [], flapA: number[] = [], rawA: number[] = [], fadeA: number[] = [], colOf: number[] = [];
  const push = (p: THREE.Vector3, f: number, raw: number, fd: number, col: number) => {
    pos.push(p.x, p.y, p.z);
    flapA.push(f);
    rawA.push(raw);
    fadeA.push(fd);
    colOf.push(col);
    return pos.length / 3 - 1;
  };
  const isFlap = (i: number, j: number) => i >= i0 && i <= i1 && j >= jF && j <= jH;
  const Oi: number[][] = [], Ii: number[][] = [];
  const pI = (i: number, j: number) => at(...plan(i, j), inH[i][j]);
  for (const i of cols) {
    Oi.push([]);
    Ii.push([]);
    for (let j = 0; j < NR; j++) {
      const f = isFlap(i, j) ? 1 : 0;
      Oi[i].push(push(at(...plan(i, j), outH[i][j]), f, 0, fade(i, j), i));
      Ii[i].push(push(pI(i, j), f, 1, fade(i, j), i));
    }
  }
  const tris: number[] = [];
  const quad = (a: number, b: number, c: number, e: number, out: boolean) => {
    // faces D when `out`
    const n = new THREE.Vector3().crossVectors(V(pos, 3 * b).sub(V(pos, 3 * a)), V(pos, 3 * c).sub(V(pos, 3 * a)));
    if (n.dot(D) > 0 === out) tris.push(a, b, c, b, e, c);
    else tris.push(a, c, b, b, c, e);
  };
  for (let i = 0; i < NU; i++) for (let j = 0; j < NR - 1; j++) {
    if (j === jC || (j < jC && wide[i] < 0.01 && wide[i + 1] < 0.01)) continue;
    quad(Oi[i][j], Oi[i + 1][j], Oi[i][j + 1], Oi[i + 1][j + 1], true);
    quad(Ii[i][j], Ii[i + 1][j], Ii[i][j + 1], Ii[i + 1][j + 1], false);
  }
  const wallSrc = new Map<number, number>();
  const wall = (a: number, b: number, c: number, e: number) => {
    const w = [a, b, c, e].map((k) => {
      const x = push(V(pos, 3 * k), flapA[k], rawA[k], fadeA[k], colOf[k]);
      wallSrc.set(x, k);
      return x;
    });
    tris.push(w[0], w[2], w[1], w[1], w[2], w[3]);
  };
  for (let i = i0; i < i1; i++) {
    wall(Oi[i][jF], Oi[i + 1][jF], Ii[i][jF], Ii[i + 1][jF]);
    if (wide[i] > 0.01 || wide[i + 1] > 0.01) wall(Oi[i][jC], Oi[i + 1][jC], Ii[i][jC], Ii[i + 1][jC]);
  }

  // ---- the model's gum under it is left out (cut exactly where the shell is solid)
  const cover = new Grid(...R4);
  cover.v.fill(0);
  for (let i = 0; i < NU; i++) for (let j = 0; j < NR - 1; j++) {
    if (j === jC || Math.min(fade(i, j), fade(i + 1, j), fade(i, j + 1), fade(i + 1, j + 1)) < 0.995) continue;
    const c = [plan(i, j), plan(i + 1, j), plan(i, j + 1), plan(i + 1, j + 1)];
    for (let x = 0; x <= 5; x++) for (let y = 0; y <= 5; y++) {
      const p = [0, 1].map((k) => mix(mix(c[0][k], c[1][k], x / 5), mix(c[2][k], c[3][k], x / 5), y / 5));
      cover.v[Math.round((p[1] - cover.b0) / cover.step) * cover.na + Math.round((p[0] - cover.a0) / cover.step)] = 1;
    }
  }
  const gg = m.geometries.get('gingiva')!, gix = gg.getIndex()!, dropped0 = new Set(gum0.drop);
  const gumCut = carve(gg, [...Array(gix.count / 3).keys()].filter((t) => !dropped0.has(t)), (p, r) => {
    const l = loc(p);
    return l.a > -2.2 - r && l.a < 1.8 + r && l.b > -2.1 - r && l.b < 1.8 + r;
  }, (p) => {
    const l = loc(p);
    // (and nothing of it inside the tooth's own space)
    if (sd8(p) < PDL + 0.05 || volAt(p) < 0) return true;
    if (!(cover.at(l.a, l.b) > 0.6)) return false;
    // (the gum on the far side of the ridge stays)
    const b = Hb.at(l.a, l.b);
    return !Number.isFinite(b) || l.h > b - 0.7;
  }, 0.025);
  const nShell = pos.length / 3;
  for (let k = 0; k < gumCut.pos.length / 3; k++) tris.push(push(V(gumCut.pos, 3 * k), 0, 0, 1, -1));
  const gumDrop = lowerGum(m, new Set(gumCut.gone));

  // ---- how each column peels
  const soft = (a: THREE.Vector3[]) => a.map((x, i) => a[Math.max(0, i - 1)].clone().add(x).add(a[Math.min(NU, i + 1)]).normalize());
  const h0 = cols.map((i) => pI(i, jH)), free = cols.map((i) => pI(i, jF));
  let dd = h0.map((x, i) => free[i].clone().sub(x).normalize()), nn = cols.map((i) => {
    const e = pI(Math.min(NU, i + 1), jH - 6).sub(pI(Math.max(0, i - 1), jH - 6)), n = new THREE.Vector3().crossVectors(e, dd[i]).normalize();
    return n.dot(D) < 0 ? n.negate() : n;
  });
  for (let it = 0; it < 25; it++) [dd, nn] = [soft(dd), soft(nn)];
  const frames: PeelFrame[] = cols.map((i) => ({ h: h0[i], a: new THREE.Vector3().crossVectors(dd[i], nn[i]).normalize(), d: dd[i], S: Math.max(0.05, free[i].clone().sub(h0[i]).dot(dd[i])) }));
  const blocked = (p: THREE.Vector3) => {
    const l = loc(p), s = surf(l.a, l.b);
    // (true distance to the jaw's surface: on steep bone the height alone would exaggerate)
    if (Number.isFinite(s) && l.h < s - PRESS && l.h > s - 1.2 && dist(mand, p) > PRESS + 0.02) return true;
    return (in7(p) && dist(t7, p) > 0.08) || (in6(p) && dist(t6, p) > PRESS);
  };
  // (on its way over the jaw's ridge the freed gum is held off the bone, towards the operator: found below)
  const dipOf = cols.map(() => Array(NR).fill(0) as number[]);
  const rowOf = pos.map(() => 0).slice(0, pos.length / 3);
  for (const i of cols) for (let j = 0; j < NR; j++) rowOf[Oi[i][j]] = rowOf[Ii[i][j]] = j;
  for (const [x, k] of wallSrc) rowOf[x] = rowOf[k];
  const peel = (k: number, turn2: number, f: number) => peelPoint(V(pos, 3 * k), frames[colOf[k]], turn2, f, D.clone().multiplyScalar(dipOf[colOf[k]][rowOf[k]]));
  const rest = new Set<number>();
  for (let k = 0; k < nShell; k++) if (flapA[k] && (blocked(V(pos, 3 * k)) || in7(V(pos, 3 * k)))) rest.add(k);
  const AMAX = deg(125);
  // (and a little more wherever it would still touch bone or a crown on its way)
  const wants = cols.map((i) => {
    if (i < i0 || i > i1) return 0;
    const a = AMAX * Math.min(smooth(0, 1, (i - i0) / Math.max(1, (iC - i0) * 0.95)), smooth(0, 17, i1 - i));
    return a;
  });
  for (let round = 0; round < 24; round++) {
    const more = cols.map(() => 0);
    for (let i = i0 + 1; i < i1; i++) {
      hit: for (let j = jF; j < jH; j++) for (const k of [Oi[i][j], Ii[i][j]]) if (!rest.has(k)) for (let x = 1; x <= 8; x++) if (blocked(peel(k, wants[i], x / 8))) {
        more[i] = 1;
        break hit;
      }
    }
    if (!more.some(Boolean)) break;
    const spread = more.map((_, i) => Math.max(0, ...more.map((v, k) => (v ? 1 - Math.abs(k - i) / 6 : 0))));
    for (const i of cols) for (let j = jF; j <= jH; j++) dipOf[i][j] += 0.035 * spread[i] * smooth(0, 0.35, V(pos, 3 * Ii[i][j]).sub(frames[i].h).dot(frames[i].d));
  }
  // at both ends the gum stays attached: what holds it off the bone fades out there together with the turn
  const ends = (i: number) => smooth(0, 12, i - i0) * smooth(0, 12, i1 - i);
  for (let j = 0; j < NR; j++) {
    let c = cols.map((i) => Math.min(dipOf[i][j], 0.6) * ends(i));
    for (let it = 0; it < 12; it++) c = c.map((x, i) => (c[Math.max(0, i - 1)] + 2 * x + c[Math.min(NU, i + 1)]) / 4);
    for (const i of cols) dipOf[i][j] = c[i];
  }
  const free2 = cols.map((i) => {
    if (i < i0 || i > i1) return 0;
    const ids = Array.from({ length: jH - jF + 1 }, (_, k) => jF + k).flatMap((j) => [Oi[i][j], Ii[i][j]]).filter((k) => !rest.has(k));
    for (let a = Math.max(wants[i], 0.001); a > 0; a -= 0.08) if (ids.every((k) => (ends(i) < 0.97 ? [8] : [1, 2, 3, 4, 5, 6, 7, 8]).every((x) => !blocked(peel(k, a, x / 8))))) return a;
    return 0;
  });
  const turn = free2.slice();
  // no release: it eases off to nothing at both ends
  for (const i of cols) turn[i] = Math.min(turn[i], wants[i]);
  for (let it = 0; it < 14; it++) {
    const c = turn.slice();
    for (let i = i0; i <= i1; i++) turn[i] = i === i0 || i === i1 ? 0 : Math.min(free2[i], (c[i - 1] + 2 * c[i] + c[i + 1]) / 4);
  }
  // (a column that would end up in the bone after the smoothing stops a little earlier or later)
  for (let i = i0; i <= i1; i++) {
    const ids = Array.from({ length: jH - jF + 1 }, (_, k) => jF + k).flatMap((j) => [Oi[i][j], Ii[i][j]]).filter((k) => !rest.has(k));
    const t0 = turn[i];
    for (let x = 0; x < 40; x++) {
      const t = t0 + (x % 2 ? 1 : -1) * Math.ceil(x / 2) * 0.03;
      if (t >= 0 && ids.every((k) => !blocked(peel(k, t, 1)))) {
        turn[i] = t;
        break;
      }
    }
  }
  // (no strip turns much further than the one beside it: that would tear the gum)
  const STEP = deg(10);
  for (let i = i0; i <= i1; i++) turn[i] = Math.min(turn[i], (i - i0) * STEP, i > i0 ? turn[i - 1] + STEP : 0);
  for (let i = i1; i >= i0; i--) turn[i] = Math.min(turn[i], (i1 - i) * STEP, i < i1 ? turn[i + 1] + STEP : 0);
  // (where a gently lifted end would still lie in the bone it is held off a little more, its neighbours with it)
  for (let round = 0; round < 80; round++) {
    const bad = cols.map((i) => i >= i0 && i <= i1 && Array.from({ length: jH - jF + 1 }, (_, k) => jF + k).some((j) => [Oi[i][j], Ii[i][j]].some((k) => !rest.has(k) && blocked(peel(k, turn[i], 1)))));
    if (!bad.some(Boolean)) break;
    for (const i of cols) {
      const w = Math.max(0, ...bad.map((b, k) => (b ? 1 - Math.abs(k - i) / 6 : 0)));
      for (let j = jF; j <= jH; j++) dipOf[i][j] += 0.03 * w * smooth(-0.15, 0.2, V(pos, 3 * Ii[i][j]).sub(frames[i].h).dot(frames[i].d));
    }
  }
  const turnA = pos.map(() => 0).slice(0, pos.length / 3);
  for (let k = 0; k < nShell; k++) if (flapA[k]) turnA[k] = turn[colOf[k]];
  const flapPoint = (k: number, f: number) => (flapA[k] ? peel(k, turnA[k], f) : V(pos, 3 * k));
  const flapAt = (f: number) => {
    const out = new Float32Array(pos.length);
    for (let k = 0; k < pos.length / 3; k++) flapPoint(k, f).toArray(out, 3 * k);
    return out;
  };
  let enter = 0;
  for (let k = 0; k < nShell; k++) if (flapA[k] && !rest.has(wallSrc.get(k) ?? k) && blocked(flapPoint(k, 1))) (enter++, DEBUG && console.log('IN', colOf[k], rowOf[k], rawA[k]));
  const over8 = cols.filter((i) => i >= iC + 2 && i <= iC + 14), open = Math.min(...over8.map((i) => turn[i])) * (180 / Math.PI);
  checks.push({ layer: 'mechanics', what: `flap peeled off the bone (turned out ${open.toFixed(0)}° over the tooth) without entering bone or a tooth`, ok: enter === 0 && open >= 80, value: enter, unit: 'points inside bone' });

  // ---- the line of the cut
  const inc = Array.from({ length: i1 - i0 + 1 }, (_, k) => V(pos, 3 * Oi[i0 + k][jF])), incN = inc.map(() => D.clone());
  const lingual = `lingual_nerve_${side}`, ln = m.bvh(lingual);
  const clear = Math.min(...inc.map((p) => dist(ln, p)));
  checks.push({ layer: 'anatomy', what: 'cut ↔ lingual nerve ≥ 3 mm', ok: clear >= 0.3, value: clear * 10, unit: 'mm' });
  const back = inc[inc.length - 1].clone().sub(inc[iC - i0]);
  checks.push({ layer: 'anatomy', what: 'the cut behind 37 runs backwards and towards the cheek', ok: back.z < -0.1 && back.x * mir > 0.2, value: (Math.atan2(back.x * mir, -back.z) * 180) / Math.PI, unit: '° to the cheek' });

  // ---- ways out: crown, then roots
  const inBone = (p: THREE.Vector3) => {
    const l = loc(p), s = surf(l.a, l.b);
    if (!Number.isFinite(s) || l.h > s - 0.01) return 0;
    const v = volAt(p);
    return v > 5 ? (dist(mand, p) < 0.05 ? 0 : 0.3) : Math.max(0, Math.min(v, s - l.h));
  };
  const pen7 = (p: THREE.Vector3) => (in7(p) ? dist(t7, p) : 0);
  const crownPts = pts8.filter((p) => along(p) > neck).filter((_, i) => i % 4 === 0), rootPts = pts8.filter((p) => along(p) < neck).filter((_, i) => i % 4 === 0);
  const worst = (mo: KitMotion, pts: THREE.Vector3[], cap: number) => {
    let w = 0;
    for (let s = 1; s <= 16; s++) {
      const M = poseAt(mo, mo.pivot, s / 16);
      for (const p of pts) {
        const x = p.clone().applyMatrix4(M);
        w = Math.max(w, inBone(x), pen7(x));
        if (w > cap) return w;
      }
    }
    return w;
  };
  const side8 = new THREE.Vector3().crossVectors(ax, D).normalize();
  const out = D.clone().multiplyScalar(2.4);
  const plus = (...v: [THREE.Vector3, number][]) => r3(v.reduce((s, [x, k]) => s.addScaledVector(x, k), new THREE.Vector3()));
  // (on the way out they also keep clear of the gum, folded or standing: points that would pass through it)
  const openGum = new MeshBVH(geometryOf(flapAt(1), tris));
  const through = (mo: KitMotion, pts: THREE.Vector3[]) => {
    let n = 0;
    const way = Array.from({ length: 25 }, (_, s) => poseAt(mo, mo.pivot, s / 24));
    for (const p of pts) for (let s = 0; s < 24; s++) {
      const a = p.clone().applyMatrix4(way[s]), d2 = p.clone().applyMatrix4(way[s + 1]).sub(a), len = d2.length(), h = len > 1e-6 && openGum.raycastFirst(new THREE.Ray(a, d2.divideScalar(len)), THREE.DoubleSide);
      if (h && h.distance <= len) {
        n++;
        break;
      }
    }
    return n;
  };
  const clearWay = (mo: KitMotion, pts: THREE.Vector3[], limit: number) => {
    const few = pts.filter((_, i) => i % 2 === 0);
    let best = { mo, n: through(mo, few), cost: 0 };
    const k = mo.offsets.length, o = mo.offsets.slice(0, k - 2), last = V(o[o.length - 1], 0);
    for (const turn of [0, 15, -15, 30, -30]) for (const early of [0, 0.35, 0.7]) for (const up of [0.25, 0.5, 0.8]) for (const fa of [0, -0.25, -0.5, -0.8, -1.1]) for (const fu of [0, -0.25, 0.25, 0.5]) {
      const sh = A.clone().multiplyScalar(fa).addScaledVector(U, fu), cost = Math.abs(fa) + Math.abs(fu) + Math.abs(turn) / 60 + early / 4;
      if (best.n === 0 && cost >= best.cost) continue;
      const next: KitMotion = { ...mo, axis: turn ? r3(side8) : mo.axis, degrees: turn || mo.degrees, offsets: [...o.slice(0, -1), r3(last.clone().addScaledVector(sh, early)), r3(last.clone().addScaledVector(D, up).addScaledVector(sh, Math.max(0.6, early))), r3(last.clone().addScaledVector(D, 1.4).addScaledVector(sh, 1)), r3(out.clone().addScaledVector(sh, 1.3))] };
      const n = through(next, few);
      if ((n < best.n || (n === best.n && cost < best.cost)) && worst(next, pts, limit) <= limit) best = { mo: next, n, cost };
    }
    if (DEBUG) console.log('gum on the way out', few.length, best.n, best.mo.degrees, best.mo.offsets);
    return { mo: best.mo, share: best.n / few.length };
  };
  let crownBest: { mo: KitMotion; w: number } | null = null;
  if (pose) {
    const up = new THREE.Vector3(0, 1, 0), dirs = [D, D.clone().add(up).normalize(), up, D.clone().add(ax).normalize(), ax, D.clone().addScaledVector(up, 0.4).normalize()];
    for (const [i, e] of dirs.entries()) for (const turnDeg of [0, 10, -10, 20, -20]) for (const l of [0.25, 0.5, 0.9]) {
      const mo: KitMotion = { offsets: [[0, 0, 0], plus([e, 0.5 * l]), plus([e, l]), plus([e, l], [D, 0.9]), plus([out, 1], [up, 0.5])], axis: r3(side8), degrees: turnDeg, pivot: r3(cutP) };
      const w = worst(mo, crownPts, crownBest?.w ?? 1) + Math.abs(turnDeg) * 1e-4 + i * 1e-4 + l * 1e-4;
      if (!crownBest || w < crownBest.w) crownBest = { mo, w };
    }
  }
  for (const turnDeg of pose ? [] : [0, 8, -8, 16, -16]) for (const axis of turnDeg ? [side8, ax] : [side8]) for (const lx of [0, -0.05, 0.05, -0.1]) for (const ly of [0, 0.08, -0.08]) {
    const mo: KitMotion = { offsets: [[0, 0, 0], plus([nPl, 0.3], [ax, lx], [side8, ly]), plus([nPl, 0.7], [ax, lx * 1.5], [side8, ly * 1.5]), plus([D, 1.4]), plus([out, 1])], axis: r3(axis), degrees: turnDeg, pivot: r3(cutP) };
    const w = worst(mo, crownPts, crownBest?.w ?? 1) + Math.abs(turnDeg) * 1e-4 + (Math.abs(lx) + Math.abs(ly)) * 1e-3;
    if (!crownBest || w < crownBest.w) crownBest = { mo, w };
  }
  let rootsBest: { mo: KitMotion; w: number } | null = null;
  for (const tilt of stays ? [] : [0, 15, 25, 35, 45, 55]) for (const l1 of [0.3, 0.45]) for (const l2 of [0.45, 0.6, 0.75]) for (const up of [0.1, 0.25, 0.4, 0.55]) {
    const mo: KitMotion = { offsets: [[0, 0, 0], plus([ax, l1 * 0.6], [nPl, 0.02]), plus([ax, l1], [nPl, up * 0.4]), plus([ax, l2], [nPl, up]), plus([ax, l2], [D, 1.2]), plus([out, 1], [ax, 0.4])], axis: r3(side8.clone().negate()), degrees: tilt, pivot: r3(cutP) };
    for (const sg of [1, -1]) {
      if (!tilt && sg < 0) continue;
      const mm = { ...mo, degrees: tilt * sg };
      const w = worst(mm, rootPts, rootsBest?.w ?? 1) + tilt * 1e-4;
      if (!rootsBest || w < rootsBest.w) rootsBest = { mo: mm, w };
    }
  }
  const pressed = 0.06;
  const wayC = clearWay(crownBest!.mo, crownPts, pressed), wayR = rootsBest ? clearWay(rootsBest.mo, rootPts, pressed) : null;
  crownBest!.mo = wayC.mo;
  if (rootsBest) rootsBest.mo = wayR!.mo;
  checks.push({ layer: 'mechanics', what: `${stays ? 'the crown passes the gum on its' : 'crown and roots pass the gum on their'} way out (points that touch it ≤ 3 %)`, ok: Math.max(wayC.share, wayR?.share ?? 0) <= 0.03, value: 100 * Math.max(wayC.share, wayR?.share ?? 0), unit: '%' });
  checks.push({ layer: 'mechanics', what: 'the crown comes out through the opening (bone or 37 pressed ≤ 0.6 mm)', ok: crownBest!.w <= pressed, value: crownBest!.w * 10, unit: 'mm' });
  if (!stays) checks.push({ layer: 'mechanics', what: 'the roots come forward into the space of the crown and out (≤ 0.6 mm)', ok: rootsBest!.w <= pressed, value: rootsBest!.w * 10, unit: 'mm' });

  // ---- the cut face at the neck (both pieces are closed there)
  const cap = (() => {
    const u = nPl.clone(), w = new THREE.Vector3().crossVectors(ax, u), loop: { r: number; t: number }[] = [];
    for (let t = 0; t < tooth.tris.length; t += 3) for (let k = 0; k < 3; k++) {
      const p = V(tooth.pos, 3 * tooth.tris[t + k]), s = V(tooth.pos, 3 * tooth.tris[t + ((k + 1) % 3)]), x = along(p) - neck, y = along(s) - neck;
      if (x < 0 === y < 0) continue;
      const v = p.lerp(s, x / (x - y)).sub(cutP);
      loop.push({ r: Math.hypot(v.dot(u), v.dot(w)), t: Math.atan2(v.dot(w), v.dot(u)) });
    }
    const N = 56, rad = Array.from({ length: N }, (_, k) => {
      const a = (k / N) * 2 * Math.PI - Math.PI, l = loop.filter((x) => Math.abs(Math.atan2(Math.sin(x.t - a), Math.cos(x.t - a))) < Math.PI / N);
      return l.length ? Math.max(...l.map((x) => x.r)) : NaN;
    });
    for (let k = 0; k < N; k++) if (!Number.isFinite(rad[k])) {
      let x = 1;
      while (!Number.isFinite(rad[(k + x) % N])) x++;
      rad[k] = rad[(k + x) % N];
    }
    const P3 = [...cutP.toArray()], T: number[] = [];
    rad.forEach((r, k) => {
      const a = (k / N) * 2 * Math.PI - Math.PI;
      P3.push(...cutP.clone().addScaledVector(u, 0.99 * r * Math.cos(a)).addScaledVector(w, 0.99 * r * Math.sin(a)).toArray());
      T.push(0, 1 + k, 1 + ((k + 1) % N));
    });
    return { pos: P3, tris: T, r: rad };
  })();
  const reach = Math.max(...cap.r);

  // ---- coronectomy: the stump, ground down flat until it lies below the edge of the bone all round
  const stump = (() => {
    if (!stays) return null;
    const up = new THREE.Vector3(0, 1, 0), u = nPl.clone(), w = new THREE.Vector3().crossVectors(ax, u);
    // (the edge of the bone on the tongue side and on the cheek side of the tooth, just outside it, before any bone is taken off)
    const rim = { tongue: -Infinity, cheek: -Infinity };
    for (const [k, s] of [['tongue', -1], ['cheek', 1]] as const) for (let x = 0.35; x <= 0.9; x += 0.05) for (const z of [-0.25, 0, 0.25]) {
      const h = mand.raycastFirst(new THREE.Ray(cutP.clone().add(new THREE.Vector3(s * mir * x, 1.6, z)), up.clone().negate()), THREE.DoubleSide);
      if (h && h.distance < 2.6) rim[k] = Math.max(rim[k], h.point.y);
    }
    const edge = Math.min(rim.tongue, rim.cheek);
    /** the slice across the tooth at this height along its axis: middle, radii (turning from u towards w), highest point */
    const ring = (lvl: number) => {
      const q2: THREE.Vector3[] = [], c = new THREE.Vector3(), N = 48;
      for (let t = 0; t < tooth.tris.length; t += 3) for (let k = 0; k < 3; k++) {
        const a = V(tooth.pos, 3 * tooth.tris[t + k]), b = V(tooth.pos, 3 * tooth.tris[t + ((k + 1) % 3)]), x = along(a) - lvl, y = along(b) - lvl;
        if (x < 0 !== y < 0) q2.push(a.lerp(b, x / (x - y)));
      }
      for (const p of q2) c.add(p);
      c.divideScalar(Math.max(1, q2.length));
      const polar = q2.map((p) => p.clone().sub(c)).map((v) => ({ r: Math.hypot(v.dot(u), v.dot(w)), a: Math.atan2(v.dot(w), v.dot(u)) }));
      const r = Array.from({ length: N }, (_, k) => {
        const l = polar.filter((x) => Math.abs(Math.atan2(Math.sin(x.a - (k / N) * 2 * Math.PI), Math.cos(x.a - (k / N) * 2 * Math.PI))) < (1.5 * Math.PI) / N);
        return l.length ? Math.max(...l.map((x) => x.r)) : NaN;
      });
      for (let k = 0; k < N; k++) if (!Number.isFinite(r[k])) {
        let x = 1;
        while (!Number.isFinite(r[(k + x) % N]) && x < N) x++;
        r[k] = r[(k + x) % N];
      }
      return { c: r3(c), r: r.map((x) => +(0.985 * x).toFixed(4)), top: Math.max(...q2.map((p) => p.y)) };
    };
    // ground down by 1.5 mm at least, and until all of it lies deep enough below the edge of the bone
    let low = neck - 0.15;
    while (ring(low).top > edge - spec.stumpBelow! && low > root0 + 0.5) low -= 0.01;
    const slices = Array.from({ length: 7 }, (_, k) => ring(mix(neck - 0.02, low, k / 6))), below = edge - ring(low).top, left = low - root0;
    if (DEBUG) console.log('stump', { rim, neck, low, below });
    checks.push({ layer: 'region', what: 'the whole stump ends below the edge of the bone on the cheek and on the tongue side (≥ 3 mm)', ok: below >= 0.3 - 1e-6, value: below * 10, unit: 'mm' });
    checks.push({ layer: 'region', what: 'taken off the stump (1.5–4 mm)', ok: neck - low >= 0.149 && neck - low <= 0.4, value: (neck - low) * 10, unit: 'mm' });
    checks.push({ layer: 'region', what: 'roots left in the bone', ok: left > 0.5, value: left * 10, unit: 'mm' });
    return { dir: r3(ax), u: r3(u), slices: slices.map(({ c, r }) => ({ c, r })), c: V(slices[6].c, 0), below };
  })();

  // ---- injections: the block, then the cheek side
  const needle = planNeedle(m, side, [obstacle('mandible', mand), ...lowerTeeth.map((id) => obstacle(id, m.bvh(id)))], c8);
  checks.push(...needle.checks);
  const buccalAt = (() => {
    const i = Math.round(mix(iC, i1, 0.45)), j = Math.round(mix(jF, jH, 0.42)), tip = at(...plan(i, j), mix(inH[i][j], outH[i][j], 0.3));
    const dir = D.clone().addScaledVector(A, -0.55).addScaledVector(U, 0.1).normalize();
    return { entry: tip.clone().addScaledVector(dir, 0.5), tip, barrel: tip.clone().addScaledVector(dir, 2) };
  })();

  // ---- stitches: three behind 37, one beside its margin at the front
  const sutures: { p: Vec3; n: Vec3; t: Vec3 }[] = [];
  for (const x of [0.12, 0.45, 0.78]) {
    const k = Math.round(mix(iC - i0 + 2, inc.length - 1, x)), a = inc[Math.max(0, k - 1)], b = inc[Math.min(inc.length - 1, k + 1)];
    const i = i0 + k, e = V(pos, 3 * Oi[Math.min(NU, i + 1)][jF + 2]).sub(V(pos, 3 * Oi[i - 1][jF + 2])), f = V(pos, 3 * Oi[i][jC - 2]).sub(V(pos, 3 * Oi[i][jF + 2]));
    const n = new THREE.Vector3().crossVectors(e, f).normalize();
    if (n.dot(D) < 0) n.negate();
    incN[k] = n;
    sutures.push({ p: r3(inc[k]), n: r3(n), t: r3(a.clone().sub(b).normalize()) }); // (knots on the cheek side)
  }

  // ---- instruments for the flap
  const iM = Math.round(mix(iC, i1, 0.3)), fM = frames[iM];
  const nAt = (i: number, j: number) => {
    const e = pI(Math.min(NU, i + 1), j).sub(pI(i - 1, j)), f = pI(i, Math.max(jF, j - 1)).sub(pI(i, Math.min(NR - 1, j + 1))), n = new THREE.Vector3().crossVectors(e, f).normalize();
    return n.dot(D) < 0 ? n.negate() : n;
  };
  const elevator = Array.from({ length: 11 }, (_, k) => {
    const j = Math.round(mix(jH, jF, Math.min(1, peelFront(k / 10, fM.S) / fM.S))), n = nAt(iM, Math.max(jF + 1, j));
    return { p: r3(pI(iM, j).addScaledVector(n, 0.012).addScaledVector(fM.d, 0.1)), n: r3(n), d: r3(fM.d) };
  });
  // the retractor: its tip on the bare bone just in front of the fold, the handle out over the folded gum, forwards and to the cheek
  const retractor = (() => {
    // (blade: 6 mm to either side of its middle, 3 mm wide each way; the handle rises along it and away from the bone.
    // Tilted up only as far as it needs to clear the folded gum: nothing of the flap may lie above the blade)
    const flapB = new MeshBVH(geometryOf(flapAt(1), tris.filter((_, k) => flapA[tris[k - (k % 3)]] > 0)));
    let best: { p: THREE.Vector3; n: THREE.Vector3; h: THREE.Vector3; over: number } | null = null;
    for (let up = 0.3; up < 3.2 && !(best && best.over === 0); up += 0.15) for (const di of [0, 3, 6, 9, 12, -3, -6]) for (const side2 of [-0.45, -0.2, 0, 0.25, -0.8]) for (const off2 of [0.16, 0.25, 0.35]) {
      const l = loc(flapPoint(Ii[Math.min(i1 - 4, iM + di)][jH - 2], 1));
      const h = U.clone().negate().addScaledVector(A, side2).addScaledVector(D, up).normalize(), n = D.clone().addScaledVector(h, -D.dot(h)).normalize(), w = new THREE.Vector3().crossVectors(n, h);
      const b0 = l.b + off2, p = at(l.a, b0, surf(l.a, b0) + 0.06).addScaledVector(h, 0.6);
      let over = 0;
      for (let x = -0.55; x <= 0.86; x += 0.1) for (const y of [-0.3, 0, 0.3]) if (flapB.raycastFirst(new THREE.Ray(p.clone().addScaledVector(h, x).addScaledVector(w, y).addScaledVector(n, 0.02), n), THREE.DoubleSide)) over++;
      if (Number.isFinite(p.x + p.y + p.z) && (!best || over < best.over)) best = { p, n, h, over };
    }
    if (DEBUG) console.log('retractor', best);
    checks.push({ layer: 'mechanics', what: 'the retractor blade lies in front of the folded gum', ok: best!.over === 0, value: best!.over, unit: 'points behind gum' });
    return { p: r3(best!.p), n: r3(best!.n), along: r3(best!.h), up: true };
  })();

  // ---- measured: how close the roots come to the nerve
  const ianId = `inferior_alveolar_nerve_${side}`, ian = m.bvh(ianId);
  const nr = pts8.reduce((b, p) => {
    const x = dist(ian, p);
    return x < b.d ? { d: x, p } : b;
  }, { d: Infinity, p: pts8[0] });
  const nrE = nearest(ian, nr.p), mm = (x: number) => (x * 10).toFixed(1);
  const measures = [{ a: r3(nr.p), b: r3(nrE), text: `${mm(nr.d)} mm to the nerve` }];
  const lowest = Math.min(...Array.from({ length: cavPos.length / 3 }, (_, k) => dist(ian, V(cavPos, 3 * k))));
  if (stays) checks.push({ layer: 'anatomy', what: 'the roots reach the nerve canal, and do not run through the nerve (0.1–1 mm)', ok: nr.d >= 0.01 && nr.d <= 0.1, value: nr.d * 10, unit: 'mm' });
  else checks.push({ layer: 'anatomy', what: 'bone between the opened space and the inferior alveolar nerve', ok: lowest > 0.05, value: lowest * 10, unit: 'mm' });

  // ---- visibility
  const guide = resolvedGuide(m, d);
  const handled = new Set(['mandible', 'gingiva', toothId, ...lowerTeeth]);
  const highlightParts = (i: number): Part[] => [...new Set(guide.steps[i].groups.flatMap((g) => g.ids).filter((id) => !handled.has(id) && m.geometries.has(id)))].map((id) => ({ name: id, ...meshOf(id) }));
  const teethParts: Part[] = lowerTeeth.map((id) => ({ name: id, ...meshOf(id) }));
  const mArr = meshOf('mandible'), goneM = new Set(cut.gone), mKeep: number[] = [];
  for (let t = 0; t < mTris; t++) if (!goneM.has(t)) mKeep.push(mArr.tris[3 * t], mArr.tris[3 * t + 1], mArr.tris[3 * t + 2]);
  const patchLeft = (open2: boolean) => (open2 ? patchTris.filter((_, k) => { const t = k - (k % 3); return (patchAt[patchTris[t]] + patchAt[patchTris[t + 1]] + patchAt[patchTris[t + 2]]) / 3 > 1; }) : patchTris);
  const patchFull = patchLeft(false), patchOpen = patchLeft(true);
  const piece = (crown: boolean, mo: KitMotion | null, s: number): Part => {
    const tr: number[] = [];
    for (let t = 0; t < tooth.tris.length; t += 3) if ((along(V(tooth.pos, 3 * tooth.tris[t]).add(V(tooth.pos, 3 * tooth.tris[t + 1])).add(V(tooth.pos, 3 * tooth.tris[t + 2])).divideScalar(3)) > neck) === crown) tr.push(tooth.tris[t], tooth.tris[t + 1], tooth.tris[t + 2]);
    const M = mo ? poseAt(mo, mo.pivot, s) : new THREE.Matrix4(), p = new Float32Array(tooth.pos.length);
    for (let k = 0; k < p.length / 3; k++) V(tooth.pos, 3 * k).applyMatrix4(M).toArray(p, 3 * k);
    return { name: crown ? 'crown' : 'roots', pos: p, tris: tr };
  };
  let stepNow = 0;
  // the retractor as a solid thing the cameras must see past (its shape: pipeline/build_instruments.py)
  const bladePart: Part = (() => {
    const x = V(retractor.along, 0), z = V(retractor.n, 0), y = new THREE.Vector3().crossVectors(z, x), q: number[] = [], t: number[] = [];
    const line = [[-0.62, 0, 0.02, 0.2], [0.62, -0.01, 0.06, 0.29], [0.85, -0.04, 0.3, 0.26], [1.35, -0.14, 0.92, 0.25], [2.34, -0.33, 2.17, 0.28], [3.76, -0.6, 3.9, 0.32]];
    for (const [a, b, c, w] of line) for (const e of [-w, w]) q.push(...V(retractor.p, 0).addScaledVector(x, a).addScaledVector(y, b + e).addScaledVector(z, c).toArray());
    for (let k = 0; k + 1 < line.length; k++) t.push(2 * k, 2 * k + 1, 2 * k + 2, 2 * k + 1, 2 * k + 3, 2 * k + 2);
    return { name: 'retractor', pos: q, tris: t };
  })();
  const partsAt = (vs: VisualState): Part[] => {
    const o: Part[] = [...teethParts, ...highlightParts(stepNow)];
    if (vs.crownOut < 0.9) o.push(piece(true, crownBest!.mo, vs.crownOut));
    if (vs.rootsOut < 0.9) o.push(piece(false, rootsBest?.mo ?? null, vs.rootsOut));
    if (vs.solid < 0.5) return o;
    if (vs.flap > 0.5) o.push(bladePart);
    o.push({ name: 'mandible', pos: mArr.pos, tris: mKeep }, { name: 'window', pos: patchPos, tris: vs.bone > 0.5 ? patchOpen : patchFull });
    if (vs.bone > 0) o.push({ name: 'cavity', pos: cavPos, tris: cavTris });
    o.push({ name: 'gingiva', pos: gArr.pos, tris: gumDrop.keep }, { name: 'tissue', pos: flapAt(vs.flap), tris });
    return o;
  };
  const cen = (t: number[], p: ArrayLike<number>, k: number) => V(p, 3 * t[k]).add(V(p, 3 * t[k + 1])).add(V(p, 3 * t[k + 2])).divideScalar(3);
  const bare = patchTris.filter((_, k) => f2.at(loc(cen(patchTris, patchPos, k - (k % 3))).a, loc(cen(patchTris, patchPos, k - (k % 3))).b) < 0.02);
  const outerFlap = tris.filter((_, k) => [0, 1, 2].every((x) => { const v = tris[k - (k % 3) + x]; return flapA[v] && !rawA[v] && colOf[v] > iC; }));
  const crownSeen = (() => {
    const c = piece(true, null, 0);
    return { pos: c.pos, tris: (c.tris as number[]).filter((_, k, a) => loc(cen(a, c.pos, k - (k % 3))).h > floorH(loc(cen(a, c.pos, k - (k % 3))).a, loc(cen(a, c.pos, k - (k % 3))).b) + 0.12) };
  })();
  const across8 = new THREE.Vector3().crossVectors(ax, nPl).normalize(); // from the cheek to the tongue side
  const kerf = Array.from({ length: 11 }, (_, k) => {
    const x = mix(-0.8, 0.8, k / 10) * reach, h = t8.raycastFirst(new THREE.Ray(cutP.clone().addScaledVector(across8, x).addScaledVector(nPl, 1.5), nPl.clone().negate()), THREE.DoubleSide);
    return h ? h.point.clone().addScaledVector(nPl, 0.01) : null;
  }).filter((p): p is THREE.Vector3 => !!p);
  const socketTris = cavTris.filter((_, k) => { const t = k - (k % 3), c = cen(cavTris, cavPos, t); return cavRaw[cavTris[t]] && along(c) > neck - 0.35 && V(cavN, 3 * cavTris[t]).dot(D) > 0.25; });
  // (what stands out of the gum)
  const crownOf = (id: string) => {
    const g = meshOf(id), ys = Array.from({ length: g.pos.length / 3 }, (_, k) => g.pos[3 * k + 1]), top = Math.max(...ys), lim = mix(top, Math.min(...ys), 0.3), t: number[] = [];
    for (let k = 0; k < g.tris.length; k += 3) if ([0, 1, 2].every((x) => ys[g.tris[k + x]] > lim)) t.push(g.tris[k], g.tris[k + 1], g.tris[k + 2]);
    return { pos: g.pos, tris: t };
  };
  const targetsFor = (prev: VisualState, next: VisualState): Target[] => {
    const o: Target[] = [];
    const add = (key: string, what: string, at3: VisualState, geo: Pick<Target, 'shape' | 'samples' | 'probe'>, ownP: string[], hide: string[]) => o.push({ key, what, kind: 'action', at: at3, own: ownP, hide, ...geo });
    for (const [k] of VISUAL_ORDER) {
      if ((next[k] ?? 0) <= (prev[k] ?? 0) || k === 'solid') continue;
      const mid = midState(prev, next, k);
      if (k === 'xray') {
        add('tooth', `the impacted ${spec.tooth}`, next, surfaceTarget(tooth), ['crown', 'roots'], ['crown', 'roots']);
        add('measures', 'the roots, the nerve below them and the distance between', next, curveTarget([nrE.clone().addScaledVector(ax, 0.45), nrE, nr.p, c8, c8.clone().lerp(nr.p, 0.5)]), [ianId, 'crown', 'roots'], ['measures', 'crown', 'roots']);
      }
      if (k === 'needle' && needle.path) {
        const n = needle.path, ps = Array.from({ length: 10 }, (_, j) => n.barrel.clone().lerp(n.entry, j / 9));
        for (let j = 1; j <= 8; j++) ps.push(n.entry.clone().lerp(n.tip, j / 8));
        add('needle', 'syringe and needle: nerve block', { ...mid, needle: 0.2 }, curveTarget(ps), [], ['needle']);
        add('needle2', 'syringe and needle: cheek side', { ...mid, needle: 0.8 }, curveTarget(Array.from({ length: 12 }, (_, j) => buccalAt.entry.clone().lerp(buccalAt.barrel, 1.6 * (1 - j / 11)))), [], ['needle']);
      }
      if (k === 'numb') {
        const f = [4, 5, 6, 7].map((n) => q * 10 + n);
        add('numb', `the teeth going numb (${f.join(', ')})`, mid, surfaceTarget(mergeArrays(f.map((n) => crownOf(byFdi.get(n)!)))), f.map((n) => byFdi.get(n)!), f.map((n) => `tooth:${n}`));
      }
      if (k === 'incision') add('incision', 'the cut round 37 and back towards the cheek', next, curveTarget(inc), ['tissue', id7], ['incision', 'tissue']);
      if (k === 'flap') add('flap', 'the raised flap and the bare bone over the tooth', next, surfaceTarget(mergeArrays([{ pos: patchPos, tris: bare }, { pos: flapAt(1), tris: outerFlap }])), ['window', 'tissue'], ['window', 'tissue']);
      if (k === 'bone') {
        add('bur', 'the bone where the bur works', { ...mid, bone: 0.4 }, curveTarget(burPath.map((p) => p.clone().addScaledVector(D, 0.12))), ['bur', 'window', 'crown', 'roots', 'cavity'], ['bur', 'window', 'crown', 'cavity']);
        add('crown', 'the uncovered crown', next, surfaceTarget(crownSeen), ['crown'], ['crown']);
      }
      if (k === 'cut') add('kerf', 'the cut between crown and roots', next, curveTarget(kerf), ['crown', 'roots'], ['crown', 'roots']);
      if (k === 'crownOut') {
        const w = { ...next, crownOut: 0.45 }, p = piece(true, crownBest!.mo, 0.45);
        add('crownOut', 'the crown on its way out', w, surfaceTarget(p), ['crown'], ['crown']);
        add('gap', 'the space it leaves in front of the roots', next, curveTarget([0.01, 0.2, 0.4, 0.6, 0.8].map((x) => cutP.clone().addScaledVector(ax, x).addScaledVector(nPl, 0.1))), ['roots', 'cavity'], ['roots', 'cavity']);
      }
      if (k === 'rootsOut') add('rootsOut', 'the roots on their way out', { ...next, rootsOut: 0.6 }, surfaceTarget(piece(false, rootsBest?.mo ?? null, 0.6)), ['roots'], ['roots']);
      if (k === 'trim' || (k === 'curette' && stays)) {
        const s = stump!.slices[6], w = new THREE.Vector3().crossVectors(V(stump!.dir, 0), V(stump!.u, 0)), N = s.r.length, face = [...s.c], ft: number[] = [];
        s.r.forEach((r, x) => {
          face.push(...V(s.c, 0).addScaledVector(V(stump!.u, 0), r * Math.cos((x / N) * 2 * Math.PI)).addScaledVector(w, r * Math.sin((x / N) * 2 * Math.PI)).toArray());
          ft.push(0, 1 + ((x + 1) % N), 1 + x);
        });
        add('stump', 'the stump of the roots, ground flat', next, surfaceTarget({ pos: face, tris: ft }), ['roots'], ['roots']);
      }
      if (k === 'curette') add('socket', stays ? 'the clean space over the roots' : 'the empty socket', next, surfaceTarget({ pos: cavPos, tris: socketTris }), ['cavity'], ['cavity']);
      if (k === 'sutures') add('sutures', 'the closed cut', next, curveTarget(inc.slice(iC - i0)), ['tissue'], ['sutures', 'tissue', 'incision']);
    }
    o.push({ key: 'orient', what: `orientation: ${n7}`, kind: 'orientation', at: next, own: [id7], hide: [`tooth:${n7}`], ...surfaceTarget(meshOf(id7)) });
    return o;
  };
  const vis = planViews(m, d, {
    targetsFor: (i, a, b) => ((stepNow = i), targetsFor(a, b)),
    partsAt: (vs, i) => ((stepNow = i), partsAt(vs)),
    solidIds: ['mandible', ...lowerTeeth],
    dirOk: (v) => (stepNow === 0 ? v.x * mir > 0.2 : stepNow === 1 ? v.z > 0.5 && v.y > 0.15 && v.x * mir > -0.45 : stays && stepNow >= 4 && v.x * mir < 0.1 ? false : v.dot(D) > (stepNow === 2 ? 0.95 : stepNow === 5 ? 0.88 : 0.55)),
    minRadius: (i) => (i === 2 ? 1.15 : stays && (i === 5 || i === 7) ? 0.42 : 0.65), // (the cut: with 36 and 37 in the picture)
    store,
  });

  if (DEBUG)
    console.log({ ax: r3(ax), root0, crown1, neck, NU, i0, iC, i1, wide: wide.filter((_, i) => i % 6 === 0).map((x) => x.toFixed(2)).join(' '), turn: turn.filter((_, i) => i % 5 === 0).map((x) => ((x * 180) / Math.PI).toFixed(0)).join(' '), dip: cols.filter((i) => i % 5 === 0).map((i) => Math.max(...dipOf[i]).toFixed(2)).join(' '), free: free2.filter((_, i) => i % 5 === 0).map((x) => ((x * 180) / Math.PI).toFixed(0)).join(' '), S: frames.filter((_, i) => i % 8 === 0).map((f) => f.S.toFixed(2)).join(' '), rest: rest.size, crown: crownBest, roots: rootsBest, m7: m7.map((p) => p.map((x) => x.toFixed(2)).join()).join(' '), m6: m6.map((p) => p.map((x) => x.toFixed(2)).join()).join(' '), cut: cut.gone.length, gum: gumCut.gone.length, cav: cavTris.length / 3, patch: patchTris.length / 3, tissue: tris.length / 3 });

  // normals: the shell's own; the gum pieces keep the model's
  const nrm = (() => {
    const g = geometryOf(pos, tris);
    g.computeVertexNormals();
    const a = Float32Array.from(g.getAttribute('normal').array as Float32Array);
    a.set(gumCut.nrm, 3 * nShell);
    return a;
  })();
  const nv = pos.length / 3;
  const fr = (n: number, f: (x: PeelFrame) => number[]) => {
    const a = new Float32Array(nv * n);
    for (let k = 0; k < nv; k++) a.set(f(frames[Math.max(0, colOf[k])]), n * k);
    return a;
  };
  const kit: Omit<SurgeryKit, 'version' | 'id' | 'bin' | 'checks' | 'stats'> = {
    replaces: [toothId, 'mandible', 'gingiva', ...lowerTeeth],
    solid: ['mandible', 'gingiva', ...lowerTeeth],
    tooth: { id: toothId, ...(pose ? { pos: store('f32', pose.pos) } : {}) },
    bone: { source: 'mandible', sourceTris: mTris, drop: store('u32', cut.gone), patchPos: store('f32', patchPos), patchRemoveAt: store('f32', patchAt), patchIdx: store('u32', patchTris), patchNrm: store('f32', patchN) },
    gingiva: { source: 'gingiva', sourceTris: gumDrop.sourceTris, drop: store('u32', gumDrop.drop) },
    tissue: {
      pos: store('f32', pos),
      tris: store('u32', tris),
      flap: store('f32', flapA),
      bend: store('f32', Float32Array.from({ length: nv }, (_, k) => (flapA[k] ? dipOf[colOf[k]][rowOf[k]] : 0))),
      raw: store('f32', rawA),
      owner: store('f32', new Float32Array(nv)),
      peel: store('f32', new Float32Array(3)),
      turn: store('f32', turnA),
      fade: store('f32', fadeA),
      hingeP: store('f32', fr(3, (x) => x.h.toArray())),
      hingeA: store('f32', fr(3, (x) => x.a.toArray())),
      hingeD: store('f32', fr(4, (x) => [...x.d.toArray(), x.S])),
      nrm: store('f32', nrm),
    },
    flap: { hinge: [r3(frames[i0].h), r3(frames[i1].h)] },
    incision: inc.map((p, k) => {
      const l = loc(i0 + k < iC ? p.clone().lerp(V(pos, 3 * Oi[i0 + k][jF + 3]), smooth(0, 6, iC - i0 - k)) : p), g = Hg.at(l.a, l.b);
      return r3(at(l.a, l.b, Math.max(l.h, Number.isFinite(g) ? g : -9) + 0.012));
    }),
    section: { point: r3(cutP), normal: r3(ax) },
    crown: crownBest!.mo,
    roots: rootsBest?.mo ?? null,
    whole: null,
    wisdom: {
      out: r3(D),
      cavity: { pos: store('f32', cavPos), nrm: store('f32', cavN), raw: store('f32', cavRaw), tris: store('u32', cavTris) },
      cap: { pos: store('f32', cap.pos), tris: store('u32', cap.tris) },
      bur: burPath.map(r3),
      kerf: { across: r3(across8), from: r3(nPl), radius: +reach.toFixed(3) },
      socket: r3(stump ? stump.c.clone().addScaledVector(ax, 0.12) : cutP.clone().addScaledVector(ax, -0.2)),
      elevator,
      retractor,
      ...(stump ? { stump: { dir: stump.dir, u: stump.u, slices: stump.slices } } : {}),
    },
    measures,
    measuresUntil: stays ? 'healed' : 'crownOut',
    needle: null,
    needles: needle.path ? [{ ...needle.path, label: 'Nerve block' }, { ...buccalAt, label: 'Cheek side' }].map((n) => ({ label: n.label, entry: r3(n.entry), tip: r3(n.tip), barrel: r3(n.barrel) })) : undefined,
    numb: numbedBy(m, side, q).filter((id) => id !== toothId),
    sutures,
    views: vis.views,
  };
  const all: KitCheck[] = [...checks, ...vis.checks];
  return { kit, checks: all, stats: { nerveMm: +mm(nr.d), flapDeg: +open.toFixed(0) } };
}

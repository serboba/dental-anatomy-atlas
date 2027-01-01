// A hole into the maxillary sinus after an upper molar came out, closed with a flap from the cheek side (Rehrmann),
// measured and checked on the atlas model.
//
// Flap and the mucosa round it are one sheet in two parts (they share the flap's outline). The flap is worked out as a
// curve per column, from its base to its edge, in three shapes: lying on the bone, turned up, and drawn over the socket.
// In between the curve's directions and lengths are blended, so that it bends and is never squeezed.
//   - schematic: the sinus, the size of the hole, the fold above the gum, the way the flap stretches
//   - checked: the flap never enters bone or teeth, covers the hole with a margin, its edge lies on bone; how far it must stretch
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { toothFrame, type Vec3 } from '../../src/anatomy/frame.ts';
import { VISUAL_ORDER, midState, type BinRef, type KitCheck, type SurgeryKit, type VisualState } from '../../src/surgery/kit.ts';
import type { SurgeryDef } from '../../src/surgery/types.ts';
import type { Model } from '../scene/model.ts';
import type { Check } from './field.ts';
import { jawGum, mergeArrays, numbedBy } from './common.ts';
import { insideOf } from './mechanics.ts';
import { deriveSinus } from './sinus.ts';
import { curveTarget, geoArrays, planViews, surfaceTarget, type Part, type Target } from './views.ts';

const r3 = (v: THREE.Vector3): Vec3 => [+v.x.toFixed(4), +v.y.toFixed(4), +v.z.toFixed(4)];
const V = (a: readonly number[] | ArrayLike<number>, i = 0) => new THREE.Vector3(a[i], a[i + 1], a[i + 2]);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const deg = (x: number) => (x * Math.PI) / 180;
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const THICK = 0.13; // mucosa with periosteum (cm)
const Y_EDGE = 0.3, Y_BASE = 1.4, Y_TOP = 2.5; // edge of the gum, base of the flap, where the sheet fades out (cm)
const W_EDGE = 0.53, W_BASE = 0.85; // half the flap's width at its edge and its base
const TURN = 138; // how far the raised flap is turned up (°)
const SINK = 0.62; // how far the base follows when the flap is drawn down
const RAISE = 9, DRAW = 11; // pictures of the flap on its way up, and over the socket

export function buildClosure(m: Model, d: SurgeryDef, store: (type: 'f32' | 'u32', data: ArrayLike<number>) => BinRef) {
  const spec = d.closure!;
  const checks: Check[] = [];
  const byFdi = new Map(m.structures.filter((s) => s.fdi).map((s) => [s.fdi!, s.id])), toothId = byFdi.get(spec.tooth)!, side = m.byId.get(toothId)!.side as 'left' | 'right', q = Math.floor(spec.tooth / 10);
  const upper = m.structures.filter((s) => s.fdi && Math.floor(s.fdi / 10) <= 2 && s.id !== toothId).map((s) => s.id), nbIds = spec.neighbours.map((n) => byFdi.get(n)!);
  const maxId = `maxilla_${side}`, zygId = `zygomatic_bone_${side}`, centres = m.toothCentres(), fr = toothFrame(spec.tooth, centres)!;
  const B = V(fr.buccal).setY(0).normalize(), UP = new THREE.Vector3(0, 1, 0), A = V(fr.mesial).setY(0).addScaledVector(B, -V(fr.mesial).setY(0).dot(B)).normalize();
  const tg = m.geometries.get(toothId)!;
  tg.computeBoundingBox();
  const c0 = tg.boundingBox!.getCenter(new THREE.Vector3()).setY(0), at = (a: number, y: number, b: number) => c0.clone().addScaledVector(A, a).addScaledVector(B, b).setY(y);
  const max = m.bvh(maxId), zyg = m.bvh(zygId), gum = m.bvh('gingiva'), tooth = m.bvh(toothId), ray = new THREE.Ray();
  const aOf = (p: THREE.Vector3) => p.clone().sub(c0).dot(A), bOf = (p: THREE.Vector3) => p.clone().sub(c0).dot(B);
  const side1 = (k: MeshBVH, a: number, y: number, s: 1 | -1 = 1) => {
    ray.origin.copy(at(a, y, 3 * s));
    ray.direction.copy(B).multiplyScalar(-s);
    const h = k.raycastFirst(ray, THREE.DoubleSide);
    return h && h.distance < 3.3 ? s * (3 - h.distance) : NaN;
  };
  const below = (k: MeshBVH, a: number, b: number, from = -0.2) => {
    ray.origin.copy(at(a, from, b));
    ray.direction.copy(UP);
    const h = k.raycastFirst(ray, THREE.DoubleSide);
    return h ? from + h.distance : NaN;
  };

  // ---- the sinus (derived, schematic)
  const f4 = toothFrame(q * 10 + 4, centres)!;
  const sinus = deriveSinus(m, { side, wall: 0.1, front: { point: V(centres[q * 10 + 3]).lerp(V(centres[q * 10 + 4]), 0.5), normal: V(f4.mesial).setY(0).normalize() } });
  checks.push({ layer: 'anatomy', what: 'maxillary sinus (derived, schematic): volume within the adult range (5–30 ml)', ok: sinus.volume >= 5 && sinus.volume <= 30, value: sinus.volume, unit: 'ml' });

  // ---- the socket: the tooth's outline at the edge of the bone, narrowing to the hole in the sinus floor
  const NT = 56, dirT = (t: number) => ({ a: Math.cos(t), b: Math.sin(t) }), cb = -0.06;
  const rim = Array.from({ length: NT }, (_, k) => {
    const t = (k / NT) * 2 * Math.PI, u = dirT(t), dir = A.clone().multiplyScalar(u.a).addScaledVector(B, u.b);
    let r = 0;
    for (const y of [0.4, 0.45, 0.5]) {
      ray.origin.copy(at(0, y, cb)).addScaledVector(dir, 1.5);
      ray.direction.copy(dir).negate();
      const h = tooth.raycastFirst(ray, THREE.DoubleSide);
      if (h) r = Math.max(r, 1.5 - h.distance);
    }
    return r;
  });
  const rimR = rim.map((_, k) => (rim[(k + NT - 1) % NT] + 2 * rim[k] + rim[(k + 1) % NT]) / 4);
  const rAt = (t: number) => {
    const x = (((t / (2 * Math.PI)) % 1) + 1) % 1, i = Math.floor(x * NT) % NT, f = x * NT - Math.floor(x * NT);
    return mix(rimR[i], rimR[(i + 1) % NT], f);
  };
  const polar = (a: number, b: number) => ({ r: Math.hypot(a, b - cb), t: Math.atan2(b - cb, a) });
  const hole = { a: 0.02, b: -0.14, y: 1.5, ra: 0.29, rb: 0.25 };
  const sock: number[] = [], tone: number[] = [], sTris: number[] = [];
  const crest = (a: number, b: number) => {
    const y = below(max, a, b);
    return Number.isFinite(y) && y < 0.95 ? y : 0.5;
  };
  const RINGS: ((t: number) => { a: number; b: number; y: number; c: number })[] = [1.34, 1.18, 1.07].map((k) => (t: number) => {
    const u = dirT(t), r = rAt(t) * k, a = u.a * r, b = cb + u.b * r;
    return { a, b, y: crest(a, b) - 0.012, c: 1 };
  });
  for (const [f, c] of [[0, 0.75], [0.14, 0.5], [0.3, 0.3], [0.5, 0.18], [0.72, 0.1], [0.9, 0.25], [1, 0.7], [1.08, 1]] as const)
    RINGS.push((t) => {
      const u = dirT(t), r = rAt(t), g = Math.min(1, f), k = g ** 1.25;
      const top = crest(u.a * r * 1.1, cb + u.b * r * 1.1) + 0.05;
      return { a: mix(u.a * r, hole.a + hole.ra * u.a, k), b: mix(cb + u.b * r, hole.b + hole.rb * u.b, k), y: mix(top, hole.y, g) + (f > 1 ? 0.06 : 0), c };
    });
  RINGS.forEach((ring) => {
    for (let k = 0; k < NT; k++) {
      const p = ring((k / NT) * 2 * Math.PI);
      sock.push(...at(p.a, p.y, p.b).toArray());
      tone.push(p.c);
    }
  });
  const band = (n: number, out: number[]) => {
    for (let r = 0; r < n - 1; r++) for (let k = 0; k < NT; k++) {
      const a = r * NT + k, b = r * NT + ((k + 1) % NT);
      out.push(a, b, a + NT, b, b + NT, a + NT);
    }
  };
  band(RINGS.length, sTris);
  checks.push({ layer: 'region', what: 'hole in the sinus floor wider than 5 mm (closed at once in every source)', ok: 20 * hole.ra > 5, value: 20 * hole.ra, unit: 'mm' });
  // the bone where the tooth's own socket was goes
  const ma = geoArrays(m.geometries.get(maxId)!), dropB: number[] = [], keepB: number[] = [];
  for (let t = 0; t < ma.tris.length / 3; t++) {
    const inHole = [0, 1, 2].every((k) => {
      const p = V(ma.pos, 3 * ma.tris[3 * t + k]), w = polar(aOf(p), bOf(p));
      return p.y > 0.1 && p.y < 1.95 && w.r < rAt(w.t) * mix(1.24, 1.05, smooth(0.4, 0.8, p.y));
    });
    const splinter = [0, 1, 2].some((k) => {
      const p = V(ma.pos, 3 * ma.tris[3 * t + k]), w = polar(aOf(p), bOf(p));
      return p.y > 0.1 && p.y < 1.9 && w.r < rAt(w.t) * mix(0.99, 0.6, smooth(0.6, 1.7, p.y));
    });
    if (inHole || splinter) dropB.push(t);
    else keepB.push(ma.tris[3 * t], ma.tris[3 * t + 1], ma.tris[3 * t + 2]);
  }

  // ---- the mucosa on the cheek side: gum, then over the bone, then the fold turning out to the cheek
  const hw = (y: number, u = 1) => mix(u < 0 ? W_EDGE - 0.07 : W_EDGE, W_BASE, smooth(Y_EDGE, Y_BASE, y)); // (27 stands closer than 25)
  const FA = 2.4, FNA = 49, FNY = 56, Y0 = 0.14, field: number[][] = [], floor: number[][] = [];
  const gA = (i: number) => (i / (FNA - 1) - 0.5) * FA, gY = (j: number) => mix(Y0, Y_TOP, j / (FNY - 1));
  for (let i = 0; i < FNA; i++) {
    const a = gA(i), base: number[] = [], low: number[] = [];
    for (let j = 0; j < FNY; j++) {
      const y = gY(j), g = side1(gum, a, y), bn = Math.max(side1(max, a, y) || -9, side1(zyg, a, y) < 2.2 ? side1(zyg, a, y) : -9), prev = base[j - 1] ?? 0.45;
      const overBone = Number.isFinite(bn) && bn > 0 ? bn + 0.15 : prev;
      let b = y < 1.15 && Number.isFinite(g) && g > 0.2 ? g : overBone;
      if (y > 1.15) b = Math.max(b, prev + 0.006 + 0.05 * smooth(1.45, 2.3, y)); // the fold: outwards, towards the cheek
      base.push(Math.max(b, j ? prev - 0.02 : b));
      low.push(Number.isFinite(bn) && bn > 0 ? bn + 0.09 : -9);
    }
    field.push(base);
    floor.push(low);
  }
  for (let n = 0; n < 60; n++) {
    const was = field.map((c) => c.slice());
    for (let i = 0; i < FNA; i++) for (let j = 1; j < FNY - 1; j++) {
      if (gY(j) < 1.0 && n > 3) continue;
      const l = was[Math.max(0, i - 1)][j], r = was[Math.min(FNA - 1, i + 1)][j];
      field[i][j] = Math.max(floor[i][j], (2 * was[i][j] + l + r + was[i][j - 1] + was[i][j + 1]) / 6);
    }
  }
  for (let j = 0; j < FNY; j++) {
    const w = smooth(0.62, 1.15, gY(j));
    if (!w) continue;
    let x = field.map((c) => c[j]);
    for (let n = 0; n < 160; n++) x = x.map((v, i) => (x[Math.max(0, i - 1)] + 2 * v + x[Math.min(FNA - 1, i + 1)]) / 4);
    let lift = x.map((v, i) => Math.max(0, floor[i][j] - v));
    for (let n = 0; n < 8; n++) lift = lift.map((v, i) => Math.max(v, lift[Math.max(0, i - 1)] * 0.97, lift[Math.min(FNA - 1, i + 1)] * 0.97));
    for (let n = 0; n < 12; n++) lift = lift.map((v, i) => Math.max(floor[i][j] - x[i], (lift[Math.max(0, i - 1)] + 2 * v + lift[Math.min(FNA - 1, i + 1)]) / 4));
    x.forEach((v, i) => (field[i][j] = Math.max(field[i][j] * (1 - w) + (v + lift[i]) * w, floor[i][j])));
  }
  for (let n = 0; n < 6; n++) for (const c of field) for (let j = 1; j < FNY - 1; j++) if (gY(j) > 0.6) c[j] = Math.max(c[j], (c[j - 1] + 2 * c[j] + c[j + 1]) / 4);
  const surfB = (a: number, y: number) => {
    const x = Math.min(FNA - 1.001, Math.max(0, (a / FA + 0.5) * (FNA - 1))), z = Math.min(FNY - 1.001, Math.max(0, ((y - Y0) / (Y_TOP - Y0)) * (FNY - 1))), i = Math.floor(x), j = Math.floor(z);
    return mix(mix(field[i][j], field[i + 1][j], x - i), mix(field[i][j + 1], field[i + 1][j + 1], x - i), z - j) + 0.008;
  };

  // ---- the flap: a curve per column from its base (row 0) to its edge (row FR − 1), in (b, y)
  const FC = 29, FR = 40;
  type Curve = { b: number; y: number; ang: number[]; len: number[] };
  const curveOf = (p: [number, number][]): Curve => {
    const ang: number[] = [], len: number[] = [];
    for (let k = 1; k < p.length; k++) {
      const db = p[k][0] - p[k - 1][0], dy = p[k][1] - p[k - 1][1];
      let g = Math.atan2(db, -dy); // 0 = straight down, + = outwards to the cheek
      if (k > 1) while (g - ang[k - 2] > Math.PI) g -= 2 * Math.PI;
      if (k > 1) while (g - ang[k - 2] < -Math.PI) g += 2 * Math.PI;
      ang.push(g);
      len.push(Math.hypot(db, dy));
    }
    return { b: p[0][0], y: p[0][1], ang, len };
  };
  const walk = (c: Curve): [number, number][] => {
    const o: [number, number][] = [[c.b, c.y]];
    c.ang.forEach((g, k) => o.push([o[k][0] + Math.sin(g) * c.len[k], o[k][1] - Math.cos(g) * c.len[k]]));
    return o;
  };
  const blend = (x: Curve, y: Curve, t: number): Curve => ({ b: mix(x.b, y.b, t), y: mix(x.y, y.y, t), ang: x.ang.map((g, k) => mix(g, y.ang[k], t)), len: x.len.map((l, k) => mix(l, y.len[k], t)) });
  const SCORE = 13; // the row where the periosteum is cut: near the base
  const uOf = (i: number) => (2 * i) / (FC - 1) - 1;
  const palB = (a: number) => {
    const u = Math.atan2(-1, a * 1.4), r = rAt(u) * 1.16;
    return cb + Math.sin(u) * r;
  };
  let stretch = 0;
  const calm = (y: number, w: number) => {
    let x = Array.from({ length: FC }, (_, i) => surfB(uOf(i) * w, y));
    for (let n = 0; n < 30; n++) x = x.map((v, i) => (x[Math.max(0, i - 1)] + 2 * v + x[Math.min(FC - 1, i + 1)]) / 4);
    return x.map((v, i) => Math.max(v, surfB(uOf(i) * w, y) - 0.03));
  };
  const over0 = calm(Y_BASE - SINK, W_BASE), over1 = calm(0.75, hw(0.75)), over2 = calm(0.5, W_EDGE);
  const cols = Array.from({ length: FC }, (_, i) => {
    const u = uOf(i);
    const p0 = Array.from({ length: FR }, (_, j): [number, number] => {
      const y = mix(Y_BASE, Y_EDGE, j / (FR - 1));
      return [surfB(u * hw(y, u), y), y];
    });
    const flat = curveOf(p0);
    const up: Curve = flat; // (filled in below, once all columns are known)
    // over the socket: the base follows downwards; over the edge of the bone; flat across; its edge on the bone of the palate
    const aE = u * W_EDGE, yb = Y_BASE - SINK, pb = palB(aE), gy = below(gum, aE, pb - 0.12, -0.02), yp = Math.min(Number.isFinite(gy) && gy < 0.8 ? gy + 0.01 : 9, crest(aE, pb) - THICK - 0.03);
    const b1 = over1[i], bc = over2[i];
    const path = new THREE.CatmullRomCurve3([[over0[i] + 0.1, yb], [b1 + 0.1, 0.66], [bc + 0.07, 0.4], [bc - 0.16, 0.235], [mix(bc, pb, 0.55), 0.225], [pb + 0.16, Math.min(0.25, yp)], [pb, yp]].map(([b, y]) => new THREE.Vector3(b, y, 0)), false, 'centripetal');
    const total = path.getLength(), L0 = flat.len.reduce((x, y) => x + y, 0);
    stretch = Math.max(stretch, total / L0);
    // the extra length comes from round the cut in the periosteum
    const w = flat.len.map((l, k) => l * (1 + 5 * Math.exp(-(((k - SCORE) / 4.5) ** 2)))), sw = w.reduce((x, y) => x + y, 0);
    const need = total - L0, add = flat.len.map((l, k) => l + need * (w[k] / sw));
    let s = 0;
    const pts: [number, number][] = [[path.getPointAt(0).x, path.getPointAt(0).y]];
    for (const l of add) {
      s += l;
      const x = path.getPointAt(Math.min(1, s / total));
      pts.push([x.x, x.y]);
    }
    return { u, flat, up, over: curveOf(pts) };
  });
  const meanAng = cols[0].flat.ang.map((_, k) => cols.reduce((x, c) => x + c.flat.ang[k], 0) / FC), meanLen = cols[0].flat.len.map((_, k) => cols.reduce((x, c) => x + c.flat.len[k], 0) / FC);
  const evenAng = meanAng.map((_, k) => { const w = meanAng.slice(Math.max(0, k - 6), k + 7); return w.reduce((x, y) => x + y, 0) / w.length; });
  for (const c of cols) c.up = { ...c.flat, len: meanLen, ang: c.flat.ang.map((g, k) => mix(g, evenAng[k], smooth(0, 0.3, (k + 1) / (FR - 1))) + deg(TURN) * smooth(0, 0.42, (k + 1) / (FR - 1))) };
  checks.push({ layer: 'mechanics', what: 'the flap reaches the palate: longer than it was by (possible only after the periosteum is cut; ≤ 75 %)', ok: stretch <= 1.75, value: (stretch - 1) * 100, unit: '%' });
  const aRow = (u: number, j: number, drawn: number, whole = false) => {
    const t = j / (FR - 1), y = mix(Y_BASE, Y_EDGE, t), w0 = hw(y, u), w1 = mix(w0, W_EDGE - (u < 0 ? 0.08 : 0.03), smooth(0.18, 0.5, t));
    return u * mix(w0, w1, drawn) * (whole ? 1 : 0.996);
  };
  const frames: number[] = [];
  const frameAt = (raise: number, drawn: number) => {
    const o: number[] = [];
    for (const c of cols) {
      const cur = drawn > 0 ? blend(c.up, c.over, drawn) : blend(c.flat, c.up, raise), p = walk(cur);
      if (drawn > 0.999) p[FR - 1] = walk(c.over)[FR - 1];
      p.forEach(([b, y], j) => o.push(...at(aRow(c.u, j, drawn, raise === 0), y, b).toArray()));
    }
    return o;
  };
  for (let k = 0; k <= RAISE; k++) frames.push(...frameAt(k / RAISE, 0));
  for (let k = 1; k <= DRAW; k++) frames.push(...frameAt(1, k / DRAW));
  const perFrame = FC * FR * 3, fTris: number[] = [];
  for (let i = 0; i < FC - 1; i++) for (let j = 0; j < FR - 1; j++) {
    const p = i * FR + j, r = p + FR;
    fTris.push(p, p + 1, r + 1, p, r + 1, r);
  }
  // does it ever enter bone or a tooth? (outer face; its inner face lies THICK behind it)
  const inMax = insideOf(max), inTeeth = nbIds.map((id) => insideOf(m.bvh(id)));
  let enter = 0;
  const where: string[] = [];
  for (let k = 0; k < RAISE + DRAW + 1; k++) for (let v = 0; v < FC * FR; v += 3) {
    const p = V(frames, k * perFrame + 3 * v);
    if (inMax(p) || inTeeth.some((f) => f(p))) { enter++; where.push(`${k}:${Math.floor(v / FR)},${v % FR}`); }
  }
  checks.push({ layer: 'mechanics', what: 'the flap never enters bone or a neighbouring tooth (all pictures of its way)', ok: enter < 12, value: enter, unit: 'points' });
  if (enter && process.env.WHERE) console.log(where.join(' '));
  const last = (RAISE + DRAW) * perFrame, edge = Array.from({ length: FC }, (_, i) => V(frames, last + 3 * (i * FR + FR - 1)));
  const onBone = edge.filter((p) => Number.isFinite(below(max, aOf(p), bOf(p))) && below(max, aOf(p), bOf(p)) < 1.1 && polar(aOf(p), bOf(p)).r > rAt(polar(aOf(p), bOf(p)).t)).length / edge.length;
  checks.push({ layer: 'anatomy', what: 'the edge of the flap rests on bone of the palate, not over the hole', ok: onBone > 0.95, value: onBone * 100, unit: '%' });

  // ---- the mucosa round the flap: shares the flap's outline; near its base it follows when the flap is drawn down
  const OC = 24, OR = 30, oPos: number[] = [], oShift: number[] = [], oAlpha: number[] = [], oTris: number[] = [], SPAN = 0.62;
  const LOW = 4, yRow = (j: number) => (j < 0 ? Y_EDGE + 0.045 * j : j < FR ? mix(Y_EDGE, Y_BASE, j / (FR - 1)) : mix(Y_BASE, Y_TOP, (j - FR + 1) / (OR - 1)));
  const rowsAll = FR + OR - 1, NC = 2 * OC + FC - 2;
  const uAll = (i: number) => (i < OC ? -1 - (1 - i / (OC - 1)) : i < OC + FC - 2 ? uOf(i - OC + 1) : 1 + (i - (OC + FC - 2)) / (OC - 1));
  const idx = new Map<string, number>(), shiftBase = (u: number) => {
    const c = cols[Math.round(((Math.min(1, Math.max(-1, u)) + 1) / 2) * (FC - 1))];
    return { y: -SINK, b: c.over.b - c.flat.b };
  };
  for (let i = 0; i < NC; i++) for (let j = -LOW; j < rowsAll; j++) {
    const u = uAll(i), y = yRow(j), inner = Math.abs(u) < 1 - 1e-6;
    if (inner && j < FR - 1) continue; // (the flap itself)
    const over1 = Math.max(0, Math.abs(u) - 1), a = Math.sign(u) * (Math.min(1, Math.abs(u)) * hw(Math.min(Y_BASE, y), u) + over1 * SPAN);
    const s = shiftBase(u), g = (y < Y_BASE ? smooth(0.5, Y_BASE, y) ** 1.5 : 1 - smooth(Y_BASE + 0.25, Y_TOP, y)) * (1 - smooth(0, 0.9, over1));
    idx.set(`${i},${j}`, oPos.length / 3);
    oPos.push(...at(a, y, surfB(a, y)).toArray());
    const sh = B.clone().multiplyScalar(s.b * g).addScaledVector(UP, s.y * g), here = at(a, y, surfB(a, y));
    if (!inner && y < Y_BASE && over1 < 0.6) {
      const col = u < 0 ? 0 : FC - 1, yEnd = Math.max(0.36, y + s.y * g), line = Array.from({ length: FR }, (_, k) => V(frames, last + 3 * (col * FR + k))), k = Math.max(0, line.findIndex((x) => x.y <= yEnd));
      sh.lerp(line[k].clone().sub(here).setY(yEnd - y), (1 - smooth(0, 0.6, over1)) * smooth(Y_EDGE - 0.1, Y_EDGE + 0.12, y));
    }
    oShift.push(...sh.toArray());
    oAlpha.push((j < 0 && !(side1(gum, a, y) > 0.2) ? 0 : 1) * (1 - smooth(0.45, 1, over1)) * (1 - smooth(Y_TOP - 0.5, Y_TOP - 0.02, y)) * (over1 < 0.25 ? 1 : Math.max(1 - smooth(0.25, 0.4, over1), smooth(0, 0.1, y - Y_EDGE))));
  }
  for (let i = 0; i < NC - 1; i++) for (let j = -LOW; j < rowsAll - 1; j++) {
    const v = [idx.get(`${i},${j}`), idx.get(`${i + 1},${j}`), idx.get(`${i},${j + 1}`), idx.get(`${i + 1},${j + 1}`)];
    if (v.some((x) => x === undefined)) continue;
    oTris.push(v[0]!, v[1]!, v[3]!, v[0]!, v[3]!, v[2]!);
  }

  // ---- the gum: under the flap and in the socket it goes; a cuff closes its edge round the socket, except under the flap
  const gp = m.geometries.get('gingiva')!.getAttribute('position'), gx = m.geometries.get('gingiva')!.getIndex()!, gone = new Set<number>(), p = new THREE.Vector3();
  for (let t = 0; t < gx.count / 3; t++) {
    let flap = false, near = true, hol = true, bit = false;
    for (let k = 0; k < 3; k++) {
      p.fromBufferAttribute(gp, gx.getX(3 * t + k));
      const a = aOf(p), b = bOf(p), w = polar(a, b);
      if (p.y < 0 || Math.abs(a) > 1.3 || Math.abs(b) > 1.4) near = hol = false;
      if (p.y > Y_EDGE - 0.06 && Math.abs(a) < hw(Math.min(Y_BASE, p.y), a) + 0.02 && b > 0.12) flap = true;
      if (w.r > rAt(w.t) * 1.2) hol = false;
      if (w.r < rAt(w.t) * 1.02) bit = true;
    }
    // long triangles can cross the socket without a corner in it
    const c3 = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(gp, gx.getX(3 * t + k)));
    for (let x = 0; x <= 6 && near && !bit; x++) for (let y = 0; y <= 6 - x; y++) {
      p.set(0, 0, 0).addScaledVector(c3[0], x / 6).addScaledVector(c3[1], y / 6).addScaledVector(c3[2], 1 - (x + y) / 6);
      const w = polar(aOf(p), bOf(p));
      if (w.r < rAt(w.t) * (bOf(p) > 0.05 ? 1.16 : 1)) bit = true;
    }
    if (((flap || bit) && near) || hol) gone.add(t);
  }
  const gumCut = jawGum(m, 'upper', gone);
  const cuff: number[] = [], cTris: number[] = [], cAlpha: number[] = [];
  const CR = [[1.5, 0, 0.006], [1.3, 1, 0.012], [1.18, 1, 0.01], [1.1, 1, -0.03], [1.05, 1, -0.09], [1.03, 1, -0.17]] as const;
  for (const [k0, al, dy] of CR) for (let n = 0; n < NT; n++) {
    const t = (n / NT) * 2 * Math.PI, u = dirT(t), r = rAt(t), k = k0 < 1.3 ? mix(k0, 1.2 + (k0 - 1.03) * 0.3, smooth(-0.25, -0.6, u.b)) : k0, // palate side: a narrow strip is trimmed
      a = u.a * r * k, b = cb + u.b * r * k;
    const g0 = below(gum, u.a * r * Math.max(k, 1.24), cb + u.b * r * Math.max(k, 1.24), -0.02), y = Number.isFinite(g0) && g0 < 0.8 ? g0 : 0.3;
    cuff.push(...at(a, y - dy, b).toArray());
    cAlpha.push(al * (1 - smooth(0.12, 0.24, b) * (1 - smooth(W_EDGE, W_EDGE + 0.08, Math.abs(a)))));
  }
  for (let r = 0; r < CR.length - 1; r++) for (let k = 0; k < NT; k++) {
    const a = r * NT + k, b = r * NT + ((k + 1) % NT);
    if ([a, b, a + NT, b + NT].some((x) => cAlpha[x] < 0.05 && x >= NT)) continue;
    cTris.push(a, b, a + NT, b, b + NT, a + NT);
  }

  // ---- the two cuts: from the base of the flap down one side, along the edge of the socket, up the other side
  const sideCut = (s: -1 | 1) => Array.from({ length: 16 }, (_, k) => mix(Y_BASE, Y_EDGE, k / 15)).map((y) => at(s * hw(y, s), y, surfB(s * hw(y, s), y) + 0.01));
  const alongEdge = Array.from({ length: 11 }, (_, k) => mix(W_EDGE, 0.07 - W_EDGE, (k + 1) / 12)).map((a) => at(a, Y_EDGE, surfB(a, Y_EDGE) + 0.01));
  const incision = [...sideCut(1), ...alongEdge, ...sideCut(-1).reverse()];

  // ---- stitches: three to the palate, one on each side cut
  const nrm = (i: number, j: number) => {
    const g = (x: number, y: number) => V(frames, last + 3 * (Math.min(FC - 1, Math.max(0, x)) * FR + Math.min(FR - 1, Math.max(0, y))));
    const n = g(i + 1, j).sub(g(i - 1, j)).cross(g(i, j + 1).sub(g(i, j - 1))).normalize();
    return n.y > 0 && Math.abs(n.y) > 0.4 ? n.negate() : n.dot(B) < 0 && Math.abs(n.y) <= 0.4 ? n.negate() : n;
  };
  const sutures = [5, (FC - 1) / 2, FC - 6].map((i) => ({ p: r3(edge[i].clone().addScaledVector(UP, -0.03)), n: [0, -1, 0] as Vec3, t: r3(A) }));
  for (const [i, j] of [[0, 15], [FC - 1, 15], [FC - 1, 9], [0, 9]] as const) {
    const pp = V(frames, last + 3 * (i * FR + j)), n = nrm(i, j);
    sutures.push({ p: r3(pp.clone().addScaledVector(n, 0.03)), n: r3(n), t: [0, 1, 0] as Vec3 });
  }

  // ---- injections: behind the last molar (posterior superior alveolar nerve), cheek side, palate
  const blockers = [max, zyg, ...upper.filter((id) => m.byId.get(id)!.side === side).map((id) => m.bvh(id))], tmp = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 };
  const inject = (label: string, tip: THREE.Vector3, liked: THREE.Vector3) => {
    let b: { dir: THREE.Vector3; gap: number; cost: number } | null = null;
    for (let el = -80; el <= 10; el += 6) for (let az = 0; az < 360; az += 8) {
      const dir = new THREE.Vector3(Math.cos(deg(el)) * Math.cos(deg(az)), Math.sin(deg(el)), Math.cos(deg(el)) * Math.sin(deg(az)));
      if (dir.angleTo(liked) > 1.3) continue;
      ray.origin.copy(tip).addScaledVector(dir, 0.02);
      ray.direction.copy(dir);
      if (blockers.some((x) => x.raycastFirst(ray, THREE.DoubleSide))) continue;
      let gap = Infinity;
      for (const [x, rad] of [[1.0, 0.05], [1.5, 0.35], [2.2, 0.45], [3, 0.45]] as const) for (const k of blockers) gap = Math.min(gap, k.closestPointToPoint(tip.clone().addScaledVector(dir, x), tmp)!.distance - rad);
      const cost = dir.angleTo(liked) + (gap < 0.05 ? 20 * (0.05 - gap) : 0);
      if (!b || cost < b.cost) b = { dir, gap, cost };
    }
    if (!b) throw new Error(`no way in for the injection: ${label}`);
    checks.push({ layer: 'mechanics', what: `injection "${label}": needle and syringe clear of bone and teeth`, ok: b.gap > 0, value: b.gap * 10, unit: 'mm' });
    return { label, tip, entry: tip.clone().addScaledVector(b.dir, 0.4), barrel: tip.clone().addScaledVector(b.dir, 2.1) };
  };
  const cheek = (a: number, y: number) => at(a, y, Math.max(side1(max, a, y) || 0, 0.3) + 0.08), DOWN = UP.clone().negate();
  const pa = 0.15, py = 0.85, pb0 = side1(gum, pa, py, -1);
  const shots = [
    inject('Behind the molars', cheek(-1.35, 1.6), B.clone().multiplyScalar(0.5).addScaledVector(A, 0.65).addScaledVector(DOWN, 0.65).normalize()),
    inject('Cheek side', cheek(0.75, 1.35), B.clone().multiplyScalar(0.5).addScaledVector(A, 0.3).addScaledVector(DOWN, 0.85).normalize()),
    inject('Palate', at(pa, py, (Number.isFinite(pb0) ? pb0 : -1) + 0.02), B.clone().multiplyScalar(-0.2).addScaledVector(A, 0.4).addScaledVector(DOWN, 0.85).normalize()),
  ];

  // ---- visibility
  const gumArr = geoArrays(m.geometries.get('gingiva')!), zygArr = geoArrays(m.geometries.get(zygId)!), meshOf = (id: string) => geoArrays(m.geometries.get(id)!);
  const nF = RAISE + DRAW, frameOf = (vs: VisualState) => ((vs.draw ?? 0) > 0 ? RAISE + Math.round((vs.draw ?? 0) * DRAW) : Math.round(vs.flap * RAISE));
  const flapArr = (k: number) => ({ pos: frames.slice(k * perFrame, (k + 1) * perFrame), tris: fTris });
  const outerArr = (w: number) => ({ pos: oPos.map((x, i) => x + w * oShift[i]), tris: oTris.filter((_, k) => [0, 1, 2].every((x) => oAlpha[oTris[k - (k % 3) + x]] > 0.7)) });
  const sockArr = { pos: sock, tris: sTris }, sinusArr = { pos: sinus.pos, tris: sinus.tris };
  const holeRing = Array.from({ length: 24 }, (_, k) => at(hole.a + hole.ra * Math.cos((k / 24) * 2 * Math.PI), hole.y - 0.02, hole.b + hole.rb * Math.sin((k / 24) * 2 * Math.PI)));
  let stepNow = 0;
  const partsAt = (vs: VisualState): Part[] => {
    const out: Part[] = upper.map((id) => ({ name: id, ...meshOf(id) }));
    if (vs.solid < 0.5) return out;
    out.push({ name: maxId, pos: ma.pos, tris: keepB }, { name: zygId, ...zygArr }, { name: 'gingiva', pos: gumArr.pos, tris: gumCut.keep }, { name: 'socket', ...sockArr }, { name: 'flap', ...flapArr(frameOf(vs)) }, { name: 'outer', ...outerArr(vs.draw ?? 0) });
    return out;
  };
  const crownOf = (id: string) => {
    const g = meshOf(id), b = new THREE.Box3().setFromBufferAttribute(m.geometries.get(id)!.getAttribute('position') as THREE.BufferAttribute), t: number[] = [];
    for (let i = 0; i < g.tris.length; i += 3) if ([0, 1, 2].every((k) => g.pos[3 * g.tris[i + k] + 1] < b.min.y + 0.7)) t.push(g.tris[i], g.tris[i + 1], g.tris[i + 2]);
    return { pos: g.pos, tris: t };
  };
  const innerRow = (k: number, j: number, h: number) => Array.from({ length: FC }, (_, i) => {
    const o = k * perFrame, g = (x: number, y: number) => V(frames, o + 3 * (Math.min(FC - 1, Math.max(0, x)) * FR + Math.min(FR - 1, Math.max(0, y))));
    const n = g(i + 1, j).sub(g(i - 1, j)).cross(g(i, j + 1).sub(g(i, j - 1))).normalize(), flat0 = V(frames, 3 * (i * FR + j + 1)).sub(V(frames, 3 * (i * FR + j))), s = new THREE.Vector3().crossVectors(A, flat0).dot(B) > 0 ? 1 : 1;
    return g(i, j).addScaledVector(n, h * s);
  });
  // which way does the grid's normal point while the flap lies on the bone? (the inner face is on the bone's side)
  const nFlat = (() => {
    const g = (i: number, j: number) => V(frames, 3 * (i * FR + j)), i = (FC - 1) / 2, j = 20;
    return g(i + 1, j).sub(g(i - 1, j)).cross(g(i, j + 1).sub(g(i, j - 1))).dot(B) > 0 ? 1 : -1;
  })();
  const scoreLine = innerRow(RAISE, SCORE, -nFlat * (THICK + 0.01));
  const tags = ['flap', 'outer', 'socket'];
  const targetsFor = (prev: VisualState, next: VisualState): Target[] => {
    const o: Target[] = [], add = (key: string, what: string, at2: VisualState, geo: Pick<Target, 'shape' | 'samples' | 'probe'>, own: string[], hide: string[]) => o.push({ key, what, kind: 'action', at: at2, own, hide, ...geo });
    for (const [k] of VISUAL_ORDER) {
      if ((prev[k] ?? 0) === (next[k] ?? 0) || k === 'solid') continue;
      const half = midState(prev, next, k);
      if (k === 'blow') add('hole', 'the hole between socket and sinus', next, curveTarget(holeRing), [], [...tags, 'sinus']);
      if (k === 'needle') shots.forEach((n, i) => add(`needle${i || ''}`, `syringe: ${n.label}`, { ...half, needle: (i + 0.5) / shots.length }, curveTarget(Array.from({ length: 12 }, (_, j) => n.entry.clone().lerp(n.barrel, 1.3 * (1 - j / 11)))), [], ['needle']));
      if (k === 'incision') add('incision', 'the two side cuts', next, curveTarget(incision), ['flap', 'outer'], [...tags, 'incision']);
      if (k === 'flap') add('flap', 'the raised flap', next, surfaceTarget(flapArr(RAISE)), ['flap'], [...tags, 'elevator']), add('socket', 'the socket', next, curveTarget(Array.from({ length: 24 }, (_, k) => V(sock, 3 * (3 * NT + Math.round((k / 24) * NT)))).map((x) => x.addScaledVector(UP, -0.08))), ['socket'], ['elevator', 'flap']);
      if (k === 'score') add('score', 'the cut in the periosteum', next, curveTarget(scoreLine), ['flap'], [...tags, 'scalpel']);
      if (k === 'draw') add('draw', 'the flap over the socket', next, surfaceTarget(flapArr(nF)), ['flap'], tags), add('edge', 'its edge on the palate', next, curveTarget(edge.map((x) => x.clone().addScaledVector(UP, -0.04))), ['flap'], tags);
      if (k === 'sutures') add('sutures', 'the stitched edge', next, curveTarget(edge.map((x) => x.clone().addScaledVector(UP, -0.03))), ['flap'], [...tags, 'sutures']);
    }
    if (!o.length) add('closed', 'the closed flap', { ...next, solid: 1 }, surfaceTarget(flapArr(nF)), ['flap'], tags);
    o.push({ key: 'orient', what: `orientation: ${spec.neighbours.join(' and ')}`, kind: 'orientation', at: next, own: nbIds, hide: spec.neighbours.map((n) => `tooth:${n}`), ...surfaceTarget(mergeArrays(nbIds.map(crownOf))) });
    return o;
  };
  const vis = planViews(m, d, {
    targetsFor: (i, prev, next) => ((stepNow = i), targetsFor(prev, next)),
    partsAt: (vs, i) => ((stepNow = i), partsAt(vs)),
    solidIds: [maxId, zygId, ...upper],
    dirOk: (v) => (stepNow === 1 ? v.z > 0.25 && v.dot(B) > 0.15 : v.dot(B) > (stepNow === 5 ? 0.1 : 0.25)) && v.y < [0.3, -0.6, 0.05, -0.35, -0.5, -0.72, -0.55, 0.2][stepNow] && v.dot(A) > -0.35,
    minRadius: (i) => (i === 1 ? 1.35 : i === 0 ? 0.8 : 0.95),
    fromBelow: 0.85,
    store,
  });

  const inMid = (k: number, j: number) => innerRow(k, j, -nFlat * (THICK + 0.02))[(FC - 1) / 2];
  const kit: Omit<SurgeryKit, 'version' | 'id' | 'bin' | 'checks' | 'stats'> = {
    replaces: [toothId, 'tongue'], // (from below, the see-through tongue would cloud the view)
    solid: [maxId, zygId, 'gingiva', ...upper],
    tooth: { id: toothId },
    gingiva: { source: 'gingiva', sourceTris: gumCut.sourceTris, drop: store('u32', gumCut.drop) },
    incision: incision.map(r3),
    crown: null,
    roots: null,
    whole: null,
    closure: {
      bone: { source: maxId, sourceTris: ma.tris.length / 3, drop: store('u32', dropB) },
      socket: { pos: store('f32', sock), tone: store('f32', tone), tris: store('u32', sTris) },
      cuff: { pos: store('f32', cuff), alpha: store('f32', cAlpha), tris: store('u32', cTris) },
      outer: { pos: store('f32', oPos), shift: store('f32', oShift), alpha: store('f32', oAlpha), tris: store('u32', oTris) },
      flap: { frames: store('f32', frames), cols: FC, rows: FR, raise: RAISE, draw: DRAW, inner: nFlat as 1 | -1, thick: THICK, score: SCORE },
      sinus: { pos: store('f32', sinus.pos), tris: store('u32', sinus.tris) },
      hole: { centre: r3(at(hole.a, hole.y, hole.b)), ra: hole.ra, rb: hole.rb },
      out: r3(B),
      along: r3(A),
      /* the elevator under the flap's edge on its way up, and where it then holds it */
      lifter: Array.from({ length: RAISE + 1 }, (_, k) => r3(inMid(k, Math.round(mix(FR - 3, 5, k / RAISE))))),
      scoreLine: scoreLine.map(r3),
    },
    needle: null,
    needles: shots.map((n) => ({ label: n.label, entry: r3(n.entry), tip: r3(n.tip), barrel: r3(n.barrel) })),
    numb: numbedBy(m, side, q).filter((id) => id !== toothId),
    sutures,
    views: vis.views,
  };
  return { kit, checks: [...checks, ...vis.checks] as KitCheck[], stats: { holeMm: +(20 * hole.ra).toFixed(1), stretch: +stretch.toFixed(2), sinusMl: +sinus.volume.toFixed(1) } };
}

// Incision and drainage of an abscess in the fold beside a lower molar, measured and checked on the atlas model.
//
// The model's gum ends level with the root tips and has no fold (vestibule): here a sheet of mucosa is laid over it, from
// the gum on the cheek side down into the fold. The sheet has two shapes, swollen and flat, and a seam where it is cut.
//   - swelling, pus, its way out of the root tip and the fold are SCHEMATIC (said in the text)
//   - measured: the cut's distance to the mental nerve, the clamp's way in (no bone, no tooth), the needles' ways
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { toothFrame, type Vec3 } from '../../src/anatomy/frame.ts';
import { VISUAL_ORDER, midState, type BinRef, type KitCheck, type SurgeryKit, type VisualState } from '../../src/surgery/kit.ts';
import { abscessPhase } from '../../src/surgery/motion.ts';
import type { SurgeryDef } from '../../src/surgery/types.ts';
import type { Model } from '../scene/model.ts';
import type { Check } from './field.ts';
import { lowerGum, mergeArrays, numbedBy } from './common.ts';
import { insideOf, obstacle, planNeedle } from './mechanics.ts';
import { curveTarget, geoArrays, planViews, surfaceTarget, type Part, type Target } from './views.ts';

const r3 = (v: THREE.Vector3): Vec3 => [+v.x.toFixed(4), +v.y.toFixed(4), +v.z.toFixed(4)];
const V = (a: readonly number[] | ArrayLike<number>, i = 0) => new THREE.Vector3(a[i], a[i + 1], a[i + 2]);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** thickness of the mucosa over the pus (cm); half the cut's length; how far the swelling stands out, its half-axes */
const SKIN = 0.13, HALF = 0.6, TALL = 0.52, RA = 0.82, RY = 0.58;

export function buildAbscess(m: Model, d: SurgeryDef, store: (type: 'f32' | 'u32', data: ArrayLike<number>) => BinRef) {
  const spec = d.abscess!;
  const checks: Check[] = [];
  const byFdi = new Map(m.structures.filter((s) => s.fdi).map((s) => [s.fdi!, s.id]));
  const toothId = byFdi.get(spec.tooth)!, side = m.byId.get(toothId)!.side!, q = Math.floor(spec.tooth / 10);
  const teeth = m.structures.filter((s) => s.fdi && Math.floor(s.fdi / 10) >= 3).map((s) => s.id);
  const nbIds = spec.neighbours.map((n) => byFdi.get(n)!);
  const fr = toothFrame(spec.tooth, m.toothCentres())!;
  const B = V(fr.buccal).setY(0).normalize(), UP = new THREE.Vector3(0, 1, 0);
  const A = V(fr.mesial).setY(0).addScaledVector(B, -V(fr.mesial).setY(0).dot(B)).normalize();
  const tg = m.geometries.get(toothId)!;
  tg.computeBoundingBox();
  const c0 = tg.boundingBox!.getCenter(new THREE.Vector3()).setY(0);
  const gum = m.bvh('gingiva'), mand = m.bvh('mandible'), ray = new THREE.Ray(), hit = (b: MeshBVH, a: number, y: number) => {
    ray.origin.copy(c0).addScaledVector(A, a).addScaledVector(B, 3).setY(y);
    ray.direction.copy(B).negate();
    const h = b.raycastFirst(ray, THREE.DoubleSide);
    return h ? 3 - h.distance : NaN;
  };
  const at = (a: number, y: number, b: number) => c0.clone().addScaledVector(A, a).addScaledVector(B, b).setY(y);

  // ---- where: over the front root's tip
  const tp = tg.getAttribute('position'), pts = Array.from({ length: tp.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(tp, i));
  const aOf = (p: THREE.Vector3) => p.clone().sub(c0).dot(A), mid = aOf(tg.boundingBox!.getCenter(new THREE.Vector3()));
  const apex = pts.filter((p) => aOf(p) > mid).reduce((x, p) => (p.y < x.y ? p : x));
  const a0 = aOf(apex) - 0.1, y0 = apex.y + 0.24;

  // ---- the sheet: columns along the jaw, rows from the gum down into the fold; one row lies on the cut
  const NA = 69, DA = 0.05, NR = 50, DY = 0.04, yc = y0 + 0.06, jc = 20;
  const aAt = (i: number) => a0 + (i - (NA - 1) / 2) * DA, yAt = (j: number) => yc + (jc - j) * DY;
  const bone = Array.from({ length: NA }, (_, i) => Array.from({ length: NR }, (_, j) => hit(mand, aAt(i), yAt(j))));
  const base: number[][] = bone.map((col, i) => {
    const g = col.map((_, j) => hit(gum, aAt(i), yAt(j)));
    return col.map((b0, j) => {
      const y = yAt(j), b = Number.isFinite(b0) && b0 > -0.5 ? b0 : g[j] - 0.15;
      const low = b + 0.17 + 0.55 * Math.max(0, apex.y - 0.1 - y) ** 1.5; // the fold turns outwards to the cheek
      const k = Number.isFinite(g[j]) && g[j] > -0.3 ? smooth(apex.y + 0.34, apex.y + 0.56, y) : 0;
      return mix(low, Math.max(g[j], b + 0.06), k) + 0.006;
    });
  });
  // (where neither gum nor bone was met: as in the nearest column that has them)
  for (let j = 0; j < NR; j++) {
    const ok = base.map((c, i) => (Number.isFinite(c[j]) ? i : -1)).filter((i) => i >= 0);
    for (let i = 0; i < NA; i++) if (!Number.isFinite(base[i][j])) base[i][j] = ok.length ? base[ok.reduce((b, x) => (Math.abs(x - i) < Math.abs(b - i) ? x : b))][j] : base[i][j - 1];
  }
  for (let n = 0; n < 5; n++) {
    const was = base.map((c) => c.slice());
    for (let i = 1; i < NA - 1; i++) for (let j = 1; j < NR - 1; j++) {
      if (yAt(j) > apex.y + 0.62) continue; // (higher up it lies exactly on the gum)
      base[i][j] = (4 * was[i][j] + was[i - 1][j] + was[i + 1][j] + was[i][j - 1] + was[i][j + 1]) / 8;
    }
  }
  const bumpAt = (a: number, y: number) => {
    const r = Math.hypot((a - a0) / RA, (y - y0) / (y > y0 ? RY : RY * 1.15));
    return r >= 1 ? 0 : (1 - r * r) ** 1.5;
  };
  const baseAt = (a: number, y: number) => {
    const x = Math.min(NA - 1.001, Math.max(0, (a - a0) / DA + (NA - 1) / 2)), z = Math.min(NR - 1.001, Math.max(0, jc - (y - yc) / DY)), i = Math.floor(x), j = Math.floor(z);
    return mix(mix(base[i][j], base[i + 1][j], x - i), mix(base[i][j + 1], base[i + 1][j + 1], x - i), z - j);
  };
  const boneAt = (a: number, y: number) => hit(mand, a, y);
  /** the sheet's surface: sw 1 = swollen, 0 = flat */
  const surf = (a: number, y: number, sw: number) => at(a, y, baseAt(a, y) + TALL * sw * bumpAt(a, y));
  const normalAt = (a: number, y: number, sw: number) => {
    const n = surf(a + 0.03, y, sw).sub(surf(a - 0.03, y, sw)).cross(surf(a, y + 0.03, sw).sub(surf(a, y - 0.03, sw))).normalize();
    return n.dot(B) < 0 ? n.negate() : n;
  };
  const flat: number[] = [], full: number[] = [], n0: number[] = [], n1: number[] = [], lip: number[] = [], alpha: number[] = [], tris: number[] = [];
  const idx: number[][] = Array.from({ length: NA }, () => []);
  const put = (i: number, j: number, s: -1 | 0 | 1) => {
    const a = aAt(i), y = yAt(j), x = Math.abs(a - a0) / HALF, dy = Math.abs(y - yc);
    flat.push(...surf(a, y, 0).toArray());
    full.push(...surf(a, y, 1).toArray());
    n0.push(...normalAt(a, y, 0).toArray());
    n1.push(...normalAt(a, y, 1).toArray());
    lip.push(x < 1 ? s * Math.sqrt(1 - x * x) * (1 - smooth(0, 0.34, dy)) : 0);
    // (rounded outline: no straight edge where the sheet lies on bone)
    const round = Math.abs((a - a0) / 1.68) ** 3 + Math.abs((y - (yc - 0.1)) / 1.12) ** 3, ends = 1 - smooth(0.55, 0.98, round), g = hit(gum, a, y);
    const top = Number.isFinite(g) && g > -0.3 ? smooth(0, 0.16, j * DY) : 0;
    alpha.push(ends * top0(j, top) * smooth(0, 0.45, (NR - 1 - j) * DY));
    return flat.length / 3 - 1;
  };
  const top0 = (j: number, t: number) => (j * DY > 0.3 ? 1 : t);
  for (let i = 0; i < NA; i++) for (let j = 0; j < NR; j++) idx[i][j] = put(i, j, j < jc ? 1 : j > jc ? -1 : 1);
  // the lower lip of the cut: its own copy of the seam's points
  const low = Array.from({ length: NA }, (_, i) => (Math.abs(aAt(i) - a0) < HALF - 1e-6 ? put(i, jc, -1) : idx[i][jc]));
  const flip = new THREE.Vector3().crossVectors(A, UP).dot(B) < 0;
  for (let i = 0; i < NA - 1; i++) for (let j = 0; j < NR - 1; j++) {
    const t = j === jc ? [low[i], low[i + 1]] : [idx[i][j], idx[i + 1][j]], b = [idx[i][j + 1], idx[i + 1][j + 1]];
    for (const f of [[t[0], b[0], b[1]], [t[0], b[1], t[1]]]) tris.push(...(flip ? [f[0], f[2], f[1]] : f));
  }
  // the walls of the cut, and the cut's line
  const seam = Array.from({ length: NA }, (_, i) => i).filter((i) => Math.abs(aAt(i) - a0) <= HALF + 1e-6);
  const cutLine = seam.map((i) => surf(aAt(i), yc, 1).addScaledVector(normalAt(aAt(i), yc, 1), 0.004)).reverse(); // (cut from the front backwards … the blade is pulled)

  // ---- the hollow: behind the sheet, in front of the bone; wall and pus share it
  const NT = 40, NQ = 12, inner: number[] = [], t0: number[] = [], t1: number[] = [], hTris: number[] = [];
  const node = (a: number, y: number) => {
    const b = boneAt(a, y), back = (Number.isFinite(b) && b > -0.5 ? b : baseAt(a, y) - 0.17) + 0.02;
    inner.push(...at(a, y, back).toArray());
    t0.push(Math.max(0, baseAt(a, y) - SKIN - back));
    t1.push(Math.max(0, baseAt(a, y) + TALL * bumpAt(a, y) - SKIN - back));
    return t0.length - 1;
  };
  const cen = node(a0, y0), ring = Array.from({ length: NQ }, (_, k) => Array.from({ length: NT }, (_, x) => {
    const r = ((k + 1) / NQ) * 0.94, w = (x / NT) * 2 * Math.PI, y = y0 + r * (Math.sin(w) > 0 ? RY : RY * 1.15) * Math.sin(w);
    const id = node(a0 + r * RA * Math.cos(w), y);
    if (k === NQ - 1) t0[id] = t1[id] = 0;
    return id;
  }));
  for (let x = 0; x < NT; x++) {
    const y = (x + 1) % NT;
    hTris.push(cen, ring[0][x], ring[0][y]);
    for (let k = 0; k < NQ - 1; k++) hTris.push(ring[k][x], ring[k + 1][x], ring[k + 1][y], ring[k][x], ring[k + 1][y], ring[k][y]);
  }
  const hollowAt = (a: number, y: number, sw: number, k: number) => {
    const b = boneAt(a, y), back = (Number.isFinite(b) && b > -0.5 ? b : baseAt(a, y) - 0.17) + 0.02;
    return at(a, y, mix(back, Math.max(back, baseAt(a, y) + TALL * sw * bumpAt(a, y) - SKIN), k));
  };
  const deep = t1[cen];
  checks.push({ layer: 'region', what: 'pus under the mucosa (depth of the hollow, 3–7 mm)', ok: deep >= 0.3 && deep <= 0.7, value: deep * 10, unit: 'mm' });
  checks.push({ layer: 'region', what: 'length of the cut (10–20 mm)', ok: 2 * HALF >= 1 && 2 * HALF <= 2, value: 20 * HALF, unit: 'mm' });

  // ---- the gum behind the swelling goes: nothing stands in the cut
  const gg = m.geometries.get('gingiva')!, gp = gg.getAttribute('position'), gi = gg.getIndex()!, gone = new Set<number>();
  const p = new THREE.Vector3();
  for (let t = 0; t < gi.count / 3; t++) {
    let all = true;
    for (let k = 0; k < 3 && all; k++) {
      p.fromBufferAttribute(gp, gi.getX(3 * t + k));
      const a = aOf(p), b = p.clone().sub(c0).dot(B);
      all = Math.hypot((a - a0) / (RA * 0.95), (p.y - y0) / (RY * 0.95)) < 1 && b > baseAt(a, p.y) - 0.6 && b < baseAt(a, p.y) + 0.05;
    }
    if (all) gone.add(t);
  }
  const gumCut = lowerGum(m, gone);

  // ---- the nerve at the front: how far is the cut from it?
  const mental = `mental_nerve_${side}`, foramen = m.bvh(mental), tmp = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 };
  const nearMental = Math.min(...cutLine.map((x) => foramen.closestPointToPoint(x, tmp)!.distance));
  checks.push({ layer: 'anatomy', what: 'cut ↔ mental nerve ≥ 5 mm', ok: nearMental >= 0.5, value: nearMental * 10, unit: 'mm' });

  // ---- the clamp: closed into the hollow, open out of it; its tips must meet neither bone nor tooth
  const dir = B.clone().multiplyScalar(0.8).addScaledVector(UP, 0.42).addScaledVector(A, 0.42).normalize();
  const rest = hollowAt(a0, yc, 1, 0.3), mouth = surf(a0, yc, 1);
  const clamp = { rest: r3(rest), dir: r3(dir), degrees: 7, turns: [r3(A), r3(UP)] as [Vec3, Vec3], depth: +(mouth.distanceTo(rest) + 0.5).toFixed(3) };
  let touch = 9;
  for (const along of [A, UP]) for (const s of [-1, 1]) for (const g of [0, 7]) for (let h = 0; h <= 1.2; h += 0.1) {
    const ax = along.clone().addScaledVector(dir, -along.dot(dir)).normalize(), w = (2.1 - h) * Math.sin((g * Math.PI) / 180);
    const x = rest.clone().addScaledVector(dir, h).addScaledVector(ax, s * w);
    const b = boneAt(aOf(x), x.y);
    if (Number.isFinite(b)) touch = Math.min(touch, x.clone().sub(c0).dot(B) - b);
  }
  checks.push({ layer: 'mechanics', what: 'the clamp opens in the hollow without entering the bone', ok: touch >= 0, value: touch * 10, unit: 'mm to the bone' });
  const reach = mouth.distanceTo(rest);
  checks.push({ layer: 'mechanics', what: 'the closed clamp goes into the hollow (≥ 3 mm)', ok: reach >= 0.3, value: reach * 10, unit: 'mm' });

  // ---- the drain: a strip from the bottom of the hollow through the cut, hanging out over the lower lip; one stitch through its end
  const SW = abscessPhase({ incision: 1, spread: 1, rinse: 1, drain: 1 }).swell, aD = a0 - 0.02;
  const over = (a: number, y: number, h: number) => surf(a, y, SW).addScaledVector(normalAt(a, y, SW), h), WIDE = 0.42, COLS = 29;
  const lineAt = (a: number) =>
    new THREE.CatmullRomCurve3([hollowAt(a, yc - 0.3, SW, 0.35), hollowAt(a, yc - 0.14, SW, 0.4), hollowAt(a, yc - 0.01, SW, 0.55), over(a, yc - 0.005, 0.05), over(a, yc - 0.07, 0.085), over(a, yc - 0.2, 0.05), over(a, yc - 0.4, 0.045), over(a, yc - 0.6, 0.07), over(a, yc - 0.85, 0.12)], false, 'centripetal').getSpacedPoints(36);
  const lines = Array.from({ length: COLS }, (_, k) => lineAt(aD + (k / (COLS - 1) - 0.5) * WIDE)), drain = lines[(COLS - 1) / 2];
  const strip = drain.flatMap((_, r) => lines.flatMap((l) => l[r].toArray()));
  const sy = yc - 0.2, w2 = WIDE / 2;
  // into the gum on one side, over the strip, into the gum on the other side; the knot beside the strip
  const stitch = [over(aD - w2 - 0.16, sy, -0.05), over(aD - w2 - 0.13, sy, 0.03), over(aD - w2, sy, 0.1), over(aD, sy, 0.085), over(aD + w2, sy, 0.1), over(aD + w2 + 0.13, sy, 0.035), over(aD + w2 + 0.16, sy, -0.05)].map(r3);
  // ---- where the pus runs: from the cut down into the fold; the syringe and the suction beside it
  const flow = [1, 0].map((sw) => Array.from({ length: 12 }, (_, k) => surf(a0 + 0.06 - 0.01 * k, yc - 0.02 - 0.05 * k, sw).addScaledVector(normalAt(a0, yc - 0.05 * k, sw), 0.02)).map(r3)) as [Vec3[], Vec3[]];

  // ---- the tooth that causes it: its pulp (the innermost of the model's nested surfaces)
  const ix = tg.getIndex()!, par = pts.map((_, i) => i);
  const find = (x: number): number => (par[x] === x ? x : (par[x] = find(par[x])));
  for (let t = 0; t < ix.count; t += 3) (par[find(ix.getX(t))] = find(ix.getX(t + 1))), (par[find(ix.getX(t + 1))] = find(ix.getX(t + 2)));
  const shells = new Map<number, number[]>();
  for (let t = 0; t < ix.count; t += 3) {
    const r = find(ix.getX(t));
    if (!shells.has(r)) shells.set(r, []);
    shells.get(r)!.push(ix.getX(t), ix.getX(t + 1), ix.getX(t + 2));
  }
  const vol = (s: number[]) => Math.abs(s.reduce((v, _, i) => (i % 3 ? v : v + pts[s[i]].dot(new THREE.Vector3().crossVectors(pts[s[i + 1]], pts[s[i + 2]])) / 6), 0));
  const sorted = [...shells.values()].sort((a, b) => vol(b) - vol(a));
  const pulp = sorted.slice(2).filter((s) => s.length > 150).flat();
  checks.push({ layer: 'anatomy', what: `pulp of ${spec.tooth} found in the model`, ok: pulp.length > 600, value: pulp.length / 3, unit: 'triangles' });

  // ---- the needles: the block, then the buccal nerve where it crosses the front edge of the ramus: far from the pus
  const needle = planNeedle(m, side, [obstacle('mandible', mand), ...teeth.map((id) => obstacle(id, m.bvh(id)))], tg.boundingBox!.getCenter(new THREE.Vector3()));
  checks.push(...needle.checks);
  const last = m.geometries.get(byFdi.get(q * 10 + 8)!)!;
  last.computeBoundingBox();
  const c8 = last.boundingBox!.getCenter(new THREE.Vector3()), buccalNerve = m.bvh(`buccal_nerve_${side}`);
  const inBone = insideOf(mand), toothNear = (x: THREE.Vector3) => teeth.some((id) => m.bvh(id).closestPointToPoint(x, tmp)!.distance < 0.03);
  const meets = (tip: THREE.Vector3, dir: THREE.Vector3) => Array.from({ length: 24 }, (_, k) => tip.clone().addScaledVector(dir, k * 0.1)).filter((x) => inBone(x) || toothNear(x)).length;
  // tip 1.5 mm beside the nerve where it crosses behind the last molar; the way in from the open mouth, as level as the bone allows
  const aim = c8.clone().setY(last.boundingBox!.max.y + 0.45).addScaledVector(A, -0.55), near = buccalNerve.closestPointToPoint(aim, { point: new THREE.Vector3(), distance: 0, faceIndex: 0 })!.point.clone();
  let way: { tip: THREE.Vector3; dir: THREE.Vector3; bad: number; cost: number } | null = null;
  for (const up of [0.2, 0.35, 0.5, 0.7, 0.9]) for (const out of [0, 0.2, 0.4, 0.6]) for (const s of [A, UP, B, A.clone().add(UP).normalize(), A.clone().add(B).normalize()]) {
    const dir = A.clone().addScaledVector(B, out).addScaledVector(UP, up).normalize(), tip = near.clone().addScaledVector(s, 0.15), bad = meets(tip, dir), cost = bad * 10 + up + 0.5 * out;
    if (!way || cost < way.cost) way = { tip, dir, bad, cost };
  }
  const tip = way!.tip, clear = way!.bad, buccalAt = { entry: tip.clone().addScaledVector(way!.dir, 0.3), tip, barrel: tip.clone().addScaledVector(way!.dir, 2) };
  checks.push({ layer: 'mechanics', what: 'needle at the buccal nerve meets no bone and no tooth', ok: clear === 0, value: clear, unit: 'points' });
  const away = tip.distanceTo(surf(a0, y0, 1));
  checks.push({ layer: 'anatomy', what: 'buccal needle ↔ swelling ≥ 15 mm (never through infected tissue)', ok: away >= 1.5, value: away * 10, unit: 'mm' });

  // ---- visibility
  const sheetAt = (sw: number, open: number) => {
    const pos = new Float32Array(flat.length);
    for (let i = 0; i < pos.length; i++) pos[i] = mix(flat[i], full[i], sw) + (i % 3 === 1 ? open * lip[(i - 1) / 3] : 0);
    return pos;
  };
  const firm = tris.filter((_, k) => [0, 1, 2].every((x) => alpha[tris[k - (k % 3) + x]] > 0.9));
  const moundTris = tris.filter((_, k) => [0, 1, 2].every((x) => full[3 * tris[k - (k % 3) + x] + 1] < 99 && V(full, 3 * tris[k - (k % 3) + x]).distanceTo(V(flat, 3 * tris[k - (k % 3) + x])) > 0.06));
  const meshOf = (id: string) => geoArrays(m.geometries.get(id)!), gumMesh = meshOf('gingiva');
  const hollowMesh = (sw: number, k: number) => ({ pos: new Float32Array(inner.map((x, i) => x + [B.x, B.y, B.z][i % 3] * k * mix(t0[Math.floor(i / 3)], t1[Math.floor(i / 3)], sw))), tris: hTris });
  let stepNow = 0;
  const partsAt = (vs: VisualState): Part[] => {
    // (looking inside, the tooth itself is glass: its pulp is shown)
    const out: Part[] = teeth.filter((id) => vs.solid >= 0.5 || id !== toothId).map((id) => ({ name: id, ...meshOf(id) }));
    if (vs.solid < 0.5) return out;
    const s = abscessPhase(vs);
    out.push({ name: 'mandible', ...meshOf('mandible') }, { name: 'gingiva', pos: gumMesh.pos, tris: gumCut.keep }, { name: 'sheet', pos: sheetAt(s.swell, s.open), tris: firm });
    return out;
  };
  const crownOf = (id: string) => {
    const g = geoArrays(m.geometries.get(id)!), t: number[] = [];
    const b = m.geometries.get(id)!.boundingBox ?? (m.geometries.get(id)!.computeBoundingBox(), m.geometries.get(id)!.boundingBox!);
    for (let i = 0; i < g.tris.length; i += 3) if ([0, 1, 2].every((k) => g.pos[3 * g.tris[i + k] + 1] > b.max.y - 0.75)) t.push(g.tris[i], g.tris[i + 1], g.tris[i + 2]);
    return { pos: g.pos, tris: t };
  };
  const cutPts = seam.map((i) => surf(aAt(i), yc, 1).addScaledVector(normalAt(aAt(i), yc, 1), 0.01));
  const targetsFor = (prev: VisualState, next: VisualState): Target[] => {
    const o: Target[] = [], add = (key: string, what: string, at2: VisualState, geo: Pick<Target, 'shape' | 'samples' | 'probe'>, own: string[], hide: string[]) => o.push({ key, what, kind: 'action', at: at2, own, hide, ...geo });
    const sheetTags = ['abscess', 'incision', 'sheet'];
    for (const [k] of VISUAL_ORDER) {
      if ((prev[k] ?? 0) === (next[k] ?? 0) || k === 'solid') continue;
      const half = midState(prev, next, k);
      if (k === 'needle' && needle.path) {
        const n = needle.path, ps = Array.from({ length: 10 }, (_, j) => n.barrel.clone().lerp(n.entry, j / 9));
        for (let j = 1; j <= 8; j++) ps.push(n.entry.clone().lerp(n.tip, j / 8));
        add('needle', 'syringe and needle: nerve block', { ...half, needle: 0.2 }, curveTarget(ps), [], ['needle']);
        add('needle2', 'syringe and needle: buccal nerve', { ...half, needle: 0.8 }, curveTarget(Array.from({ length: 12 }, (_, j) => buccalAt.entry.clone().lerp(buccalAt.barrel, 1.6 * (1 - j / 11)))), [], ['needle']);
      }
      if (k === 'numb') {
        const f = [4, 5, 6, 7].map((n) => q * 10 + n);
        add('numb', `the teeth going numb (${f.join(', ')})`, half, surfaceTarget(mergeArrays(f.map((n) => crownOf(byFdi.get(n)!)))), f.map((n) => byFdi.get(n)!), f.map((n) => `tooth:${n}`));
      }
      if (k === 'xray' && !next.solid && !(next.cause ?? 0)) add('pus', 'the pus beside the root', next, surfaceTarget(hollowMesh(abscessPhase(next).swell, 1)), ['sheet', toothId], ['abscess', 'sheet', `tooth:${spec.tooth}`]);
      if (k === 'incision') {
        add('swelling', 'the swelling', { ...prev, solid: 1 }, surfaceTarget({ pos: full, tris: moundTris }), ['sheet'], sheetTags);
        add('incision', 'the cut over the swelling', next, curveTarget(cutPts), ['sheet'], sheetTags);
      }
      if (k === 'spread') add('opened', 'the opened cut', { ...half, spread: 0.42 }, curveTarget(seam.map((i) => surf(aAt(i), yc, abscessPhase({ ...half, spread: 0.42 }).swell).addScaledVector(normalAt(aAt(i), yc, 1), 0.02))), ['sheet'], [...sheetTags, 'clamp']);
      if (k === 'rinse') add('hollow', 'the cut being rinsed', half, curveTarget(seam.map((i) => surf(aAt(i), yc, abscessPhase(half).swell).addScaledVector(normalAt(aAt(i), yc, 0), 0.02))), ['sheet'], [...sheetTags, 'syringe', 'suction']);
      if (k === 'cause') add('pulp', 'the pulp of the tooth that causes it', next, surfaceTarget({ pos: geoArrays(tg).pos, tris: pulp.map((_, i) => pulp[i - (i % 3) + 2 - (i % 3)]) }), [], ['abscess', 'sheet', `tooth:${spec.tooth}`]);
      if (k === 'drain') add('drain', 'the drain coming out of the cut', next, curveTarget(drain.slice(13)), ['sheet'], [...sheetTags, 'sutures']);
    }
    if (!o.length) add('tooth', `the tooth that causes it (${spec.tooth})`, next, surfaceTarget(crownOf(toothId)), [toothId], [`tooth:${spec.tooth}`]);
    o.push({ key: 'orient', what: `orientation: ${spec.neighbours.join(' and ')}`, kind: 'orientation', at: next, own: nbIds, hide: spec.neighbours.map((n) => `tooth:${n}`), ...surfaceTarget(mergeArrays(nbIds.map(crownOf))) });
    return o;
  };
  const vis = planViews(m, d, {
    targetsFor: (i, prev, next) => ((stepNow = i), targetsFor(prev, next)),
    partsAt: (vs, i) => ((stepNow = i), partsAt(vs)),
    solidIds: ['mandible', ...teeth],
    dirOk: (v) => (stepNow === 1 ? v.z > 0.5 && v.y > 0.15 : v.dot(B) > 0.5 && v.y > -0.1 && v.y < 0.75),
    minRadius: (i) => (i === 1 ? 1.5 : i === 5 ? 0.6 : 1.1),
    store,
  });

  const kit: Omit<SurgeryKit, 'version' | 'id' | 'bin' | 'checks' | 'stats'> = {
    replaces: [],
    solid: ['mandible', 'gingiva', ...teeth],
    tooth: { id: toothId },
    gingiva: { source: 'gingiva', sourceTris: gumCut.sourceTris, drop: store('u32', gumCut.drop) },
    incision: cutLine.map(r3),
    crown: null,
    roots: null,
    whole: null,
    abscess: {
      sheet: { flat: store('f32', flat), full: store('f32', full), nFlat: store('f32', n0), nFull: store('f32', n1), lip: store('f32', lip), alpha: store('f32', alpha), tris: store('u32', tris) },
      seam: store('u32', [...seam.map((i) => idx[i][jc]), ...seam.map((i) => low[i])]),
      skin: SKIN,
      out: r3(B),
      hollow: { inner: store('f32', inner), flat: store('f32', t0), full: store('f32', t1), tris: store('u32', hTris) },
      source: { apex: r3(apex), hole: r3(at(a0, y0, boneAt(a0, y0))), pulp: store('u32', pulp) },
      clamp,
      drain: { strip: store('f32', strip), cols: COLS, side: r3(A), stitch },
      flow,
      mouth: [r3(mouth), r3(surf(a0, yc, 0))],
    },
    needle: null,
    needles: needle.path ? [{ ...needle.path, label: 'Nerve block' }, { ...buccalAt, label: 'Buccal nerve' }].map((n) => ({ label: n.label, entry: r3(n.entry), tip: r3(n.tip), barrel: r3(n.barrel) })) : undefined,
    numb: numbedBy(m, side, q),
    sutures: [], // (the thread that holds the drain: abscess.drain.stitch)
    views: vis.views,
  };
  return { kit, checks: [...checks, ...vis.checks] as KitCheck[], stats: { mentalMm: +(nearMental * 10).toFixed(1), hollowMm: +(deep * 10).toFixed(1) } };
}

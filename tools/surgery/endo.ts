// Root canal treatment measured and checked on the atlas model. The tooth mesh of 36 is three nested shells (outer
// surface, enamel–dentin junction, pulp): the pulp shell is the pulp chamber with one canal down each root.
//
// Found on the model:
//   - the canals: the pulp cut into slices along the long axis; below the chamber each slice falls apart into one
//     cross-section per canal — their centres, linked slice to slice, are the canal centre lines
//   - the orifices (where the canals leave the chamber floor), the chamber roof, the root tips
// Planned and checked:
//   - working length: each file stops 0.5–1 mm short of its root tip, inside the canal
//   - the access cavity (an elliptical, tapered opening) reaches the chamber, exposes every orifice in a straight
//     line from above, and keeps ≥ 1 mm of tooth wall on the sides (no perforation)
//   - the rubber dam: a sheet with a hole for 36, raised over the neighbours (they stay under it), cutting no tooth
//   - the nerve block (as in the other procedures)
import * as THREE from 'three';
import { toothFrame, type Vec3 } from '../../src/anatomy/frame.ts';
import { VISUAL_ORDER, midState, type BinRef, type KitCheck, type SurgeryKit, type VisualState } from '../../src/surgery/kit.ts';
import type { SurgeryDef } from '../../src/surgery/types.ts';
import type { Model } from '../scene/model.ts';
import { lowerGum, mergeArrays, numbedBy } from './common.ts';
import type { Check } from './field.ts';
import { geometryOf, insideOf, obstacle, planNeedle } from './mechanics.ts';
import { MeshBVH } from 'three-mesh-bvh';
import { curveTarget, geoArrays, planViews, resolvedGuide, surfaceTarget, type Part, type Target } from './views.ts';

const r3 = (v: THREE.Vector3): Vec3 => [+v.x.toFixed(4), +v.y.toFixed(4), +v.z.toFixed(4)];
const V = (a: readonly number[] | ArrayLike<number>, i = 0) => new THREE.Vector3(a[i], a[i + 1], a[i + 2]);
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const SLICE = 0.02; // cm between slices of the pulp
const LINK = 0.07; // cross-section points closer than this belong to one canal (cm)
const SHORT = 0.07; // working length: this far short of the root tip (cm), within 0.05–0.1
const WALL_MIN = 0.1; // access walls ≥ 1 mm

/** The access cavity as a solid: elliptical cross-sections from `bottom` (h0) to `top` (h1), radii interpolated. */
export function accessShape(o: { centre: THREE.Vector3; ax: THREE.Vector3; mesial: THREE.Vector3; buccal: THREE.Vector3; h0: number; h1: number; r0: [number, number]; r1: [number, number] }, seg = 48, rings = 8) {
  const pos: number[] = [];
  const tris: number[] = [];
  for (let j = 0; j <= rings; j++) {
    const t = j / rings;
    const h = o.h0 + (o.h1 - o.h0) * t;
    const rm = o.r0[0] + (o.r1[0] - o.r0[0]) * t, rb = o.r0[1] + (o.r1[1] - o.r0[1]) * t;
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      const p = o.centre.clone().addScaledVector(o.ax, h).addScaledVector(o.mesial, Math.cos(a) * rm).addScaledVector(o.buccal, Math.sin(a) * rb);
      pos.push(p.x, p.y, p.z);
    }
  }
  for (let j = 0; j < rings; j++)
    for (let i = 0; i < seg; i++) {
      const a = j * seg + i, b = j * seg + ((i + 1) % seg), c = (j + 1) * seg + i, d = (j + 1) * seg + ((i + 1) % seg);
      tris.push(a, c, b, b, c, d);
    }
  // floor (bottom cap)
  const f = pos.length / 3;
  const bc = o.centre.clone().addScaledVector(o.ax, o.h0);
  pos.push(bc.x, bc.y, bc.z);
  for (let i = 0; i < seg; i++) tris.push(f, i, (i + 1) % seg);
  return { pos, tris, seg, rings };
}

export function buildEndo(m: Model, d: SurgeryDef, store: (type: 'f32' | 'u32', data: ArrayLike<number>) => BinRef) {
  const spec = d.endo!;
  const checks: Check[] = [];
  const byFdi = new Map(m.structures.filter((s) => s.fdi).map((s) => [s.fdi!, s.id]));
  const toothId = byFdi.get(spec.tooth)!;
  const side = m.byId.get(toothId)!.side!;
  const q = Math.floor(spec.tooth / 10);
  const lowerTeeth = m.structures.filter((s) => s.fdi && Math.floor(s.fdi / 10) >= 3 && s.id !== toothId).map((s) => s.id);
  const nbIds = spec.neighbours.map((n) => byFdi.get(n)!).filter(Boolean);

  const tg = m.geometries.get(toothId)!;
  tg.computeBoundingBox();
  const pivot = tg.boundingBox!.getCenter(new THREE.Vector3());
  const ax = m.longAxis(toothId);
  const fr = toothFrame(spec.tooth, m.toothCentres())!;
  const buccal = V(fr.buccal).projectOnPlane(ax).normalize();
  const mesial = new THREE.Vector3().crossVectors(ax, buccal).normalize();
  if (mesial.dot(V(fr.mesial)) < 0) mesial.negate();
  const tp = tg.getAttribute('position'), ti = tg.getIndex()!;
  const pts = Array.from({ length: tp.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(tp, i));
  const hOf = (p: THREE.Vector3) => p.clone().sub(pivot).dot(ax);
  const at = (h: number, mm = 0, bb = 0) => pivot.clone().addScaledVector(ax, h).addScaledVector(mesial, mm).addScaledVector(buccal, bb);

  // ---- shells
  const par = pts.map((_, i) => i);
  const find = (x: number): number => (par[x] === x ? x : (par[x] = find(par[x])));
  for (let t = 0; t < ti.count / 3; t++) {
    par[find(ti.getX(3 * t))] = find(ti.getX(3 * t + 1));
    par[find(ti.getX(3 * t + 1))] = find(ti.getX(3 * t + 2));
  }
  const shellVol = new Map<number, number>();
  for (let t = 0; t < ti.count / 3; t++) {
    const r = find(ti.getX(3 * t));
    shellVol.set(r, (shellVol.get(r) ?? 0) + pts[ti.getX(3 * t)].dot(new THREE.Vector3().crossVectors(pts[ti.getX(3 * t + 1)], pts[ti.getX(3 * t + 2)])) / 6);
  }
  const shells = [...shellVol].sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
  if (shells.length < 3) throw new Error(`${spec.tooth}: the tooth has no pulp shell`);
  const shellTris = (root: number) => {
    const out: number[] = [];
    for (let t = 0; t < ti.count / 3; t++) if (find(ti.getX(3 * t)) === root) out.push(ti.getX(3 * t), ti.getX(3 * t + 1), ti.getX(3 * t + 2));
    return out;
  };
  const outerTris = shellTris(shells[0][0]);
  const pulpTris = shellTris(shells[2][0]);
  const outerBvh = new MeshBVH(geometryOf(tp.array as ArrayLike<number>, outerTris));
  const pulpBvh = new MeshBVH(geometryOf(tp.array as ArrayLike<number>, pulpTris));
  const inTooth = insideOf(outerBvh);
  const inPulp = insideOf(pulpBvh);
  const outerH = outerTris.map((i) => hOf(pts[i]));
  const top = Math.max(...outerH);
  const pulpH = pulpTris.map((i) => hOf(pts[i]));
  const pulpTop = Math.max(...pulpH), pulpBot = Math.min(...pulpH);

  // ---- slices of the pulp: cross-section points (edges crossing the plane), grouped into canals
  const slice = (h: number) => {
    const out: THREE.Vector3[] = [];
    for (let t = 0; t < pulpTris.length; t += 3) {
      const tri = [0, 1, 2].map((k) => pts[pulpTris[t + k]]);
      for (let k = 0; k < 3; k++) {
        const a = tri[k], b = tri[(k + 1) % 3];
        const ha = hOf(a) - h, hb = hOf(b) - h;
        if ((ha < 0) !== (hb < 0)) out.push(a.clone().lerp(b, ha / (ha - hb)));
      }
    }
    // single linkage
    const lab = out.map((_, i) => i);
    const f = (x: number): number => (lab[x] === x ? x : (lab[x] = f(lab[x])));
    for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) if (out[i].distanceTo(out[j]) < LINK) lab[f(i)] = f(j);
    const groups = new Map<number, THREE.Vector3[]>();
    out.forEach((p, i) => groups.set(f(i), [...(groups.get(f(i)) ?? []), p]));
    return [...groups.values()].filter((g) => g.length >= 3).map((g) => ({ c: g.reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(g.length), n: g.length, w: Math.max(...g.map((p) => p.distanceTo(g.reduce((s, q2) => s.add(q2), new THREE.Vector3()).divideScalar(g.length)))) }));
  };
  // from the bottom up: each canal is followed while its cross-section stays separate
  type Canal = { pts: THREE.Vector3[]; open: boolean };
  const canals: Canal[] = [];
  let orificeH = pulpTop;
  for (let h = pulpBot + SLICE / 2; h < pulpTop; h += SLICE) {
    const secs = slice(h);
    if (!secs.length) continue;
    const live = canals.filter((c) => c.open);
    if (live.length >= 2 && secs.length < live.length) {
      // the canals have merged: this is the chamber floor
      orificeH = h;
      break;
    }
    const used = new Set<number>();
    for (const c of live) {
      let best = -1, bd = Infinity;
      secs.forEach((s, i) => {
        const dd = s.c.distanceTo(c.pts[c.pts.length - 1]);
        if (!used.has(i) && dd < bd) [best, bd] = [i, dd];
      });
      if (best >= 0 && bd < 0.2) {
        used.add(best);
        c.pts.push(secs[best].c);
      } else c.open = false;
    }
    secs.forEach((s, i) => {
      if (!used.has(i) && s.n >= 3) canals.push({ pts: [s.c], open: true });
    });
  }
  const main = canals.filter((c) => c.pts.length * SLICE > 0.3).sort((a, b) => b.pts.length - a.pts.length).slice(0, 3);
  // name them by where they lie (mesial / distal)
  const named = main
    .map((c) => {
      const mid = c.pts[Math.floor(c.pts.length / 2)].clone().sub(pivot);
      return { c, md: mid.dot(mesial), bl: mid.dot(buccal) };
    })
    .sort((a, b) => b.md - a.md)
    .map((x, i, all) => ({ ...x, name: all.length === 2 ? (i === 0 ? 'mesial' : 'distal') : ['mesial', 'middle', 'distal'][i] }));
  checks.push({ layer: 'region', what: `canals found in the pulp of ${spec.tooth}: ${named.map((x) => x.name).join(', ')} (chamber floor ${((top - orificeH) * 10).toFixed(1)} mm below the cusp tips)`, ok: named.length >= 2, value: named.length });

  // ---- each canal: centre line smoothed, from the orifice down to the working length
  const outerPts = [...new Set(outerTris)].map((i) => pts[i]);
  const canalOut = named.map(({ c, name }) => {
    // smooth (moving average over 5 slices), ordered top → bottom
    let line = c.pts.map((p, i, a) => {
      const w = a.slice(Math.max(0, i - 2), i + 3);
      return w.reduce((s, x) => s.add(x), new THREE.Vector3()).divideScalar(w.length);
    });
    line = line.reverse();
    // root tip: the lowest point of the tooth's surface near this canal's end
    const end = line[line.length - 1];
    const near = outerPts.filter((p) => p.clone().sub(end).projectOnPlane(ax).length() < 0.15 && hOf(p) < hOf(end) + 0.05);
    const tip = near.reduce((lo, p) => (hOf(p) < hOf(lo) ? p : lo), near[0] ?? end);
    // continue the canal line down to the tip (the pulp shell stops a little short of it)
    const dir = end.clone().sub(line[Math.max(0, line.length - 6)]).normalize();
    const toTip = tip.distanceTo(end);
    // working length: SHORT before the tip, measured along the line
    const wlEnd = toTip > SHORT ? end.clone().addScaledVector(dir, Math.min(toTip - SHORT, 0.03)) : end.clone();
    const path = [...line, wlEnd];
    // cut the line where the file stops (SHORT from the tip)
    while (path.length > 2 && path[path.length - 1].distanceTo(tip) < SHORT) path.pop();
    const len = path.reduce((s, p, i) => (i ? s + p.distanceTo(path[i - 1]) : 0), 0);
    const short = path[path.length - 1].distanceTo(tip);
    const inside = path.filter((p) => inPulp(p)).length / path.length;
    return { name, path, tip, short, len, inside };
  });
  for (const c of canalOut) {
    checks.push({ layer: 'anatomy', what: `${c.name} canal: centre line inside the pulp`, ok: c.inside >= 0.9, value: c.inside * 100, unit: '% inside' });
    checks.push({ layer: 'mechanics', what: `${c.name} canal: the file stops 0.5–1 mm short of the root tip (working length)`, ok: c.short >= 0.045 && c.short <= 0.105, value: c.short * 10, unit: 'mm short' });
  }

  // ---- the access cavity: over the chamber, wide enough to show every orifice from straight above
  const orifices = canalOut.map((c) => c.path[0]);
  const chamberC = orifices.reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(orifices.length);
  const cc = chamberC.clone().sub(pivot).projectOnPlane(ax); // the access centre (in the plane)
  const centre = pivot.clone().add(cc);
  const rel = (p: THREE.Vector3) => p.clone().sub(centre).projectOnPlane(ax);
  const r0: [number, number] = [Math.max(...orifices.map((p) => Math.abs(rel(p).dot(mesial)))) + 0.06, Math.max(0.12, Math.max(...orifices.map((p) => Math.abs(rel(p).dot(buccal)))) + 0.06)];
  const r1: [number, number] = [r0[0] * 1.12, r0[1] * 1.12];
  // the biting surface straight above the centre
  const hit = outerBvh.raycastFirst(new THREE.Ray(at(top + 0.5).add(cc), ax.clone().negate()), THREE.DoubleSide);
  const surfaceH = hit ? hOf(hit.point) : top - 0.15;
  const h0 = orificeH + 0.02; // the access opens the whole chamber down to its floor
  const h1 = surfaceH + 0.02;
  const acc = accessShape({ centre: pivot.clone().add(cc), ax, mesial, buccal, h0, h1, r0, r1 });
  // walls: every point of the access's side stays ≥ 1 mm inside the tooth's side surface
  const sideTris: number[] = [];
  for (let t = 0; t < outerTris.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => pts[outerTris[t + k]]);
    const n = new THREE.Triangle(a, b, c).getNormal(new THREE.Vector3());
    if (Math.abs(n.dot(ax)) < 0.5) sideTris.push(outerTris[t], outerTris[t + 1], outerTris[t + 2]);
  }
  const sideBvh = new MeshBVH(geometryOf(tp.array as ArrayLike<number>, sideTris));
  const tmp = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 };
  let wall = Infinity;
  let outside = 0;
  for (let i = 0; i < acc.seg * (acc.rings + 1); i++) {
    const p = V(acc.pos, 3 * i);
    if (hOf(p) > surfaceH - 0.05) continue; // the rim at the surface
    sideBvh.closestPointToPoint(p, tmp);
    wall = Math.min(wall, tmp.distance);
    if (!inTooth(p)) outside++;
  }
  checks.push({ layer: 'anatomy', what: 'access cavity walls ≥ 1 mm thick (no perforation of the crown or the root trunk)', ok: wall >= WALL_MIN && outside === 0, value: wall * 10, unit: 'mm thinnest wall' });
  checks.push({ layer: 'anatomy', what: 'access reaches the chamber floor (the whole roof of the pulp chamber is removed)', ok: h0 <= pulpTop && h0 >= orificeH - 0.01, value: (pulpTop - h0) * 10, unit: 'mm into the pulp' });
  // straight-line access: a file entering at the access's top goes straight down to each orifice inside the access
  const straight = orifices.every((o) => {
    const r = rel(o);
    return Math.hypot(r.dot(mesial) / r0[0], r.dot(buccal) / r0[1]) < 1;
  });
  checks.push({ layer: 'mechanics', what: 'every canal orifice lies within the access floor (straight-line entry from above)', ok: straight });
  // the files: straight from above the access down to each orifice, then along the canal
  const files = canalOut.map((c) => {
    const o = c.path[0];
    const above = o.clone().addScaledVector(ax, h1 - hOf(o) + 0.6);
    return { name: c.name, path: [above, ...c.path].map(r3), lengthMm: +(c.len * 10 + (h1 - hOf(o)) * 10).toFixed(1) };
  });

  // ---- the rubber dam: a sheet with a hole at the neck of 36, draped over the other teeth (they stay under it)
  const neckH = top - 0.7;
  const SEG = 96, RINGS = 34, R_OUT = 2.8;
  const base = pivot.clone().add(cc);
  const dirOf = (a: number) => mesial.clone().multiplyScalar(Math.cos(a)).addScaledVector(buccal, Math.sin(a));
  const hole: number[] = [];
  for (let i = 0; i < SEG; i++) {
    let r = 0.05;
    while (r < 1 && inTooth(base.clone().addScaledVector(ax, neckH).addScaledVector(dirOf((i / SEG) * Math.PI * 2), r))) r += 0.004;
    hole.push(r + 0.012);
  }
  const otherBvh = lowerTeeth.map((id) => m.bvh(id));
  const down = ax.clone().negate();
  /** highest tooth surface straight below a point of the plane: 36's crown (own) or another tooth's */
  const crownAt = (p: THREE.Vector3) => {
    const from = p.clone().addScaledVector(ax, top + 1 - hOf(p));
    const own = outerBvh.raycastFirst(new THREE.Ray(from, down), THREE.DoubleSide);
    let other = -Infinity;
    for (const bv of otherBvh) {
      const h = bv.raycastFirst(new THREE.Ray(from, down), THREE.DoubleSide);
      if (h) other = Math.max(other, hOf(h.point));
    }
    return { own: own ? hOf(own.point) : -Infinity, other };
  };
  const ringR = (i: number, j: number) => hole[i] + (R_OUT - hole[i]) * (j / RINGS) ** 2;
  const H: number[][] = [];
  const minH: number[][] = [];
  const maxH: number[][] = [];
  for (let j = 0; j <= RINGS; j++) {
    H.push([]);
    minH.push([]);
    maxH.push([]);
    for (let i = 0; i < SEG; i++) {
      const r = ringR(i, j);
      const p = base.clone().addScaledVector(dirOf((i / SEG) * Math.PI * 2), r);
      const c = crownAt(p);
      // the highest point of the other teeth anywhere in the cells round this vertex (a cusp between two vertices
      // would come through the sheet)
      for (let u = -2; u <= 2; u++)
        for (let w = -2; w <= 2; w++) {
          if (!u && !w) continue;
          const rr = hole[i] + (R_OUT - hole[i]) * (Math.max(0, Math.min(RINGS, j + u / 2)) / RINGS) ** 2;
          const q = base.clone().addScaledVector(dirOf(((i + w / 2) / SEG) * Math.PI * 2), rr);
          const cq = crownAt(q);
          if (cq.own < neckH) c.other = Math.max(c.other, cq.other);
        }
      // under 36's own crown bulge the sheet stays at its neck; over the other teeth it lies on them
      const floor = neckH - 0.25 * smooth(1.8, R_OUT, r);
      const lift = c.other > -Infinity && c.own < neckH ? c.other + 0.045 : -Infinity;
      minH[j].push(lift);
      maxH[j].push(c.own >= neckH - 0.02 ? neckH + 0.01 : Infinity);
      H[j].push(Math.min(maxH[j][i], Math.max(floor, lift)));
    }
  }
  // a stretched sheet: smoothed (never below the teeth it lies on), the hole's edge held at the neck
  for (let it = 0; it < 40; it++)
    for (let j = 1; j <= RINGS; j++)
      for (let i = 0; i < SEG; i++) {
        const nb = [H[j - 1][i], H[Math.min(RINGS, j + 1)][i], H[j][(i + 1) % SEG], H[j][(i + SEG - 1) % SEG]];
        H[j][i] = Math.min(maxH[j][i], Math.max(minH[j][i], (H[j][i] + nb.reduce((x, y) => x + y, 0)) / 5));
      }
  const damPos: number[] = [], damTris: number[] = [];
  for (let j = 0; j <= RINGS; j++)
    for (let i = 0; i < SEG; i++) {
      const p = base.clone().addScaledVector(dirOf((i / SEG) * Math.PI * 2), ringR(i, j)).addScaledVector(ax, H[j][i]);
      damPos.push(p.x, p.y, p.z);
    }
  for (let j = 0; j < RINGS; j++)
    for (let i = 0; i < SEG; i++) {
      const a = j * SEG + i, b = j * SEG + ((i + 1) % SEG), c = (j + 1) * SEG + i, dd = (j + 1) * SEG + ((i + 1) % SEG);
      damTris.push(a, b, c, b, dd, c);
    }
  const rise = Math.max(...H.flat()) - neckH;
  // checks: the sheet cuts no part of 36 and the neighbours stay under it
  let damIn36 = 0;
  for (let k = SEG; k < damPos.length / 3; k++) if (inTooth(V(damPos, 3 * k))) damIn36++;
  const damTotal = damPos.length / 3 - SEG;
  const damGeo = geometryOf(damPos, damTris);
  const damBvh = new MeshBVH(damGeo);
  let nbAbove = 0, nbTotal = 0;
  for (const id of nbIds) {
    const arr = geoArrays(m.geometries.get(id)!).pos;
    for (let k = 0; k < arr.length / 3; k += 3) {
      const p = V(arr, 3 * k);
      if (hOf(p) < neckH) continue;
      nbTotal++;
      // (points tucked under 36's crown at the contact are covered by 36 itself)
      if (outerBvh.raycastFirst(new THREE.Ray(p, ax), THREE.DoubleSide)) continue;
      const up = damBvh.raycastFirst(new THREE.Ray(p, ax), THREE.DoubleSide);
      if (!up) nbAbove++;
    }
  }
  checks.push({ layer: 'mechanics', what: `rubber dam: only ${spec.tooth} comes through the sheet (the sheet cuts no part of it; ${spec.neighbours.join(' and ')} stay under it)`, ok: damIn36 <= damTotal * 0.005 && nbAbove <= nbTotal * 0.02, value: nbAbove, unit: 'neighbour points above the sheet' });

  // ---- the needle (IANB)
  const mandBvh = m.bvh('mandible');
  const needle = planNeedle(m, side, [obstacle('mandible', mandBvh), ...lowerTeeth.map((id) => obstacle(id, m.bvh(id))), obstacle(toothId, m.bvh(toothId))], pivot);
  checks.push(...needle.checks);
  const gum = lowerGum(m);

  // ---- visibility
  const guide = resolvedGuide(m, d);
  const meshOf = (id: string) => geoArrays(m.geometries.get(id)!);
  const teethParts: Part[] = lowerTeeth.map((id) => ({ name: id, ...meshOf(id) }));
  const outerArr = { pos: tp.array as ArrayLike<number>, tris: outerTris };
  const pulpArr = { pos: tp.array as ArrayLike<number>, tris: pulpTris };
  const canalTris: number[] = [];
  for (let t = 0; t < pulpTris.length; t += 3) if ([0, 1, 2].every((k) => hOf(pts[pulpTris[t + k]]) < orificeH)) canalTris.push(pulpTris[t], pulpTris[t + 1], pulpTris[t + 2]);
  const canalArr = { pos: tp.array as ArrayLike<number>, tris: canalTris };
  const mand = meshOf('mandible');
  const gumArr = meshOf('gingiva');
  const handled = new Set(['mandible', 'gingiva', toothId, ...lowerTeeth]);
  let stepNow = 0;
  const highlightParts = (i: number): Part[] => {
    const ids = new Set(guide.steps[i].groups.flatMap((g) => g.ids).filter((id) => !handled.has(id) && m.geometries.has(id)));
    return [...ids].map((id) => ({ name: id, ...meshOf(id) }));
  };
  const accArr = { pos: acc.pos, tris: acc.tris };
  // the opening's top: the ring of the access at the biting surface as a flat cap (what the seal fills)
  const capTris: number[] = [];
  const capPos = acc.pos.slice(acc.seg * acc.rings * 3, acc.seg * (acc.rings + 1) * 3);
  const capC = pivot.clone().add(cc).addScaledVector(ax, h1);
  capPos.push(capC.x, capC.y, capC.z);
  for (let i = 0; i < acc.seg; i++) capTris.push(acc.seg, i, (i + 1) % acc.seg);
  const capArr = { pos: capPos, tris: capTris };
  const partsAt = (vs: VisualState): Part[] => {
    const out: Part[] = [...teethParts, ...highlightParts(stepNow)];
    // the tooth hides its inside unless it is drawn see-through
    if ((vs.xray ?? 0) < 0.5) out.push({ name: 'tooth', ...outerArr });
    out.push({ name: 'pulp', ...pulpArr });
    if ((vs.dam ?? 0) > 0.5) out.push({ name: 'dam', pos: damPos, tris: damTris });
    if (vs.solid < 0.5) return out;
    out.push({ name: 'mandible', ...mand }, { name: 'gingiva', pos: gumArr.pos, tris: gum.keep });
    return out;
  };
  const targetsFor = (prev: VisualState, next: VisualState): Target[] => {
    const out: Target[] = [];
    const add = (k: string, what: string, at2: VisualState, geo: Pick<Target, 'shape' | 'samples' | 'probe'>, own: string[], hide: string[]) => out.push({ key: k, what, kind: 'action', at: at2, own, hide, ...geo });
    for (const [k] of VISUAL_ORDER) {
      if ((prev[k] ?? 0) === (next[k] ?? 0) || k === 'solid' || k === 'xray') continue;
      const mid = midState(prev, next, k);
      if (k === 'needle' && needle.path) {
        const n = needle.path;
        const ps = Array.from({ length: 10 }, (_, j) => n.barrel.clone().lerp(n.entry, j / 9));
        for (let j = 1; j <= 8; j++) ps.push(n.entry.clone().lerp(n.tip, (j / 8) * mid.needle));
        add('needle', 'syringe and needle going in', mid, curveTarget(ps), [], ['needle']);
      }
      if (k === 'numb') {
        const fdis = [1, 2, 3, 4, 5, 6, 7].map((n) => q * 10 + n).filter((fd) => byFdi.has(fd));
        const ids = fdis.map((fd) => byFdi.get(fd)!).filter((id) => id !== toothId);
        add('numb', `the teeth going numb (${fdis[0]}–${fdis[fdis.length - 1]})`, mid, surfaceTarget(mergeArrays([...ids.map(meshOf), outerArr])), [...ids, 'tooth'], [...fdis.map((fd) => `tooth:${fd}`), 'crown']);
      }
      if (k === 'dam' && (next.dam ?? 0) > (prev.dam ?? 0)) add('dam', 'the rubber dam round 36', next, surfaceTarget({ pos: damPos, tris: damTris.slice(SEG * 6 * 4, SEG * 6 * 18) }), ['dam'], ['dam']);
      if (k === 'access') add('access', 'the access cavity into the pulp chamber', next, surfaceTarget(accArr), ['tooth', 'pulp'], ['access', 'crown']);
      if (k === 'files' && (next.files ?? 0) > (prev.files ?? 0)) add('files', 'the files in the canals', next, curveTarget(files.flatMap((f) => f.path.map((p) => V(p)))), ['tooth', 'pulp'], ['files', 'pulp', 'crown']);
      if (k === 'shape') add('canals', 'the canals being cleaned', mid, surfaceTarget(pulpArr), ['pulp'], ['pulp', 'crown']);
      if (k === 'obturate') add('gutta', 'the canals filling with gutta-percha', mid, surfaceTarget(mergeArrays([canalArr, accArr])), ['pulp'], ['gutta', 'pulp', 'crown', 'access']);
      if (k === 'seal') add('seal', 'the sealed access', next, surfaceTarget(capArr), ['tooth'], ['seal', 'crown']);
    }
    if (!out.length) add('pulp', `the pulp of ${spec.tooth}`, next, surfaceTarget(pulpArr), ['pulp'], ['pulp']);
    // with the dam on, the neighbours lie under the sheet: the dam itself shows where 36 is
    if ((next.dam ?? 0) > 0.5) return out;
    const oFdi = spec.neighbours[spec.neighbours.length - 1], oId = byFdi.get(oFdi)!;
    out.push({ key: 'orient', what: `orientation: ${oFdi}`, kind: 'orientation', at: next, own: [oId], hide: [`tooth:${oFdi}`], ...surfaceTarget(meshOf(oId), oId) });
    return out;
  };
  const vis = planViews(m, d, {
    targetsFor: (i, prev, next) => {
      stepNow = i;
      return targetsFor(prev, next);
    },
    partsAt: (vs, i) => {
      stepNow = i;
      return partsAt(vs);
    },
    solidIds: ['mandible', ...lowerTeeth, toothId],
    store,
  });

  if (process.env.KIT_DEBUG)
    console.log({
      orificeBelowTop: ((top - orificeH) * 10).toFixed(1),
      pulpTopBelowTop: ((top - pulpTop) * 10).toFixed(1),
      canals: canalOut.map((c) => ({ name: c.name, lenMm: (c.len * 10).toFixed(1), shortMm: (c.short * 10).toFixed(2), inside: c.inside.toFixed(2), n: c.path.length })),
      access: { r0: r0.map((x) => (x * 10).toFixed(1)), depthMm: ((h1 - h0) * 10).toFixed(1), wallMm: (wall * 10).toFixed(2), outside },
      dam: { rise: (rise * 10).toFixed(1), damIn36, nbAbove, nbTotal },
    });

  const kit: Omit<SurgeryKit, 'version' | 'id' | 'bin' | 'checks' | 'stats'> = {
    replaces: [toothId],
    solid: ['mandible', 'gingiva', ...lowerTeeth],
    tooth: { id: toothId },
    gingiva: { source: 'gingiva', sourceTris: gum.sourceTris, drop: store('u32', gum.drop) },
    incision: [],
    crown: null,
    roots: null,
    whole: null,
    endo: {
      outerTris: store('u32', outerTris),
      pulpTris: store('u32', pulpTris),
      up: r3(ax),
      centre: r3(pivot),
      heights: { apex: +Math.min(...outerH).toFixed(4), orifice: +orificeH.toFixed(4), roof: +pulpTop.toFixed(4), top: +top.toFixed(4) },
      canals: files,
      access: { top: r3(pivot.clone().add(cc).addScaledVector(ax, h1)), bottom: r3(pivot.clone().add(cc).addScaledVector(ax, h0)), topR: [+r1[0].toFixed(4), +r1[1].toFixed(4)], bottomR: [+r0[0].toFixed(4), +r0[1].toFixed(4)], mesial: r3(mesial), buccal: r3(buccal) },
      dam: { pos: store('f32', damPos), tris: store('u32', damTris) },
    },
    needle: needle.path ? { entry: r3(needle.path.entry), tip: r3(needle.path.tip), barrel: r3(needle.path.barrel) } : null,
    numb: numbedBy(m, side, q),
    sutures: [],
    views: vis.views,
  };
  const all: KitCheck[] = [...checks, ...vis.checks];
  return { kit, checks: all, stats: { canals: canalOut.length, wallMm: +(wall * 10).toFixed(2), damRiseMm: +(rise * 10).toFixed(1) } };
}

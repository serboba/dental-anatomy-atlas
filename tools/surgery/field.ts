// The surgical field: a fine, connected model of the bone and the soft tissue around the operated tooth, where
// every vertex knows which tooth it belongs to. Cuts, flaps and bone removal are REGIONS of this mesh chosen by
// rules, so what is operated is exactly what the rule says — and the checks below prove it (e.g. no tissue of
// the neighbouring teeth is cut).
//
//   bone patch   the mandible around the tooth, refined (midpoint subdivision) to ~0.4 mm edges
//   tissue       a shell on the bone patch: thickness measured from the model's gingiva (and a default where the
//                source has none, behind the tooth); erupted crowns make holes (their sulcus); the operated
//                (impacted) tooth is covered by it
//   owner        each tissue vertex belongs to the nearest tooth along the tissue surface (geodesic Voronoi)
//   flap         tissue owned by the tooth, on the cheek side (turning buccally behind it), down to the vestibule
//   incision     the flap's boundary where it meets other tissue (its base, in the vestibule, stays attached)
//   window       bone over the crown, under the flap, on the cheek side, clear of the nerves
import * as THREE from 'three';
import { toothFrame } from '../../src/anatomy/frame.ts';
import { boundary, chains, components, geodesic, neighbours, smoothScalar, splitAlong, subdivide, submesh, tcount, vcount, vertexNormals, weld, type TriMesh } from '../../src/anatomy/mesh.ts';
import type { Model } from '../scene/model.ts';

import type { FieldSpec } from '../../src/surgery/types.ts';
export type { FieldSpec };

export interface Check {
  layer: 'region' | 'anatomy' | 'mechanics' | 'visibility';
  what: string;
  ok: boolean;
  value?: number;
  unit?: string;
}

const V = (a: ArrayLike<number>, i = 0) => new THREE.Vector3(a[i], a[i + 1], a[i + 2]);

export function meshOf(m: Model, id: string): TriMesh {
  const g = m.geometries.get(id)!;
  return weld(g.getAttribute('position').array as ArrayLike<number>, g.getIndex()!.array as ArrayLike<number>);
}

export function buildField(m: Model, spec: FieldSpec) {
  const checks: Check[] = [];
  const centres = m.toothCentres();
  const fr = toothFrame(spec.tooth, centres)!;
  const M = V(fr.mesial), B = V(fr.buccal), O = new THREE.Vector3(0, 1, 0);
  const byFdi = new Map(m.structures.filter((s) => s.fdi).map((s) => [s.fdi!, s.id]));
  const toothId = byFdi.get(spec.tooth)!;
  const side = spec.tooth >= 30 && spec.tooth < 40 ? 'left' : 'right';
  const c = m.geometries.get(toothId)!.boundingBox!.getCenter(new THREE.Vector3());
  const loc = (p: THREE.Vector3) => ({ u: p.clone().sub(c).dot(M), w: p.clone().sub(c).dot(B), y: p.y });
  const vertsOf = (id: string) => {
    const a = m.geometries.get(id)!.getAttribute('position');
    return Array.from({ length: a.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(a, i));
  };
  const tv = vertsOf(toothId);
  const nbIds = spec.neighbours.map((f) => byFdi.get(f)!);
  const nb0 = vertsOf(nbIds[0]);
  const uTooth = Math.min(...tv.map((p) => loc(p).u));
  const uNbDist = Math.min(...nb0.map((p) => loc(p).u));
  const lastNb = vertsOf(nbIds[nbIds.length - 1]);
  const uMes = Math.max(...lastNb.map((p) => loc(p).u));
  // the occlusal plane slopes (curve of Spee, head pose): heights are measured from a CREST PLANE parallel to it,
  // through the bone crest beside the neighbour
  const mand = meshOf(m, 'mandible');
  const occ = occlusalPlane(m);
  const occY = (p: THREE.Vector3) => occ[0] * p.x + occ[1] * p.z + occ[2];
  const wN = nb0.reduce((s2, p) => s2 + loc(p).w, 0) / nb0.length;
  let boneTop = -Infinity, at: THREE.Vector3 | null = null;
  for (let i = 0; i < vcount(mand); i++) {
    const p = V(mand.pos, 3 * i);
    const l = loc(p);
    if (l.u > uNbDist + 0.1 && l.u < uNbDist + 0.45 && Math.abs(l.w - wN) < 0.45 && p.y - occY(p) > boneTop) {
      boneTop = p.y - occY(p);
      at = p;
    }
  }
  void at;
  /** height above the crest plane (cm) */
  const hc = (p: THREE.Vector3) => p.y - occY(p) - boneTop;
  const crestY = boneTop;

  // ---- bone patch: mandible triangles in the region of interest, refined
  const inROI = (p: THREE.Vector3) => {
    const l = loc(p);
    return l.u > uTooth - spec.distal - 0.6 && l.u < uMes + 0.25 && hc(p) > -1.6 && hc(p) < 1.1 && Math.abs(l.w) < 1.6;
  };
  const roiTris: number[] = [];
  for (let t = 0; t < tcount(mand); t++) {
    const cen = V(mand.pos, 3 * mand.tris[3 * t]).add(V(mand.pos, 3 * mand.tris[3 * t + 1])).add(V(mand.pos, 3 * mand.tris[3 * t + 2])).divideScalar(3);
    if (inROI(cen)) roiTris.push(t);
  }
  const roiSet = new Set(roiTris);
  const patch0 = submesh(mand, (t) => roiSet.has(t));
  const patch = subdivide(patch0, 2);
  const nrm = vertexNormals(patch);
  const adjP = neighbours(patch);
  const NP = vcount(patch);
  const pp = (i: number) => V(patch.pos, 3 * i);
  const pn = (i: number) => V(nrm, 3 * i);

  // ---- tissue thickness along the bone normal: to the model's gingiva, over the covered tooth, or a default
  const ging = m.bvh('gingiva');
  const toothB = m.bvh(toothId);
  const nbB = nbIds.map((id) => m.bvh(id));
  const thick = new Float64Array(NP);
  const covered = new Uint8Array(NP);
  const holeOf = new Int32Array(NP).fill(-1); // index into spec.neighbours: an erupted crown stands here
  const overTooth = new Uint8Array(NP);
  const DEFAULT = 0.17;
  for (let i = 0; i < NP; i++) {
    const p = pp(i), n = pn(i);
    const ray = new THREE.Ray(p.clone().addScaledVector(n, 0.003), n);
    const gh = ging.raycast(ray, THREE.DoubleSide).filter((h) => h.distance < 0.6);
    const l = loc(p);
    let t = gh.length ? Math.max(...gh.map((h) => h.distance)) : 0;
    // behind and beside the tooth the source has no gingiva: retromolar mucosa, attached mucosa of the ramus
    const h = hc(p);
    // where the source has no gingiva (behind the tooth, gaps): attached mucosa of default thickness
    if (!t && h > -spec.vestibule - 0.25 && h < 1.0 && l.u < uMes + 0.2) t = DEFAULT;
    // the impacted tooth is covered: the tissue passes over its crown
    const th = toothB.raycast(ray, THREE.DoubleSide).filter((h) => h.distance < 1.2);
    if (th.length) {
      t = Math.max(t, Math.max(...th.map((h) => h.distance)) + 0.12);
      overTooth[i] = 1;
    }
    // an erupted neighbour's crown here: no tissue (a hole = its sulcus) — unless the covered tooth comes first
    // along the normal (then the tissue lies over that tooth, under the neighbour's overhanging crown)
    const first38 = th.length ? Math.min(...th.map((h) => h.distance)) : Infinity;
    nbB.forEach((b, k) => {
      if (holeOf[i] >= 0) return;
      const hh = b.raycast(ray, THREE.DoubleSide).filter((h) => h.distance < Math.max(t, 0.05) + 0.02 && h.distance < first38);
      if (hh.length) holeOf[i] = k;
    });
    if (t > 0 && holeOf[i] < 0) {
      covered[i] = 1;
      thick[i] = t;
    }
  }
  const sm = smoothScalar(adjP, thick, 4, (v) => !covered[v] || overTooth[v] === 1);
  for (let i = 0; i < NP; i++) if (covered[i]) thick[i] = overTooth[i] ? thick[i] : Math.max(0.08, sm[i]);

  // ---- tissue graph and owners (geodesic Voronoi from each tooth's tissue)
  const tissueTri = (t: number) => covered[patch.tris[3 * t]] && covered[patch.tris[3 * t + 1]] && covered[patch.tris[3 * t + 2]];
  const isTissue = (v: number) => covered[v] === 1;
  const seeds = new Map<number, number>();
  const OWN_TOOTH = 0; // label of the operated tooth; neighbours are 1..n
  for (let i = 0; i < NP; i++) {
    if (!covered[i]) continue;
    if (overTooth[i]) seeds.set(i, OWN_TOOTH);
    for (const { v } of adjP[i]) if (holeOf[v] >= 0) seeds.set(i, holeOf[v] + 1);
  }
  const own = geodesic(adjP, seeds, isTissue);
  // distance to each neighbour's tissue (for the margin check)
  const nbDist = spec.neighbours.map((_, k) => geodesic(adjP, new Map([...seeds].filter(([, l]) => l === k + 1)), isTissue).d);

  // ---- flap region
  const flapV = new Uint8Array(NP);
  for (let i = 0; i < NP; i++) {
    if (!covered[i] || own.src[i] !== OWN_TOOTH) continue;
    const l = loc(pp(i));
    const nb = pn(i).dot(B);
    const h = hc(pp(i));
    // over the tooth up to 5 mm above the crest; behind it the cut climbs the anterior ramus (up to 8 mm)
    const depthOK = h > -spec.vestibule && h < (l.u < uTooth ? 0.8 : 0.5);
    const distalOK = l.u > uTooth - spec.distal;
    // over the tooth: crest and cheek side; behind it the boundary turns progressively to the cheek side (the
    // distal incision starts on the crest and turns buccally, away from the lingual nerve)
    const sideOK = nb > -0.15 + 0.5 * Math.min(1, Math.max(0, (uTooth - l.u) / spec.distal));
    const clearOfNb = Math.min(...nbDist.map((d) => d[i])) >= spec.margin;
    // tissue over the impacted crown always belongs to the flap (the crown is reached through it)
    if (clearOfNb && ((depthOK && distalOK && sideOK) || overTooth[i])) flapV[i] = 1;
  }
  if (process.env.KIT_DEBUG) {
    const cnt = { own: 0, depth: 0, distal: 0, side: 0, margin: 0, all: 0 };
    for (let i = 0; i < NP; i++) {
      if (!covered[i] || own.src[i] !== OWN_TOOTH) continue;
      cnt.own++;
      const l = loc(pp(i)), h = hc(pp(i)), nb = pn(i).dot(B);
      const a = h > -spec.vestibule && h < 0.5, b = l.u > uTooth - spec.distal, c2 = nb > -0.15 + 0.5 * Math.min(1, Math.max(0, (uTooth - l.u) / spec.distal)), d = Math.min(...nbDist.map((x) => x[i])) >= spec.margin;
      if (a) cnt.depth++; if (b) cnt.distal++; if (c2) cnt.side++; if (d) cnt.margin++; if (a && b && c2 && d) cnt.all++;
    }
    const comps0 = components(adjP, (v) => flapV[v] === 1).map((x) => x.length).sort((a, b) => b - a).slice(0, 6);
    let ot = 0, otOwn = 0, otClear = 0, otCov = 0;
    for (let i = 0; i < NP; i++) if (overTooth[i]) { ot++; if (covered[i]) otCov++; if (own.src[i] === OWN_TOOTH) otOwn++; if (Math.min(...nbDist.map((x) => x[i])) >= spec.margin) otClear++; }
    console.log('over tooth', { ot, otCov, otOwn, otClear });
    console.log('flap rule counts', cnt, 'components', comps0);
  }
  // one piece: the largest connected part
  const comps = components(adjP, (v) => flapV[v] === 1).sort((a, b) => b.length - a.length);
  // keep the substantial parts (a thin rule boundary can split one flap); drop specks
  flapV.fill(0);
  for (const comp of comps) if (comp.length >= 0.25 * (comps[0]?.length ?? 0)) for (const v of comp) flapV[v] = 1;
  const tissue: TriMesh = { pos: [...patch.pos], tris: [] };
  const tissueTriIds: number[] = [];
  for (let t = 0; t < tcount(patch); t++) if (tissueTri(t)) {
    tissue.tris.push(patch.tris[3 * t], patch.tris[3 * t + 1], patch.tris[3 * t + 2]);
    tissueTriIds.push(t);
  }
  const flapTri = (t: number) => flapV[tissue.tris[3 * t]] === 1 && flapV[tissue.tris[3 * t + 1]] === 1 && flapV[tissue.tris[3 * t + 2]] === 1;
  const nFlapTris = Array.from({ length: tcount(tissue) }, (_, t) => t).filter(flapTri).length;

  // ---- incision = flap boundary against other tissue, except the base in the vestibule
  const low = (v: number) => hc(pp(v)) <= -spec.vestibule + 0.12;
  const bnd = boundary(tissue, flapTri);
  const cut = bnd.filter((e) => e.other >= 0 && !(low(e.a) && low(e.b)));
  const base = bnd.filter((e) => low(e.a) && low(e.b));
  const open = bnd.filter((e) => e.other < 0 && !(low(e.a) && low(e.b)));
  const ch = chains(cut).sort((a, b) => b.length - a.length);
  const incision = ch[0] ?? [];

  // ---- checks: the cut stays in the tooth's territory
  const touched = [...new Set(incision)];
  const nbTouched = touched.filter((v) => own.src[v] !== OWN_TOOTH).length;
  const minMargin = Math.min(...touched.map((v) => Math.min(...nbDist.map((d) => d[v]))));
  checks.push({ layer: 'region', what: `flap: ${nFlapTris} tissue triangles, all owned by ${spec.tooth}`, ok: nFlapTris > 50 && [...Array(NP).keys()].every((v) => !flapV[v] || own.src[v] === OWN_TOOTH) });
  checks.push({ layer: 'region', what: 'incision is one continuous cut', ok: ch.length === 1, value: ch.length, unit: 'pieces' });
  checks.push({ layer: 'region', what: `incision vertices in another tooth's tissue`, ok: nbTouched === 0, value: nbTouched });
  checks.push({ layer: 'region', what: `incision ↔ tissue of ${spec.neighbours.join(', ')} (along the gum)`, ok: minMargin >= spec.margin - 1e-6, value: minMargin * 10, unit: 'mm' });
  checks.push({ layer: 'region', what: 'flap edge never runs into a crown or the edge of the field', ok: open.length === 0, value: open.length, unit: 'edges' });
  checks.push({ layer: 'region', what: 'flap keeps a base in the vestibule', ok: base.length >= 4, value: base.length, unit: 'edges' });

  // ---- split the tissue along the incision so the flap can move on its own
  const flapTriSet = new Set(Array.from({ length: tcount(tissue) }, (_, t) => t).filter(flapTri));
  const dup = splitAlong(tissue, incision, (t) => flapTriSet.has(t));
  // tissue vertex data follows the duplicates
  const tissueN = vcount(tissue);
  const srcOf = new Int32Array(tissueN);
  for (let i = 0; i < tissueN; i++) srcOf[i] = i < NP ? i : -1;
  for (const [o, n2] of dup) srcOf[n2] = o;
  // bend: 0 at the base, 1 far from it (geodesic inside the flap)
  const adjT = neighbours(tissue);
  const inFlapT = new Uint8Array(tissueN);
  for (const t of flapTriSet) for (let k = 0; k < 3; k++) inFlapT[tissue.tris[3 * t + k]] = 1;
  const baseSeeds = new Map<number, number>();
  for (const e of base) {
    baseSeeds.set(e.a, 0);
    baseSeeds.set(e.b, 0);
  }
  const fromBase = geodesic(adjT, baseSeeds, (v) => inFlapT[v] === 1).d;
  const maxB = Math.max(...[...fromBase].filter(Number.isFinite));
  const bend = new Float32Array(tissueN);
  for (let i = 0; i < tissueN; i++) if (inFlapT[i] && Number.isFinite(fromBase[i])) {
    const h = Math.min(1, fromBase[i] / (0.35 * maxB));
    bend[i] = h * h * (3 - 2 * h);
  }
  const baseV = [...baseSeeds.keys()].map(pp);
  const h0 = baseV.reduce((a, b) => (loc(b).u < loc(a).u ? b : a));
  const h1 = baseV.reduce((a, b) => (loc(b).u > loc(a).u ? b : a));

  // per tissue vertex: outer point (bone + normal × thickness), inner point (on the bone)
  const outer: number[] = [], inner: number[] = [];
  for (let i = 0; i < tissueN; i++) {
    const s = srcOf[i];
    const p = pp(s), n = pn(s);
    const o = p.clone().addScaledVector(n, thick[s]);
    const q = p.clone().addScaledVector(n, 0.004);
    outer.push(o.x, o.y, o.z);
    inner.push(q.x, q.y, q.z);
  }

  return {
    frame: { M, B, O, c, crestY, uTooth, side, hc },
    inROI,
    /** per refined bone triangle: the source mandible triangle it came from (2 subdivision levels → 16 each) */
    patchOrig: Array.from({ length: tcount(patch) }, (_, r) => mand.tmap[patch0.tmap[Math.floor(r / 16)]]),
    thick,
    toothId,
    nbIds,
    mand,
    roiTris,
    patch,
    patchNormals: nrm,
    adjP,
    covered,
    flapV,
    own,
    seeds,
    tissue,
    srcOf,
    outer,
    inner,
    inFlapT,
    bend,
    incision: incision.map((v) => (dup.get(v) !== undefined ? v : v)),
    incisionPoints: incision.map((v) => V(outer, 3 * v)),
    base,
    hinge: [h0, h1] as [THREE.Vector3, THREE.Vector3],
    checks,
    stats: { patchVerts: NP, patchTris: tcount(patch), tissueTris: tcount(tissue), flapTris: nFlapTris, edgeMm: avgEdge(patch) * 10 },
  };
}

/** Plane y = a·x + b·z + d through the tops of the lower teeth (least squares, third molars left out). */
export function occlusalPlane(m: Model): [number, number, number] {
  const tops = m.structures
    .filter((s) => s.fdi && s.fdi >= 31 && s.fdi <= 48 && s.fdi % 10 !== 8)
    .map((s) => m.geometries.get(s.id)!.boundingBox!)
    .map((b) => [(b.min.x + b.max.x) / 2, b.max.y, (b.min.z + b.max.z) / 2]);
  const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], r = [0, 0, 0];
  for (const [x, y, z] of tops) {
    const row = [x, z, 1];
    for (let i = 0; i < 3; i++) {
      r[i] += row[i] * y;
      for (let j = 0; j < 3; j++) A[i][j] += row[i] * row[j];
    }
  }
  const inv = new THREE.Matrix3().set(A[0][0], A[0][1], A[0][2], A[1][0], A[1][1], A[1][2], A[2][0], A[2][1], A[2][2]).invert();
  const sol = new THREE.Vector3(r[0], r[1], r[2]).applyMatrix3(inv);
  return [sol.x, sol.y, sol.z];
}

function avgEdge(m: TriMesh) {
  let s = 0, n = 0;
  for (let t = 0; t < m.tris.length; t += 3)
    for (let k = 0; k < 3; k++) {
      const a = m.tris[t + k], b = m.tris[t + ((k + 1) % 3)];
      s += Math.hypot(m.pos[3 * a] - m.pos[3 * b], m.pos[3 * a + 1] - m.pos[3 * b + 1], m.pos[3 * a + 2] - m.pos[3 * b + 2]);
      n++;
    }
  return s / n;
}

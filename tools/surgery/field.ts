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
  // the back of the crown (the part of the tooth near the crest): flap limits are measured from it — the roots of
  // a tipped tooth reach much further back
  const uCrown = Math.min(...tv.filter((p) => hc(p) > -0.35).map((p) => loc(p).u));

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
  // where the tissue lies on the covered crown, its inner surface is the crown's surface (not the bone)
  const innerOff = new Float64Array(NP).fill(0.004);
  const covered = new Uint8Array(NP);
  const holeOf = new Int32Array(NP).fill(-1); // index into spec.neighbours: an erupted crown stands here
  const overTooth = new Uint8Array(NP);
  const DEFAULT = 0.17;
  // only the OUTER bone surface carries soft tissue: the source mandible also has inner surfaces (the canal),
  // from which the outward ray meets the jaw again within a few mm
  const mandBVH = m.bvh('mandible');
  const outerBone = new Uint8Array(NP);
  for (let i = 0; i < NP; i++) {
    const hit = mandBVH.raycastFirst(new THREE.Ray(pp(i).addScaledVector(pn(i), 0.01), pn(i)), THREE.DoubleSide);
    outerBone[i] = !hit || hit.distance > 0.6 ? 1 : 0;
  }
  for (let i = 0; i < NP; i++) {
    if (!outerBone[i]) continue;
    const p = pp(i), n = pn(i);
    const ray = new THREE.Ray(p.clone().addScaledVector(n, 0.003), n);
    const gh = ging.raycast(ray, THREE.DoubleSide).filter((h) => h.distance < 0.6);
    const l = loc(p);
    // mucosa is 1–3 mm thick: the first exit through the gingiva (capped), not a far part of it
    let t = gh.length ? Math.min(0.3, Math.max(...gh.filter((h) => h.distance < 0.35).map((h) => h.distance), 0)) : 0;
    // behind and beside the tooth the source has no gingiva: retromolar mucosa, attached mucosa of the ramus
    const h = hc(p);
    // where the source has no gingiva (behind the tooth, gaps): attached mucosa of default thickness
    if (!t && h > -spec.vestibule - 0.25 && h < 1.0 && l.u < uMes + 0.2) t = DEFAULT;
    // the impacted tooth is covered: the tissue passes over its crown
    const th = toothB.raycast(ray, THREE.DoubleSide).filter((h) => h.distance < 1.2);
    if (th.length) {
      const exit = Math.max(...th.map((h) => h.distance));
      t = Math.max(t, exit + 0.15);
      innerOff[i] = exit + 0.004;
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
  // pinholes in the modelled gum (1–3 bare vertices fully surrounded by gum, no crown there): gaps of the model, not
  // edges of real tissue — a flap edge around one is not a free edge (the tissue is continuous over it)
  const pinhole = new Uint8Array(NP);
  for (const hole of components(adjP, (v) => !covered[v] && holeOf[v] < 0)) {
    if (hole.length > 3) continue;
    const ring = hole.flatMap((v) => adjP[v].map(({ v: u }) => u)).filter((u) => !hole.includes(u));
    if (ring.every((u) => covered[u])) for (const v of hole) pinhole[v] = 1;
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
  // envelope flap: the neighbours whose gum MARGIN may be cut (sulcular incision). Their gum margin = the tissue
  // vertices at their crown (seeds); their cheek-side gum between their line angles may join the flap, and the
  // flap stays attached wherever it meets the rest of their gum (it is never cut across)
  const sulcK = new Set((spec.sulcular ?? []).map((fd) => spec.neighbours.indexOf(fd)).filter((k) => k >= 0));
  const sulcusV = new Uint8Array(NP);
  for (const [v, l] of seeds) if (l > 0 && sulcK.has(l - 1)) sulcusV[v] = 1;
  const sulcOwned = (v: number) => own.src[v] > 0 && sulcK.has(own.src[v] - 1);
  // a sulcular neighbour's gum is cheek-side when the nearest point of its gum margin lies on the cheek side of
  // its crown (so the split runs through its papillae, not along the ridge)
  const cheekSide = new Uint8Array(NP);
  if (sulcK.size) {
    const sideSeeds = new Map<number, number>();
    for (const [v, l] of seeds) {
      if (!(l > 0 && sulcK.has(l - 1))) continue;
      const c = new THREE.Vector3(...centres[spec.neighbours[l - 1]]);
      sideSeeds.set(v, pp(v).sub(c).dot(B) > 0 ? 1 : 2);
    }
    const sd = geodesic(adjP, sideSeeds, (v) => isTissue(v) && sulcOwned(v));
    for (let v = 0; v < NP; v++) cheekSide[v] = sulcOwned(v) && sd.src[v] === 1 ? 1 : 0;
  }
  /** tissue the flap may contain: the tooth's own, or a sulcular neighbour's cheek-side gum */
  const flapOwner = (v: number) => own.src[v] === OWN_TOOTH || cheekSide[v] === 1;
  /** distance to the gum of the neighbours that must not be cut at all */
  const keepDist = (v: number) => Math.min(Infinity, ...nbDist.filter((_, k) => !sulcK.has(k)).map((d) => d[v]));

  // ---- flap region
  const flapV = new Uint8Array(NP);
  for (let i = 0; i < NP; i++) {
    if (!covered[i] || !flapOwner(i)) continue;
    const l = loc(pp(i));
    const nb = pn(i).dot(B);
    const h = hc(pp(i));
    // over the tooth up to 5 mm above the crest; behind it the cut climbs the anterior ramus (up to 8 mm)
    const depthOK = h > -spec.vestibule && h < 0.5;
    const distalOK = l.u > uCrown - spec.distal;
    // over the tooth: crest and cheek side; behind it the boundary turns progressively to the cheek side (the
    // distal incision starts on the crest and turns buccally, away from the lingual nerve)
    const sideOK = nb > -0.15 + 0.5 * Math.min(1, Math.max(0, (uCrown - l.u) / spec.distal));
    const clearOfNb = keepDist(i) >= spec.margin;
    // tissue over the impacted crown always belongs to the flap (the crown is reached through it)
    // (but never on the tongue side: where the crown shows through the lingual plate, the tissue stays)
    if (clearOfNb && depthOK && distalOK && (sideOK || (overTooth[i] && nb > -0.3))) flapV[i] = 1;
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
  // join parts that nearly touch (closing: grow a few rings (~2 mm) within the tooth's own tissue, shrink back)
  const grow = (src: Uint8Array) => {
    const out = src.slice();
    for (let i = 0; i < NP; i++) if (src[i]) for (const { v } of adjP[i]) if (covered[v] && flapOwner(v) && keepDist(v) >= spec.margin && pn(v).dot(B) > -0.3) out[v] = 1;
    return out;
  };
  const shrink = (src: Uint8Array, keep: Uint8Array) => {
    const out = src.slice();
    for (let i = 0; i < NP; i++) if (src[i] && !keep[i] && adjP[i].some(({ v }) => !src[v])) out[i] = 0;
    return out;
  };
  const before = flapV.slice();
  const RINGS = 5;
  let closed = flapV.slice();
  for (let k = 0; k < RINGS; k++) closed = grow(closed);
  for (let k = 0; k < RINGS; k++) closed = shrink(closed, before);
  flapV.set(closed);
  // fill holes: tissue islands of the tooth's own tissue completely surrounded by the flap
  const fillHoles = () => {
    for (const hole of components(adjP, (v) => covered[v] === 1 && !flapV[v])) {
      const inner = new Set(hole);
      const enclosed = hole.length < 400 && hole.every((v) => flapOwner(v) && adjP[v].every(({ v: u }) => inner.has(u) || flapV[u] || !covered[u]));
      const touchesEdge = hole.some((v) => adjP[v].some(({ v: u }) => !covered[u]));
      if (enclosed && !touchesEdge) for (const v of hole) flapV[v] = 1;
    }
  };
  fillHoles();
  // one piece after closing
  let comps2 = components(adjP, (v) => flapV[v] === 1).sort((a2, b2) => b2.length - a2.length);
  // still in parts: keep the part that covers the crown (the tooth is reached through it). Joining parts across
  // the tongue side is never allowed (the checks below would fail it: lingual nerve).
  const overCount = (comp: number[]) => comp.filter((v) => overTooth[v]).length;
  comps2.sort((a2, b2) => overCount(b2) - overCount(a2) || b2.length - a2.length);
  if (process.env.KIT_KEEPALL) comps2.forEach((comp, k) => comp.forEach((v) => (flapV[v] = 1 + k)));
  else {
    const keep = new Set(comps2[0] ?? []);
    for (let i = 0; i < NP; i++) if (flapV[i] && !keep.has(i)) flapV[i] = 0;
  }
  // smooth the outline (a short closing) and fill what it encloses
  if (!process.env.KIT_KEEPALL) {
    const b0 = flapV.slice();
    let cl = flapV.slice();
    for (let k = 0; k < 2; k++) cl = grow(cl);
    for (let k = 0; k < 2; k++) cl = shrink(cl, b0);
    flapV.set(cl);
    fillHoles();
  }
  if (!process.env.KIT_KEEPALL) comps2 = components(adjP, (v) => flapV[v] === 1).sort((a2, b2) => b2.length - a2.length);
  if (process.env.KIT_DEBUG) {
    console.log('flap parts after closing', comps2.map((x) => x.length));
    for (const comp of comps2) {
      const L = comp.map((v) => ({ ...loc(pp(v)), h: hc(pp(v)), nb: pn(v).dot(B), ot: overTooth[v] }));
      const r = (k: 'u' | 'w' | 'h' | 'nb') => [Math.min(...L.map((x) => x[k])), Math.max(...L.map((x) => x[k]))].map((x) => +(k === 'nb' ? x : x * 10).toFixed(1));
      // gap to the main part
      let gap = Infinity;
      if (comp !== comps2[0]) for (const v of comp) for (const w of comps2[0]) gap = Math.min(gap, pp(v).distanceTo(pp(w)));
      console.log('  part', comp.length, 'u', r('u'), 'w', r('w'), 'h', r('h'), 'nB', r('nb'), 'overTooth', L.filter((x) => x.ot).length, 'gap mm', +(gap * 10).toFixed(2));
    }
  }
  if (!process.env.KIT_KEEPALL) {
    flapV.fill(0);
    for (const v of comps2[0] ?? []) flapV[v] = 1;
  }
  if (process.env.KIT_KEEPALL) comps2.forEach((comp, k) => comp.forEach((v) => (flapV[v] = 1 + k)));
  const tissue: TriMesh = { pos: [...patch.pos], tris: [] };
  const tissueTriIds: number[] = [];
  for (let t = 0; t < tcount(patch); t++) if (tissueTri(t)) {
    tissue.tris.push(patch.tris[3 * t], patch.tris[3 * t + 1], patch.tris[3 * t + 2]);
    tissueTriIds.push(t);
  }
  const flapTri = (t: number) => flapV[tissue.tris[3 * t]] > 0 && flapV[tissue.tris[3 * t + 1]] > 0 && flapV[tissue.tris[3 * t + 2]] > 0;
  const nFlapTris = Array.from({ length: tcount(tissue) }, (_, t) => t).filter(flapTri).length;

  // ---- incision = flap boundary against other tissue, except the base in the vestibule
  // base vs cut: along the base the uncut tissue lies BELOW the flap (towards the vestibule); everywhere else
  // (crest, distal, the release next to the neighbour) the edge is cut
  const triC = (t: number) => [0, 1, 2].reduce((acc, k) => acc.add(pp(tissue.tris[3 * t + k])), new THREE.Vector3()).divideScalar(3);
  const bnd = boundary(tissue, flapTri);
  type Edge = { a: number; b: number; tri: number; other: number };
  const deepBase = (e: Edge) => {
    const inside = triC(e.tri), outside = e.other >= 0 ? triC(e.other) : null;
    const len = pp(e.a).distanceTo(pp(e.b));
    return hc(pp(e.a)) < -spec.vestibule * 0.6 && hc(pp(e.b)) < -spec.vestibule * 0.6 && (!outside || hc(outside) < hc(inside) - 0.3 * len);
  };
  // along a sulcular neighbour's crown: the sulcular incision (the tissue already ends there, at the gum margin)
  const sulcusEdge = (e: Edge) => e.other < 0 && sulcusV[e.a] === 1 && sulcusV[e.b] === 1;
  // against the rest of that neighbour's gum: never cut across — the flap stays attached there (part of the base);
  // where the distal incision reaches the neighbour, only a narrow papilla may stay between it and the margin cut
  const intoNb = (e: Edge) => e.other >= 0 && [0, 1, 2].some((k) => sulcOwned(tissue.tris[3 * e.other + k]));
  // where the gum ends on bone (a pinhole of the model, or bone facing inwards that carries no gum), the tissue is
  // continuous with what lies under it: such an edge stays attached, it is not a free edge of the flap
  const atPinhole = (e: Edge) => e.other < 0 && [e.a, e.b].every((v) => adjP[v].some(({ v: u }) => pinhole[u] || (!covered[u] && holeOf[u] < 0 && !outerBone[u])));
  const isBase = (e: Edge) => deepBase(e) || intoNb(e) || atPinhole(e);
  const cut = bnd.filter((e) => e.other >= 0 && !isBase(e));
  const sulcus = bnd.filter(sulcusEdge);
  const base = bnd.filter(isBase);
  const open = bnd.filter((e) => e.other < 0 && !isBase(e) && !sulcusEdge(e));
  const chainLen = (c2: number[]) => c2.slice(1).reduce((acc, v, k) => acc + pp(v).distanceTo(pp(c2[k])), 0);
  let ch = chains([...cut, ...sulcus]).sort((a, b) => chainLen(b) - chainLen(a));
  // specks of cut shorter than 3 mm along the attached edge are not separate cuts: they stay attached
  const specks = ch.filter((c2, k) => k > 0 && chainLen(c2) < 0.3);
  ch = ch.filter((c2) => !specks.includes(c2));
  if (process.env.KIT_DEBUG) {
    const fu = [...Array(NP).keys()].filter((v) => flapV[v]).map((v) => loc(pp(v)).u);
    console.log('flap u range mm', +(Math.min(...fu) * 10).toFixed(1), +(Math.max(...fu) * 10).toFixed(1), 'limit', +((uCrown - spec.distal) * 10).toFixed(1), 'uCrown', +(uCrown * 10).toFixed(1), 'uTooth', +(uTooth * 10).toFixed(1));
  }
  if (process.env.KIT_DEBUG) console.log('incision chains (mm):', ch.map((c2) => +(chainLen(c2) * 10).toFixed(1)), 'closed:', ch.map((c2) => c2[0] === c2[c2.length - 1]));
  // the cut: one chain, or (envelope flap) the distal cut and the margin cut — drawn end to end
  const pieces = ch.slice(0, sulcK.size ? 2 : 1);
  let incision = pieces[0] ?? [];
  if (pieces[1]) {
    const a = pieces[0], b = pieces[1];
    const d = (x: number, y: number) => pp(x).distanceTo(pp(y));
    const opts2 = [
      [a, b],
      [a, [...b].reverse()],
      [[...a].reverse(), b],
      [[...a].reverse(), [...b].reverse()],
    ].sort((p1, p2) => d(p1[0][p1[0].length - 1], p1[1][0]) - d(p2[0][p2[0].length - 1], p2[1][0]));
    incision = [...opts2[0][0], ...opts2[0][1]];
  }

  // ---- checks: the cut stays in the tooth's territory
  const touched = [...new Set(incision)];
  // the incision may touch a sulcular neighbour's gum only at its margin (or the short join on the ridge)
  const nbTouched = touched.filter((v) => own.src[v] !== OWN_TOOTH && !(sulcOwned(v) && sulcusV[v])).length;
  const minMargin = Math.min(...touched.map(keepDist));
  const lenOf = (es: Edge[]) => es.reduce((acc, e) => acc + pp(e.a).distanceTo(pp(e.b)), 0);
  checks.push({ layer: 'region', what: 'soft tissue only on the outer bone surface', ok: [...Array(NP).keys()].every((v) => !covered[v] || outerBone[v]), value: NP - outerBone.reduce((a2, b2) => a2 + b2, 0), unit: 'inner bone vertices left bare' });
  const sulcNames = [...sulcK].map((k) => spec.neighbours[k]).join(', ');
  checks.push({ layer: 'region', what: `flap: ${nFlapTris} tissue triangles, all ${spec.tooth}'s own gum${sulcK.size ? ` or the cheek-side gum of ${sulcNames}` : ''}`, ok: nFlapTris > 50 && [...Array(NP).keys()].every((v) => !flapV[v] || flapOwner(v)) });
  if (sulcK.size) {
    checks.push({ layer: 'region', what: `sulcular incision along the gum margin of ${sulcNames}`, ok: lenOf(sulcus) > 0.3, value: lenOf(sulcus) * 10, unit: 'mm' });
    checks.push({ layer: 'region', what: `${sulcNames}'s gum never cut across (only along its margin)`, ok: cut.filter(intoNb).length === 0, value: lenOf(cut.filter(intoNb)) * 10, unit: 'mm crossed' });
  }
  if (sulcK.size) {
    // the distal cut and the margin cut: two pieces at most, with only a narrow papilla left between them
    const ends = (c2: number[]) => [c2[0], c2[c2.length - 1]].map(pp);
    const gap = ch.length >= 2 ? Math.min(...ends(ch[0]).flatMap((a) => ends(ch[1]).map((b) => a.distanceTo(b)))) : 0;
    checks.push({ layer: 'region', what: `incision: distal cut + margin cut, joined or with a narrow papilla between them (${ch.length} pieces)`, ok: ch.length <= 2 && gap <= 0.2, value: gap * 10, unit: 'mm gap' });
  } else checks.push({ layer: 'region', what: 'incision is one continuous cut', ok: ch.length === 1, value: ch.length, unit: 'pieces' });
  {
    // length of the cut as drawn (smoothed over the 0.4 mm mesh steps)
    const pts = incision.map(pp);
    const sm = pts.map((_, k) => pts.slice(Math.max(0, k - 3), k + 4).reduce((acc, q) => acc.add(q.clone()), new THREE.Vector3()).divideScalar(Math.min(pts.length, k + 4) - Math.max(0, k - 3)));
    const len = sm.slice(1).reduce((acc, q, k) => acc + q.distanceTo(sm[k]), 0) * 10;
    checks.push({ layer: 'region', what: 'incision length (smoothed)', ok: len > 15 && len < 70, value: len, unit: 'mm' });
  }
  checks.push({ layer: 'region', what: `incision vertices in another tooth's gum (other than a permitted margin)`, ok: nbTouched === 0, value: nbTouched });
  const keepNames = spec.neighbours.filter((_, k) => !sulcK.has(k)).join(', ');
  if (keepNames) checks.push({ layer: 'region', what: `incision ↔ gum of ${keepNames} (along the gum)`, ok: minMargin >= spec.margin - 1e-6, value: minMargin * 10, unit: 'mm' });
  checks.push({ layer: 'region', what: 'flap edge never runs into a crown or the edge of the field', ok: open.length === 0, value: open.length, unit: 'edges' });
  checks.push({ layer: 'region', what: 'flap keeps a base in the vestibule', ok: base.length >= 4, value: base.length, unit: 'edges' });
  // the incision stays away from the lingual nerve
  {
    const ln = m.bvh(`lingual_nerve_${side}`);
    const t2 = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 };
    let d = Infinity;
    for (const v of incision) {
      ln.closestPointToPoint(pp(v), t2);
      d = Math.min(d, t2.distance);
    }
    checks.push({ layer: 'anatomy', what: 'incision ↔ lingual nerve', ok: d >= 0.3, value: d * 10, unit: 'mm' });
    const lingualCut = incision.filter((v) => pn(v).dot(B) < -0.45).length;
    checks.push({ layer: 'region', what: 'incision never on the tongue side', ok: lingualCut === 0, value: lingualCut, unit: 'points' });
  }

  // ---- split the tissue along the incision so the flap can move on its own
  const flapTriSet = new Set(Array.from({ length: tcount(tissue) }, (_, t) => t).filter(flapTri));
  const dup = new Map<number, number>();
  for (const piece of pieces) for (const [o, n2] of splitAlong(tissue, piece, (t) => flapTriSet.has(t))) dup.set(o, n2);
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
  // two creases: the flap folds sharply at its base in the vestibule (it turns fully ~3 mm from it), but towards
  // where it is merely held (the neighbour's gum at its front end, gaps of the model) it turns gradually over ~10 mm
  // — tissue held at one end is drawn along, not folded there
  const pinSeeds = new Map<number, number>();
  for (const e of base) if (!deepBase(e)) {
    pinSeeds.set(e.a, 0);
    pinSeeds.set(e.b, 0);
  }
  const fromPin = pinSeeds.size ? geodesic(adjT, pinSeeds, (v) => inFlapT[v] === 1).d : null;
  const deepSeeds = new Map<number, number>();
  for (const e of base) if (deepBase(e)) {
    deepSeeds.set(e.a, 0);
    deepSeeds.set(e.b, 0);
  }
  const fromDeep = geodesic(adjT, deepSeeds.size ? deepSeeds : baseSeeds, (v) => inFlapT[v] === 1).d;
  const ss = (h: number) => (h <= 0 ? 0 : h >= 1 ? 1 : h * h * (3 - 2 * h));
  const bend = new Float32Array(tissueN);
  for (let i = 0; i < tissueN; i++) if (inFlapT[i] && Number.isFinite(fromBase[i])) {
    const dDeep = Number.isFinite(fromDeep[i]) ? fromDeep[i] : 1;
    const dPin = fromPin && Number.isFinite(fromPin[i]) ? fromPin[i] : 1;
    bend[i] = ss(dDeep / 0.3) * ss(dPin / 1.0);
  }
  const deep = base.filter(deepBase);
  const baseV = [...new Set((deep.length >= 2 ? deep : base).flatMap((e) => [e.a, e.b]))].map(pp);
  const h0 = baseV.reduce((a, b) => (loc(b).u < loc(a).u ? b : a));
  const h1 = baseV.reduce((a, b) => (loc(b).u > loc(a).u ? b : a));

  // per tissue vertex: outer point (bone + normal × thickness), inner point (on the bone)
  const outer: number[] = [], inner: number[] = [];
  for (let i = 0; i < tissueN; i++) {
    const s = srcOf[i];
    const p = pp(s), n = pn(s);
    const o = p.clone().addScaledVector(n, thick[s]);
    const q = p.clone().addScaledVector(n, Math.min(innerOff[s], thick[s] - 0.03));
    outer.push(o.x, o.y, o.z);
    inner.push(q.x, q.y, q.z);
  }

  return {
    frame: { M, B, O, c, crestY, uTooth, side, hc },
    inROI,
    /** per refined bone triangle: the source mandible triangle it came from (2 subdivision levels → 16 each) */
    occlusalPlane: occ,
    /** incision vertex → its copy on the flap side */
    dupOf: dup,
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
    /** geodesic distance from the flap base (cm), per tissue vertex (Infinity outside the flap) */
    fromBase,
    incision: incision.map((v) => (dup.get(v) !== undefined ? v : v)),
    incisionPoints: incision.map((v) => V(outer, 3 * v)),
    base,
    hinge: [h0, h1] as [THREE.Vector3, THREE.Vector3],
    /** the base in the vestibule (deep part): the line each part of the flap turns about */
    deepBase: (deep.length >= 2 ? deep : base).map((e) => [e.a, e.b] as [number, number]),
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

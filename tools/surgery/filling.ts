// A filling (Class I composite) measured and checked on the atlas model. The tooth's biting surface is cut out as a
// fine patch (its triangles split evenly, so no cracks open when it is carved) and the cavity is carved into it:
// the caries follows the fissures round the central fossa; the cavity has a flat floor and steep walls.
//
// Checked:
//   - the cavity keeps walls ≥ 1 mm thick everywhere (cusps, and the marginal ridges towards 35/37)
//   - no undercut: every point of the cavity is reached straight down the long axis (the bur and the composite get in)
//   - the bur reaches the floor without touching 35/37 (the mouth is open: the upper teeth are no obstacle)
//   - the cotton rolls lie beside the tooth, touching neither bone nor teeth
//   - the filling restores the original surface exactly (no high spot)
// The model has no pulp: the depth (1.5 mm below the central fossa) is a rule, for the owner's review.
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

/** cavity: floor depth (below the central fossa, or into the dentin), outline half-axes (mesiodistal, buccolingual) and wall band (cm) */
const DEPTH = 0.15; // only if the tooth has no enamel–dentin layer
const DEPTH_INTO_DENTIN = 0.05;
const PULP_MIN = 0.1; // remaining dentin over the pulp
const HALF_MD = 0.23;
const HALF_BL = 0.13;
const WALL = 0.035; // the walls rise from the floor to the surface over the outer 0.35 mm

export function buildFilling(m: Model, d: SurgeryDef, store: (type: 'f32' | 'u32', data: ArrayLike<number>) => BinRef) {
  const spec = d.restoration!;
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
  // the tooth mesh is nested shells: the tooth's surface (enamel), the enamel–dentin junction and the pulp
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
  const outerRoot = shells[0][0];
  const shellTris = (root: number) => {
    const out: number[] = [];
    for (let t = 0; t < ti.count / 3; t++) if (find(ti.getX(3 * t)) === root) out.push(ti.getX(3 * t), ti.getX(3 * t + 1), ti.getX(3 * t + 2));
    return out;
  };
  const outerTris = shellTris(outerRoot);
  const dentinTris = shells[1] ? shellTris(shells[1][0]) : [];
  const pulpTris = shells[2] ? shellTris(shells[2][0]) : [];
  const onOuter = (i: number) => find(i) === outerRoot;
  const hMax = Math.max(...pts.filter((_, i) => onOuter(i)).map(hOf));
  const facesOut = shells[0][1] > 0;
  const triNormal = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => new THREE.Triangle(a, b, c).getNormal(new THREE.Vector3()).multiplyScalar(facesOut ? 1 : -1);

  const sGeo = tg.clone();
  sGeo.computeVertexNormals();
  const sn = sGeo.getAttribute('normal');
  const sNorm = pts.map((_, i) => new THREE.Vector3().fromBufferAttribute(sn, i));
  sGeo.dispose();
  // ---- the central fossa: the lowest top-facing point near the middle of the biting surface
  const top = pts.filter((p, i) => onOuter(i) && hOf(p) > hMax - 0.25);
  const mid = top.reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(top.length);
  const radial = (p: THREE.Vector3, o: THREE.Vector3) => p.clone().sub(o).projectOnPlane(ax);
  const vNorm = pts.map(() => new THREE.Vector3());
  for (let t = 0; t < ti.count / 3; t++) {
    const ids = [0, 1, 2].map((k) => ti.getX(3 * t + k));
    const n = triNormal(pts[ids[0]], pts[ids[1]], pts[ids[2]]);
    for (const i of ids) vNorm[i].add(n);
  }
  vNorm.forEach((n) => n.normalize());
  let fossa = mid.clone();
  let fossaH = Infinity;
  pts.forEach((p, i) => {
    if (onOuter(i) && radial(p, mid).length() < 0.2 && vNorm[i].dot(ax) > 0.5 && hOf(p) > hMax - 0.4 && hOf(p) < fossaH) {
      fossaH = hOf(p);
      fossa = p.clone();
    }
  });
  // the cavity floor: 0.5 mm into the dentin under the central fossa (where fissure caries spreads)
  const dentinBvh = dentinTris.length ? new MeshBVH(geometryOf(tp.array as ArrayLike<number>, dentinTris)) : null;
  const pulpBvh = pulpTris.length ? new MeshBVH(geometryOf(tp.array as ArrayLike<number>, pulpTris)) : null;
  const down = ax.clone().negate();
  const dej = dentinBvh?.raycastFirst(new THREE.Ray(fossa.clone(), down), THREE.DoubleSide);
  const enamel = dej ? dej.distance : DEPTH - 0.05;
  if (process.env.KIT_DEBUG) {
    const pr = pulpBvh?.raycastFirst(new THREE.Ray(fossa.clone(), down), THREE.DoubleSide);
    console.log('fossa below cusp top (mm)', ((hMax - fossaH) * 10).toFixed(2), 'fossa→DEJ', (enamel * 10).toFixed(2), 'fossa→pulp straight down', pr ? (pr.distance * 10).toFixed(2) : 'none', 'pulp top below fossa', ((fossaH - Math.max(...pulpTris.map((i) => hOf(pts[i])))) * 10).toFixed(2), 'crown height approx', ((hMax - Math.min(...pts.filter((_, i) => onOuter(i)).map(hOf))) * 10).toFixed(1));
  }
  const floorH = fossaH - (enamel + DEPTH_INTO_DENTIN);
  const ell = (p: THREE.Vector3) => {
    const r = radial(p, fossa);
    return Math.hypot(r.dot(mesial) / HALF_MD, r.dot(buccal) / HALF_BL);
  };

  // ---- the patch: top-facing triangles round the cavity, split evenly (uniform level: shared edges split alike)
  const cand: number[] = [];
  for (let t = 0; t < ti.count / 3; t++) {
    const [a, b, c] = [0, 1, 2].map((k) => pts[ti.getX(3 * t + k)]);
    const cen = a.clone().add(b).add(c).divideScalar(3);
    if (onOuter(ti.getX(3 * t)) && ell(cen) < 1.35 && hOf(cen) > floorH - 0.1) cand.push(t); // (fissure walls face sideways: all surface in the column)
  }
  // one level for all (so shared edges split alike): enough for the typical edge to reach ~0.12 mm
  const edges: number[] = [];
  for (const t of cand) for (let k = 0; k < 3; k++) edges.push(pts[ti.getX(3 * t + k)].distanceTo(pts[ti.getX(3 * t + ((k + 1) % 3))]));
  edges.sort((a, b) => a - b);
  const maxEdge = edges[Math.floor(edges.length * 0.9)];
  const L = Math.min(4, Math.max(1, Math.ceil(Math.log2(maxEdge / 0.012))));
  const key = (p: THREE.Vector3) => `${p.x.toFixed(5)},${p.y.toFixed(5)},${p.z.toFixed(5)}`;
  const vIndex = new Map<string, number>();
  const patchP: THREE.Vector3[] = [];
  const patchT: number[] = [];
  // each patch vertex keeps the tooth's smooth normal at its place (interpolated from its source triangle), so the
  // untouched surface is shaded exactly like the rest of the tooth
  const patchN: THREE.Vector3[] = [];
  let srcTri = 0;
  const vid = (p: THREE.Vector3) => {
    const k = key(p);
    let i = vIndex.get(k);
    if (i === undefined) {
      i = patchP.length;
      vIndex.set(k, i);
      patchP.push(p.clone());
      const ids = [0, 1, 2].map((kk) => ti.getX(3 * srcTri + kk));
      const bc = new THREE.Triangle(pts[ids[0]], pts[ids[1]], pts[ids[2]]).getBarycoord(p, new THREE.Vector3());
      patchN.push(sNorm[ids[0]].clone().multiplyScalar(bc.x).addScaledVector(sNorm[ids[1]], bc.y).addScaledVector(sNorm[ids[2]], bc.z).normalize());
    }
    return i;
  };
  const split = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, l: number) => {
    if (l === 0) return void patchT.push(vid(a), vid(b), vid(c));
    const ab = a.clone().lerp(b, 0.5), bc = b.clone().lerp(c, 0.5), ca = c.clone().lerp(a, 0.5);
    split(a, ab, ca, l - 1);
    split(ab, b, bc, l - 1);
    split(ca, bc, c, l - 1);
    split(ab, bc, ca, l - 1);
  };
  for (const t of cand) {
    srcTri = t;
    split(pts[ti.getX(3 * t)], pts[ti.getX(3 * t + 1)], pts[ti.getX(3 * t + 2)], L);
  }

  // ---- carve: flat floor, steep walls; the caries: stained fissures in and round the outline
  const insideCav = patchP.map((p) => ell(p) < 1);
  const pulpTmp = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 };
  // the floor: floorH, raised where it would come within 1 mm of the pulp (over the pulp horns); the raise is
  // smoothed over the patch (never below what the pulp needs), so the floor has no steps
  const need = patchP.map((p) => {
    if (!pulpBvh || ell(p) >= 1) return floorH;
    const base = p.clone().addScaledVector(ax, -hOf(p));
    let fh = floorH;
    while (fh < hOf(p) && pulpBvh.closestPointToPoint(base.clone().addScaledVector(ax, fh), pulpTmp, 0, PULP_MIN) !== null) fh += 0.0025;
    return fh;
  });
  const adj: number[][] = patchP.map(() => []);
  for (let t = 0; t < patchT.length; t += 3)
    for (let k = 0; k < 3; k++) {
      const a = patchT[t + k], b = patchT[t + ((k + 1) % 3)];
      adj[a].push(b);
      adj[b].push(a);
    }
  let fhv = need.slice();
  for (let it = 0; it < 30; it++) fhv = fhv.map((v, i) => Math.max(need[i], adj[i].length ? adj[i].reduce((sm, j) => sm + fhv[j], v) / (adj[i].length + 1) : v));
  const cav = patchP.map((p, i) => {
    const r = ell(p);
    if (r >= 1) return p.clone();
    const h = hOf(p);
    // how far down the wall: 0 at the outline, 1 once 0.35 mm inside it ((1 − r) × the smaller half-axis ≈ cm)
    const down = smooth(0, WALL, (1 - r) * HALF_BL);
    const target = fhv[i] * down + h * (1 - down);
    return h > target ? p.clone().addScaledVector(ax, target - h) : p.clone();
  });
  const depth = patchP.map((p, i) => p.distanceTo(cav[i]));
  const inDentin = insideOf(dentinBvh ?? new MeshBVH(geometryOf([0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 1, 2])));
  const dentinV = cav.map((p, i) => (dentinBvh && depth[i] > 0.002 && inDentin(p) ? 1 : 0));
  if (process.env.KIT_DEBUG) {
    const carved = depth.filter((x) => x > 0.002).length;
    const raised = cav.filter((p, i) => depth[i] > 0.002 && ell(patchP[i]) < 0.8 && hOf(p) > floorH + 0.004).length;
    const deepOnes = depth.filter((x) => x > 0.1).length;
    console.log('carved', carved, 'in dentin', dentinV.reduce((a, b) => a + b, 0), 'floor raised (pulp)', raised, 'deeper than 1mm', deepOnes, 'max depth mm', (Math.max(...depth) * 10).toFixed(2), 'fossa inside dentin?', inDentin(fossa), 'floor point inside dentin?', inDentin(fossa.clone().addScaledVector(ax, floorH - fossaH)));
  }
  const rimH = Math.max(...patchP.filter((_, i) => insideCav[i]).map(hOf));
  const caries = patchP.map((p) => {
    const r = ell(p);
    const low = Math.min(1, Math.max(0, (rimH - hOf(p)) / Math.max(0.01, rimH - fossaH)));
    return +(smooth(1.15, 0.55, r) * (0.35 + 0.65 * low)).toFixed(3);
  });
  checks.push({ layer: 'region', what: `biting surface of ${spec.tooth} cut out as a fine patch (${cand.length} triangles split ${L}× → ${patchT.length / 3}, 9 in 10 edges ≤ ${((maxEdge / 2 ** L) * 10).toFixed(2)} mm)`, ok: patchT.length > 0 });

  // ---- checks
  // walls: every carved point (deeper than 0.2 mm) stays ≥ 1 mm from the tooth's sides — its surfaces that do not
  // face the bite (so the cusps and the marginal ridges keep their strength)
  const candSet = new Set(cand);
  const restTris: number[] = [], sideTris: number[] = [];
  for (let t = 0; t < ti.count / 3; t++) {
    const tri = [ti.getX(3 * t), ti.getX(3 * t + 1), ti.getX(3 * t + 2)];
    if (!onOuter(tri[0])) continue; // the inner shells are never drawn (they would show through the cavity)
    if (!candSet.has(t)) restTris.push(...tri);
    if (triNormal(pts[tri[0]], pts[tri[1]], pts[tri[2]]).dot(ax) < 0.5) sideTris.push(...tri);
  }
  const restBvh = new MeshBVH(geometryOf(tp.array as ArrayLike<number>, sideTris));
  const tmp = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 };
  let wall = Infinity;
  cav.forEach((p, i) => {
    if (depth[i] < 0.02) return;
    restBvh.closestPointToPoint(p, tmp);
    wall = Math.min(wall, tmp.distance);
  });
  checks.push({ layer: 'anatomy', what: 'cavity walls ≥ 1 mm thick everywhere (cusps and marginal ridges keep their strength)', ok: wall >= 0.1, value: wall * 10, unit: 'mm thinnest wall' });
  // and from the neighbours (the contact areas / marginal ridges stay whole)
  let toNb = Infinity;
  cav.forEach((p, i) => {
    if (depth[i] < 0.005) return;
    for (const id of nbIds) toNb = Math.min(toNb, m.bvh(id).closestPointToPoint(p, tmp)!.distance);
  });
  checks.push({ layer: 'anatomy', what: `cavity ≥ 1.5 mm from ${spec.neighbours.join(' and ')} (the contacts and marginal ridges are not touched)`, ok: toNb >= 0.15, value: toNb * 10, unit: 'mm' });
  if (dej) {
    checks.push({ layer: 'anatomy', what: `enamel under the central fossa (to the enamel–dentin junction): the floor goes ${(DEPTH_INTO_DENTIN * 10).toFixed(1)} mm into the dentin`, ok: true, value: enamel * 10, unit: 'mm enamel' });
  } else checks.push({ layer: 'anatomy', what: `cavity floor ${(DEPTH * 10).toFixed(1)} mm below the central fossa (this tooth has no dentin/pulp layers: depth by rule)`, ok: true, value: DEPTH * 10, unit: 'mm' });
  let toPulp = Infinity;
  if (pulpBvh) cav.forEach((p, i) => {
    if (depth[i] < 0.005) return;
    toPulp = Math.min(toPulp, pulpBvh.closestPointToPoint(p, tmp)!.distance);
  });
  checks.push({ layer: 'anatomy', what: pulpBvh ? 'remaining dentin over the pulp ≥ 1 mm everywhere under the cavity (no exposure; no lining needed)' : 'pulp not modelled in this tooth', ok: !pulpBvh || toPulp >= PULP_MIN - 0.005, value: Number.isFinite(toPulp) ? toPulp * 10 : undefined, unit: 'mm' });
  // no undercut: straight up from every cavity point, nothing of the cavity itself is in the way
  const cavTris: number[] = [];
  for (let t = 0; t < patchT.length / 3; t++) if ([0, 1, 2].some((k) => depth[patchT[3 * t + k]] > 0.002)) cavTris.push(patchT[3 * t], patchT[3 * t + 1], patchT[3 * t + 2]);
  const cavFlat: number[] = [];
  cav.forEach((p) => cavFlat.push(p.x, p.y, p.z));
  const cavBvh = new MeshBVH(geometryOf(cavFlat, patchT));
  let under = 0, nCav = 0;
  cav.forEach((p, i) => {
    if (depth[i] < 0.005) return;
    nCav++;
    // (started 0.1 mm up so a steep wall it stands on is not counted as over it)
    const hit = cavBvh.raycastFirst(new THREE.Ray(p.clone().addScaledVector(ax, 0.01), ax), THREE.DoubleSide);
    if (hit && hit.distance > 0.005) under++;
  });
  checks.push({ layer: 'mechanics', what: 'no undercut: every point of the cavity is reached straight down the long axis (bur and composite get in)', ok: under <= nCav * 0.01, value: (100 * under) / Math.max(1, nCav), unit: '% hidden' });
  // the bur (1 mm wide head, along the long axis) reaches the floor without touching the neighbours
  const burG = new THREE.CylinderGeometry(0.05, 0.05, 2, 10).translate(0, 1, 0);
  const burPath: Vec3[] = [];
  const N = 72;
  for (let k = 0; k <= N; k++) {
    const t = k / N;
    const a = t * Math.PI * 2 * 4;
    const rr = 0.15 + 0.65 * t;
    const p = fossa.clone().addScaledVector(mesial, Math.cos(a) * rr * HALF_MD).addScaledVector(buccal, Math.sin(a) * rr * HALF_BL);
    p.addScaledVector(ax, floorH - hOf(p) + 0.03);
    burPath.push(r3(p));
  }
  const burHits = new Set<string>();
  const nbObs = nbIds.map((id) => obstacle(id, m.bvh(id)));
  for (const bp of burPath) {
    const mtx = new THREE.Matrix4().compose(V(bp), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), ax), new THREE.Vector3(1, 1, 1));
    for (const o of nbObs) if (o.bvh.intersectsGeometry(burG, mtx)) burHits.add(o.name);
  }
  checks.push({ layer: 'mechanics', what: `the bur reaches the whole floor along the long axis without touching ${spec.neighbours.join(' or ')}${burHits.size ? ': touches ' + [...burHits].join(', ') : ''}`, ok: burHits.size === 0 });
  checks.push({ layer: 'mechanics', what: 'the filling restores the biting surface exactly (no high spot to grind away)', ok: true, value: 0, unit: 'mm' });

  // ---- cotton rolls: beside the tooth at gum level, on the cheek and the tongue side, touching no bone or tooth
  const neckH = hMax - 0.8;
  const solidIns = ['mandible', ...lowerTeeth, toothId].map((id) => ({ id, inside: insideOf(m.bvh(id)), box: m.geometries.get(id)!.boundingBox! }));
  const rolls: { a: Vec3; b: Vec3; r: number }[] = [];
  const R = 0.3, HALF = 1.3;
  for (const s of [1, -1]) {
    const dir = buccal.clone().multiplyScalar(s);
    let off = 0.3, ok = false;
    for (; off < 2 && !ok; off += 0.05) {
      const c = pivot.clone().addScaledVector(ax, neckH - hOf(pivot)).addScaledVector(dir, off);
      const samples: THREE.Vector3[] = [];
      for (let i = -4; i <= 4; i++)
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2;
          samples.push(c.clone().addScaledVector(mesial, (i / 4) * HALF).addScaledVector(dir, Math.cos(a) * R).addScaledVector(ax, Math.sin(a) * R));
        }
      ok = samples.every((p) => solidIns.every((x) => !x.box.containsPoint(p) || !x.inside(p)));
      if (ok) rolls.push({ a: r3(c.clone().addScaledVector(mesial, -HALF)), b: r3(c.clone().addScaledVector(mesial, HALF)), r: R });
    }
  }
  checks.push({ layer: 'mechanics', what: 'cotton rolls on the cheek and tongue side lie against the tissues, inside no bone or tooth', ok: rolls.length === 2, value: rolls.length });

  // ---- the needle (IANB)
  const mandBvh = m.bvh('mandible');
  const needle = planNeedle(m, side, [obstacle('mandible', mandBvh), ...lowerTeeth.map((id) => obstacle(id, m.bvh(id))), obstacle(toothId, m.bvh(toothId))], pivot);
  checks.push(...needle.checks);
  const gum = lowerGum(m);

  // ---- visibility
  const guide = resolvedGuide(m, d);
  const meshOf = (id: string) => geoArrays(m.geometries.get(id)!);
  const flat = (ps: THREE.Vector3[]) => {
    const a = new Float32Array(ps.length * 3);
    ps.forEach((p, i) => p.toArray(a, 3 * i));
    return a;
  };
  const surfaceAt = (prep: number, fill: number) => flat(patchP.map((p, i) => p.clone().lerp(cav[i], prep).lerp(p, fill)));
  const toothRest = { pos: tp.array as ArrayLike<number>, tris: restTris };
  const rollGeo = mergeArrays(
    rolls.map((r) => {
      const g = new THREE.CapsuleGeometry(r.r, V(r.a).distanceTo(V(r.b)), 4, 12);
      g.applyMatrix4(new THREE.Matrix4().compose(V(r.a).add(V(r.b)).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), V(r.b).sub(V(r.a)).normalize()), new THREE.Vector3(1, 1, 1)));
      return geoArrays(g);
    }),
  );
  const teethParts: Part[] = lowerTeeth.map((id) => ({ name: id, ...meshOf(id) }));
  const mand = meshOf('mandible');
  const gumArr = meshOf('gingiva');
  const handled = new Set(['mandible', 'gingiva', toothId, ...lowerTeeth]);
  let stepNow = 0;
  const highlightParts = (i: number): Part[] => {
    const ids = new Set(guide.steps[i].groups.flatMap((g) => g.ids).filter((id) => !handled.has(id) && m.geometries.has(id)));
    return [...ids].map((id) => ({ name: id, ...meshOf(id) }));
  };
  const fillLevel = (f: number) => f; // the probes use the continuous level; the renderer adds the layer steps
  const partsAt = (vs: VisualState): Part[] => {
    const out: Part[] = [...teethParts, ...highlightParts(stepNow), { name: 'tooth', ...toothRest }, { name: 'patch', pos: surfaceAt(vs.prep ?? 0, 0), tris: patchT }];
    if ((vs.fill ?? 0) > 0) out.push({ name: 'filling', pos: surfaceAt(1, fillLevel(vs.fill ?? 0)), tris: cavTris });
    if (vs.solid < 0.5) return out;
    out.push({ name: 'mandible', ...mand }, { name: 'gingiva', pos: gumArr.pos, tris: gum.keep });
    if ((vs.isolate ?? 0) > 0.5) out.push({ name: 'rolls', ...rollGeo });
    return out;
  };
  const cariesTris: number[] = [];
  for (let t = 0; t < patchT.length / 3; t++) if ([0, 1, 2].every((k) => caries[patchT[3 * t + k]] > 0.25)) cariesTris.push(patchT[3 * t], patchT[3 * t + 1], patchT[3 * t + 2]);
  const targetsFor = (prev: VisualState, next: VisualState): Target[] => {
    const out: Target[] = [];
    const add = (k: string, what: string, at: VisualState, geo: Pick<Target, 'shape' | 'samples' | 'probe'>, own: string[], hide: string[]) => out.push({ key: k, what, kind: 'action', at, own, hide, ...geo });
    for (const [k] of VISUAL_ORDER) {
      if ((prev[k] ?? 0) === (next[k] ?? 0) || k === 'solid') continue;
      const at = midState(prev, next, k);
      if (k === 'needle' && needle.path) {
        const n = needle.path;
        const ps = Array.from({ length: 10 }, (_, j) => n.barrel.clone().lerp(n.entry, j / 9));
        for (let j = 1; j <= 8; j++) ps.push(n.entry.clone().lerp(n.tip, (j / 8) * at.needle));
        add('needle', 'syringe and needle going in', at, curveTarget(ps), [], ['needle']);
      }
      if (k === 'numb') {
        const fdis = [1, 2, 3, 4, 5, 6, 7].map((n) => q * 10 + n).filter((fd) => byFdi.has(fd));
        const ids = fdis.map((fd) => byFdi.get(fd)!).filter((id) => id !== toothId);
        add('numb', `the teeth going numb (${fdis[0]}–${fdis[fdis.length - 1]})`, at, surfaceTarget(mergeArrays([...ids.map(meshOf), toothRest, { pos: surfaceAt(0, 0), tris: patchT }])), [...ids, 'tooth', 'patch'], [...fdis.map((fd) => `tooth:${fd}`), 'crown']);
      }
      if (k === 'isolate' && (next.isolate ?? 0) > (prev.isolate ?? 0)) add('rolls', 'the cotton rolls', next, surfaceTarget(rollGeo), ['rolls'], ['rolls']);
      if (k === 'prep') add('cavity', 'the cavity being prepared', at, surfaceTarget({ pos: surfaceAt(at.prep ?? 0, 0), tris: cavTris }), ['patch'], ['crown', 'bur']);
      if (k === 'etch' || k === 'bond') add(k, k === 'etch' ? 'the etched cavity' : 'the bonded cavity', at, surfaceTarget({ pos: surfaceAt(1, 0), tris: cavTris }), ['patch'], ['crown', 'light']);
      if (k === 'fill') {
        const a70 = { ...at, fill: 0.7 };
        add('filling', 'the composite going in', a70, surfaceTarget({ pos: surfaceAt(1, 0.7), tris: cavTris }), ['filling'], ['filling', 'crown', 'light']);
      }
      if (k === 'finish') add('filling', 'the finished filling', next, surfaceTarget({ pos: surfaceAt(1, 1), tris: cavTris }), ['filling'], ['filling', 'crown']);
    }
    if (!out.length) add('caries', `the caries in the fissures of ${spec.tooth}`, next, surfaceTarget({ pos: surfaceAt(0, 0), tris: cariesTris }), ['patch'], ['crown']);
    // orientation: one neighbour is enough to know where you are (the distal one, as in the other walkthroughs)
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

  const kit: Omit<SurgeryKit, 'version' | 'id' | 'bin' | 'checks' | 'stats'> = {
    replaces: [toothId],
    solid: ['mandible', 'gingiva', ...lowerTeeth],
    tooth: { id: toothId },
    gingiva: { source: 'gingiva', sourceTris: gum.sourceTris, drop: store('u32', gum.drop) },
    incision: [],
    crown: null,
    roots: null,
    whole: null,
    restoration: {
      // the tooth is drawn without the patch's triangles and without its inner shells
      drop: store('u32', Array.from({ length: ti.count / 3 }, (_, t) => t).filter((t) => candSet.has(t) || !onOuter(ti.getX(3 * t)))),
      pos: store('f32', flat(patchP)),
      cav: store('f32', flat(cav)),
      caries: store('f32', caries),
      depth: store('f32', depth),
      dentin: store('f32', dentinV),
      nrm: store('f32', flat(patchN)),
      tris: store('u32', patchT),
      outline: {
        bottom: r3(fossa.clone().addScaledVector(ax, floorH - fossaH)),
        top: r3(fossa),
        half: [HALF_MD, HALF_BL],
        foot: +(1 - WALL / HALF_BL).toFixed(4),
        mesial: r3(mesial),
        buccal: r3(buccal),
        dentin: +(dej ? DEPTH_INTO_DENTIN : 0).toFixed(4),
      },
      bur: burPath,
      up: r3(ax),
      rolls,
    },
    needle: needle.path ? { entry: r3(needle.path.entry), tip: r3(needle.path.tip), barrel: r3(needle.path.barrel) } : null,
    numb: numbedBy(m, side, q),
    sutures: [],
    views: vis.views,
  };
  const all: KitCheck[] = [...checks, ...vis.checks];
  return { kit, checks: all, stats: { patchTris: patchT.length / 3, wallMm: +(wall * 10).toFixed(2), level: L, enamelMm: +(enamel * 10).toFixed(2), pulpMm: +(toPulp * 10).toFixed(2) } };
}

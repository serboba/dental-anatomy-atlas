// Measure a surgery's 3D kit on the atlas model (see src/surgery/kit.ts) and check it against the anatomy.
//   npm run surgery -- kit <id>     → public/models/surgery/<id>.json
//
// Lower molar, buccal approach (third molar): a triangular mucoperiosteal flap — distal incision on the crest
// that turns buccally behind the tooth (keeps away from the lingual nerve), sulcular around the second molar,
// vertical release at its mesial — lying on the bone 1.2 mm thick; a buccal bone window over the crown (the
// lingual plate is kept); the tooth sectioned at the crown–root junction; crown then roots delivered.
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { toothFrame, type Vec3 } from '../../src/anatomy/frame.ts';
import type { SurgeryKit } from '../../src/surgery/kit.ts';
import { Model, ROOT } from '../scene/model.ts';

const V = (a: number[] | Vec3) => new THREE.Vector3(a[0], a[1], a[2]);
const r3 = (v: THREE.Vector3): Vec3 => [+v.x.toFixed(4), +v.y.toFixed(4), +v.z.toFixed(4)];

export interface KitReport {
  kit: SurgeryKit;
  facts: { what: string; mm: number; ok: boolean }[];
}

export function lowerMolarBuccalKit(m: Model, id: string, fdi: number, neighbourFdi: number): KitReport {
  const centres = m.toothCentres();
  const byFdi = new Map(m.structures.filter((s) => s.fdi).map((s) => [s.fdi!, s.id]));
  const toothId = byFdi.get(fdi)!;
  const nbId = byFdi.get(neighbourFdi)!;
  const side = fdi >= 30 && fdi < 40 ? 'left' : 'right';
  const f = toothFrame(fdi, centres)!;
  const M = V(f.mesial), B = V(f.buccal), O = new THREE.Vector3(0, 1, 0);
  const tg = m.geometries.get(toothId)!;
  const c = tg.boundingBox!.getCenter(new THREE.Vector3());
  const pts = (g: THREE.BufferGeometry) => {
    const p = g.getAttribute('position');
    return Array.from({ length: p.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(p, i));
  };
  const tv = pts(tg);
  const nv = pts(m.geometries.get(nbId)!);
  const along = (vs: THREE.Vector3[], d: THREE.Vector3) => vs.map((v) => v.clone().sub(c).dot(d));
  const mand = m.bvh('mandible');
  const toothB = m.bvh(toothId);
  const nbB = m.bvh(nbId);

  // ---- the flap is cut out of the model's gingiva: buccal of the crest from just behind the tooth to the
  //      mesial of the neighbour's crown; behind the tooth the cut turns buccally (away from the lingual nerve)
  const ging = m.geometries.get('gingiva')!;
  const gp = ging.getAttribute('position');
  const gi = ging.getIndex()!;
  const gv = (k: number) => new THREE.Vector3().fromBufferAttribute(gp, k);
  const loc = (p: THREE.Vector3) => ({ u: p.clone().sub(c).dot(M), w: p.clone().sub(c).dot(B), y: p.y });
  const uTooth = Math.min(...along(tv, M));
  // the neighbour's crown (top 40 % of its height) gives the mesial end of the flap
  const nTop = Math.max(...nv.map((p) => p.y)), nBot = Math.min(...nv.map((p) => p.y));
  const nCrown = nv.filter((p) => p.y > nBot + 0.6 * (nTop - nBot));
  // the neighbour's neck (cervical band): its distal and mesial line angles bound the sulcular incision
  const nNeck = nv.filter((p) => p.y > nTop - 1.0 && p.y < nTop - 0.45);
  const uNeck0 = Math.min(...along(nNeck, M));
  const uRel = Math.max(...along(nNeck, M)) - 0.05;
  const uD = uTooth - 0.55;
  // crest line: in each slice along the arch, where the gingiva is highest
  const SL = 0.1;
  const crest = new Map<number, number>();
  const tris: { k: number; cen: THREE.Vector3 }[] = [];
  for (let t = 0; t < gi.count / 3; t++) {
    const cen = gv(gi.getX(3 * t)).add(gv(gi.getX(3 * t + 1))).add(gv(gi.getX(3 * t + 2))).divideScalar(3);
    tris.push({ k: t, cen });
  }
  const near = tris.filter(({ cen }) => cen.distanceTo(c) < 3 && (cen.x - c.x) * Math.sign(c.x) > -1.5 && cen.y < nTop + 0.1);
  // crest line w(u): beside the neighbour, the middle of its crown (the flap edge runs in its buccal sulcus);
  // over the tooth, the highest gingiva near the tooth's centre line
  const nCu = along(nCrown, M), nCw = along(nCrown, B);
  const uN0 = Math.min(...nCu), uN1 = Math.max(...nCu);
  const crestY = new Map<number, number>();
  for (const { cen } of near) {
    const l = loc(cen);
    if (Math.abs(l.w) > 0.6) continue;
    const key = Math.round(l.u / SL);
    if (cen.y > (crestY.get(key) ?? -Infinity)) {
      crestY.set(key, cen.y);
      crest.set(key, l.w);
    }
  }
  const crestW = (u: number) => {
    if (u >= uN0 && u <= uN1) {
      const ws = nCw.filter((_, i) => Math.abs(nCu[i] - u) < 0.12);
      if (ws.length) return ws.reduce((x, y) => x + y, 0) / ws.length;
    }
    let k = Math.round(u / SL);
    for (let d = 0; d < 20; d++) {
      if (crest.has(k + d)) return crest.get(k + d)!;
      if (crest.has(k - d)) return crest.get(k - d)!;
    }
    return 0;
  };
  // the flap's base: about 9 mm below the neighbour's neck (the vestibule)
  const yBase = nTop - 0.75 - 0.9;
  const tmpS = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 };
  const inFlap = (p: THREE.Vector3) => {
    const l = loc(p);
    if (l.u < uD || l.u > uRel || p.y < yBase || p.y > nTop - 0.05) return false; // lower gingiva only
    if (l.u > uNeck0) {
      // beside the neighbour: the gingiva on its buccal side (seen from the tooth, the tissue lies buccally)
      nbB.closestPointToPoint(p, tmpS);
      const d = p.clone().sub(tmpS.point);
      return d.dot(B) > 0.6 * d.length();
    }
    const turn = l.u < uTooth ? (uTooth - l.u) * 0.55 : 0; // distal incision turns buccally
    return l.w > crestW(l.u) + 0.02 + turn;
  };
  const sel = new Set(near.filter(({ cen }) => inFlap(cen)).map((x) => x.k));
  // the incision follows the flap's free edge: its top edge slice by slice (crest, then the sulcus of the
  // neighbour), then its mesial edge down to the base (vertical release)
  const tmpN = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 };
  const fverts = [...sel].flatMap((t) => [0, 1, 2].map((i) => gv(gi.getX(3 * t + i))));
  const fl = fverts.map(loc);
  const uMin = Math.min(...fl.map((l) => l.u)), uMax = Math.max(...fl.map((l) => l.u));
  // in the neighbour's sulcus: the flap vertices touching the tooth; elsewhere the highest in each slice
  const dN = fverts.map((p) => (nbB.closestPointToPoint(p, tmpS), tmpS.distance));
  const topEdge: THREE.Vector3[] = [];
  for (let u = uMin; u <= uMax; u += 0.05) {
    let best = -1;
    fl.forEach((l, i) => {
      if (Math.abs(l.u - u) >= 0.05) return;
      if (l.u > uNeck0 && dN[i] > 0.08) return;
      if (best < 0 || l.y > fl[best].y) best = i;
    });
    if (best >= 0) topEdge.push(fverts[best]);
  }
  const yTop = topEdge.length ? topEdge[topEdge.length - 1].y : nTop;
  const yMin = Math.min(...fl.map((l) => l.y));
  const release: THREE.Vector3[] = [];
  for (let y = yTop - 0.05; y > yMin + 0.12; y -= 0.05) {
    let best = -1;
    fl.forEach((l, i) => {
      if (Math.abs(l.y - y) < 0.05 && (best < 0 || l.u > fl[best].u)) best = i;
    });
    if (best >= 0) release.push(fverts[best]);
  }
  // behind the gingiva (the model's gingiva stops at the tooth): the distal incision continues on the bone,
  // turning buccally up the external oblique ridge
  const first = topEdge[0];
  const fw = loc(first).w;
  const distal: THREE.Vector3[] = [];
  for (let u = uD; u < loc(first).u - 0.04; u += 0.05) {
    const q = c.clone().addScaledVector(M, u).addScaledVector(B, fw + (loc(first).u - u) * 0.55).setY(first.y + 0.5);
    const h = mand.raycastFirst(new THREE.Ray(q, new THREE.Vector3(0, -1, 0)), THREE.DoubleSide);
    if (h && Math.abs(h.point.y - first.y) < 0.5) distal.push(h.point.clone());
  }
  // a clean surgical line through designed control points: distal (on the bone, turning buccally) → crest over the
  // tooth → buccal sulcus of the neighbour (its buccal-most neck points) → vertical release down and mesially
  const gB = m.bvh('gingiva');
  const snap = (q: THREE.Vector3) => {
    const t1 = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 };
    const t2 = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 };
    gB.closestPointToPoint(q, t1);
    mand.closestPointToPoint(q, t2);
    return (t1.distance <= t2.distance ? t1.point : t2.point).clone();
  };
  const neck = nv.filter((p) => p.y > nTop - 0.95 && p.y < nTop - 0.5);
  const sulc: THREE.Vector3[] = [];
  for (let u = uNeck0 + 0.08; u <= uRel; u += 0.15) {
    const bin = neck.filter((p) => Math.abs(loc(p).u - u) < 0.08);
    if (!bin.length) continue;
    sulc.push(bin.reduce((b2, p) => (loc(p).w > loc(b2).w ? p : b2)).clone().addScaledVector(B, 0.04));
  }
  const crest38 = topEdge.filter((p) => loc(p).u < uNeck0 - 0.05);
  const crestPts = crest38.length > 2 ? [crest38[0], crest38[crest38.length >> 1], crest38[crest38.length - 1]] : crest38;
  const sEnd = sulc[sulc.length - 1] ?? topEdge[topEdge.length - 1];
  const releasePts = [1, 2, 3, 4, 5].map((k) => snap(sEnd.clone().addScaledVector(O, -0.13 * k).addScaledVector(M, 0.03 * k).addScaledVector(B, 0.03 * k)));
  const ctrl = [...(distal.length ? [distal[0], distal[distal.length >> 1]] : []), ...crestPts, ...sulc, ...releasePts];
  const curve = new THREE.CatmullRomCurve3(ctrl, false, 'centripetal');
  const path = curve.getSpacedPoints(90).map((q, k, arr) => (k > arr.length * 0.15 ? snap(q) : q));
  if (process.env.KIT_DEBUG) { const ln = m.bvh(`lingual_nerve_${side}`); const t = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 }; path.forEach((p, k) => { if (k % 3) return; ln.closestPointToPoint(p, t); const l = loc(p); console.log(k, 'u', l.u.toFixed(2), 'w', l.w.toFixed(2), 'y', l.y.toFixed(2), 'LN mm', (t.distance * 10).toFixed(1)); }); console.log({ uTooth, uRel, uD, distal: distal.length, top: topEdge.length, rel: release.length }); }
  // smooth + lift a little off the surface
  const inc: THREE.Vector3[] = [];
  const nrm: THREE.Vector3[] = [];
  for (let k = 0; k < path.length; k++) {
    const win = path.slice(Math.max(0, k - 1), k + 2);
    const p = win.reduce((acc, q) => acc.add(q.clone()), new THREE.Vector3()).divideScalar(win.length);
    mand.closestPointToPoint(p, tmpN);
    const n = p.clone().sub(tmpN.point).normalize();
    inc.push(p.clone().addScaledVector(n, 0.015));
    nrm.push(n);
  }
  // the flap is the gingiva itself: every gingiva vertex in the flap region turns about the base when the flap
  // is raised (bend 0 at the base → 1 at the incision); triangles that straddle the incision tear open there
  const flapTris = [...sel].sort((x, y) => x - y);
  const yTopF = Math.max(...fl.map((l) => l.y));
  const vIdx: number[] = [];
  for (let k = 0; k < gp.count; k++) {
    const p = gv(k);
    if (p.distanceTo(c) < 3.2 && inFlap(p)) vIdx.push(k);
  }
  const fv = vIdx.map(gv);
  const yLo = Math.min(...fv.map((p) => p.y));
  // the flap moves almost as one piece; only its lowest part (near the base) bends
  const bend = fv.map((p) => {
    const h = Math.min(1, Math.max(0, (p.y - yLo) / (yTopF - yLo) / 0.45));
    return +(h * h * (3 - 2 * h)).toFixed(3);
  });
  const lowS = fv.filter((p) => p.y < yLo + 0.15);
  const h0 = lowS.reduce((b2, p) => (loc(p).u < loc(b2).u ? p : b2));
  const h1 = lowS.reduce((b2, p) => (loc(p).u > loc(b2).u ? p : b2));
  const hinge: [Vec3, Vec3] = [r3(h0), r3(h1)];
  const axis = h1.clone().sub(h0).normalize();
  const topP = fv.reduce((b2, p) => (p.y > b2.y ? p : b2));
  const test = topP.clone().sub(h0).applyAxisAngle(axis, 0.2).add(h0);
  const angle = test.clone().sub(topP).dot(B) > 0 ? 40 : -40;

  // ---- tooth: crown/root split along its long axis
  const ax = m.longAxis(toothId);
  const proj = along(tv, ax);
  const lo = Math.min(...proj), hi = Math.max(...proj);
  // which end is the crown? the wider end
  const width = (sel: (x: number) => boolean) => {
    const vs = tv.filter((_, i) => sel(proj[i]));
    const b = new THREE.Box3().setFromPoints(vs);
    return b.getSize(new THREE.Vector3()).length();
  };
  const crownUp = width((x) => x > lo + 0.7 * (hi - lo)) >= width((x) => x < lo + 0.3 * (hi - lo));
  const cAxis = crownUp ? ax.clone() : ax.clone().negate();
  const p2 = along(tv, cAxis);
  const lo2 = Math.min(...p2), hi2 = Math.max(...p2);
  const sectionAt = lo2 + 0.55 * (hi2 - lo2);
  const sectionPoint = c.clone().addScaledVector(cAxis, sectionAt);
  const crownPts = tv.filter((_, i) => p2[i] > sectionAt);
  const crownC = new THREE.Box3().setFromPoints(crownPts).getCenter(new THREE.Vector3());

  // ---- bone window: buccal and occlusal of the crown, keeps the lingual plate
  const wc = crownC.clone().addScaledVector(B, 0.3).addScaledVector(O, 0.1).addScaledVector(M, -0.1);
  const radii: Vec3 = [0.72, 0.55, 0.5]; // along M, O, B
  const inWin = (v: THREE.Vector3) => {
    const d = v.clone().sub(wc);
    return (d.dot(M) / radii[0]) ** 2 + (d.dot(O) / radii[1]) ** 2 + (d.dot(B) / radii[2]) ** 2 < 1;
  };

  // ---- delivery: crown out buccally/occlusally and back (from under the neighbour), roots along the axis then out
  const out = O.clone().multiplyScalar(1.4).addScaledVector(B, 0.9);
  const crownPath = [new THREE.Vector3(), M.clone().multiplyScalar(-0.15).addScaledVector(O, 0.25).addScaledVector(B, 0.35), out.clone().addScaledVector(M, -0.2)];
  const rootsPath = [new THREE.Vector3(), cAxis.clone().multiplyScalar(0.35), cAxis.clone().multiplyScalar(0.45).addScaledVector(O, 0.35).addScaledVector(B, 0.35), out.clone()];

  // ---- sutures: every ~4 mm along the incision, not in the sulcus of the neighbour
  const sut: SurgeryKit['sutures'] = [];
  let acc = 0.2;
  for (let k = 1; k < inc.length; k++) {
    const seg = inc[k].distanceTo(inc[k - 1]);
    acc += seg;
    if (acc < 0.4) continue;
    const t = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 };
    nbB.closestPointToPoint(inc[k], t);
    if (t.distance < 0.2) continue;
    acc = 0;
    sut.push({ p: r3(inc[k]), n: r3(nrm[k]), t: r3(inc[k].clone().sub(inc[k - 1]).normalize()) });
  }

  // ---- facts the pictures rely on
  const dmin = (id2: string, vs: THREE.Vector3[]) => {
    const b = m.bvh(id2);
    let d = Infinity;
    const t = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 };
    for (const v of vs) {
      b.closestPointToPoint(v, t, 0, d);
      d = Math.min(d, t.distance);
    }
    return d * 10;
  };
  const lingualNerve = `lingual_nerve_${side}`;
  const mandV = pts(m.geometries.get('mandible')!).filter((v) => v.distanceTo(c) < 2);
  const lingualPlateCut = mandV.filter((v) => inWin(v) && v.clone().sub(c).dot(B) < -0.25).length;
  const winPts = mandV.filter(inWin);
  const facts = [
    { what: 'incision ↔ lingual nerve (distal incision kept buccal)', mm: dmin(lingualNerve, inc), ok: true },
    { what: 'bone window ↔ lingual nerve', mm: winPts.length ? dmin(lingualNerve, winPts) : 99, ok: true },
    { what: 'bone window ↔ inferior alveolar nerve', mm: winPts.length ? dmin(`inferior_alveolar_nerve_${side}`, winPts) : 99, ok: true },
    { what: 'lingual plate vertices removed (must be 0)', mm: lingualPlateCut, ok: lingualPlateCut === 0 },
  ];
  facts[0].ok = facts[0].mm >= 3;
  facts[1].ok = facts[1].mm >= 2;
  facts[2].ok = facts[2].mm >= 1;

  return {
    kit: {
      id,
      replaces: [toothId],
      solid: ['mandible', 'gingiva', ...m.structures.filter((s) => s.fdi && s.fdi >= 31 && s.fdi <= 48 && s.id !== toothId).map((s) => s.id)],
      tooth: { id: toothId, axis: r3(cAxis) },
      flap: { source: 'gingiva', sourceTris: gi.count / 3, sourcePlane: occlusalPlane(m), tris: flapTris, verts: vIdx, bend, hinge, angle },
      incision: inc.map(r3),
      window: { bone: 'mandible', centre: r3(wc), axes: [r3(M), r3(O), r3(B)], radii },
      section: { point: r3(sectionPoint), normal: r3(cAxis) },
      deliver: { crown: crownPath.map(r3), roots: rootsPath.map(r3) },
      sutures: sut,
    },
    facts,
  };
}

/** Plane y = a·x + b·z + d through the tops of the lower teeth (least squares): the occlusal plane. */
function occlusalPlane(m: Model): [number, number, number] {
  const tops = m.structures
    .filter((s) => s.fdi && s.fdi >= 31 && s.fdi <= 48 && s.fdi % 10 !== 8)
    .map((s) => m.geometries.get(s.id)!.boundingBox!)
    .map((b) => [(b.min.x + b.max.x) / 2, b.max.y, (b.min.z + b.max.z) / 2]);
  // normal equations for [a, b, d]
  const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], r = [0, 0, 0];
  for (const [x, y, z] of tops) {
    const row = [x, z, 1];
    for (let i = 0; i < 3; i++) {
      r[i] += row[i] * y;
      for (let j = 0; j < 3; j++) A[i][j] += row[i] * row[j];
    }
  }
  const M3 = new THREE.Matrix3().set(A[0][0], A[0][1], A[0][2], A[1][0], A[1][1], A[1][2], A[2][0], A[2][1], A[2][2]).invert();
  const sol = new THREE.Vector3(...r).applyMatrix3(M3);
  return [+sol.x.toFixed(4), +sol.y.toFixed(4), +sol.z.toFixed(4)];
}

export async function buildKit(id: string): Promise<KitReport> {
  const m = await Model.load();
  if (id !== 'third-molar') throw new Error(`no kit builder for ${id}`);
  const rep = lowerMolarBuccalKit(m, id, 38, 37);
  const dir = path.join(ROOT, 'public/models/surgery');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${id}.json`), JSON.stringify(rep.kit));
  return rep;
}

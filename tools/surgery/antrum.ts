// Caldwell-Luc: the maxillary sinus opened through its front wall (the canine fossa), measured and checked on the
// atlas model. The model has no sinus: it is derived from the maxilla (sinus.ts) and marked schematic.
//
// Built and checked:
//   - the sinus: volume and size within the adult range
//   - the tissue over the front of the maxilla (mucoperiosteum): a shell on the bone from the attached gum up to
//     above the infra-orbital foramen; the incision runs in the vestibule above the attached gum, from the canine to
//     the first molar; the flap (above the incision) is lifted up to the foramen and turned outwards (checked: it
//     enters no bone or tooth, and uncovers the window)
//   - the bony window: the largest ellipse in the canine fossa that opens into the sinus through ≤ 3 mm of bone, keeps
//     ≥ 2 mm from every root, ≥ 4 mm from the infra-orbital foramen, and lies ≥ 3 mm above the incision (the suture
//     line rests on sound bone)
//   - the root tip (apical part of 26's palatal root) on the sinus floor above the socket, inside the sinus; its way
//     out through the window stays inside the sinus, and it fits through the window
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { toothFrame, type Vec3 } from '../../src/anatomy/frame.ts';
import { VISUAL_ORDER, midState, type BinRef, type KitCheck, type SurgeryKit, type VisualState } from '../../src/surgery/kit.ts';
import type { SurgeryDef } from '../../src/surgery/types.ts';
import type { Model } from '../scene/model.ts';
import { mergeArrays } from './common.ts';
import type { Check } from './field.ts';
import { geometryOf, insideOf } from './mechanics.ts';
import { deriveSinus } from './sinus.ts';
import { curveTarget, geoArrays, planViews, resolvedGuide, surfaceTarget, type Part, type Target } from './views.ts';
import { flapPoint } from './visibility.ts';

const r3 = (v: THREE.Vector3): Vec3 => [+v.x.toFixed(4), +v.y.toFixed(4), +v.z.toFixed(4)];
const V = (a: readonly number[] | ArrayLike<number>, i = 0) => new THREE.Vector3(a[i], a[i + 1], a[i + 2]);
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const WALL = 0.1; // sinus: bony wall kept to the maxilla's surface (cm)
const TISSUE = 0.13; // mucoperiosteum thickness (cm)
const INC_ABOVE_GUM = 0.35; // incision above the attached gum (cm)
const ROOT_CLEAR = 0.2; // window ≥ 2 mm from every root
const FORAMEN_CLEAR = 0.4; // window ≥ 4 mm from the infra-orbital foramen
const SUTURE_BONE = 0.3; // window ≥ 3 mm above the incision
const MAX_BONE = 0.3; // the window opens the sinus through ≤ 3 mm of bone

export function buildAntrum(m: Model, d: SurgeryDef, store: (type: 'f32' | 'u32', data: ArrayLike<number>) => BinRef) {
  const spec = d.antrum!;
  const checks: Check[] = [];
  const byFdi = new Map(m.structures.filter((s) => s.fdi).map((s) => [s.fdi!, s.id]));
  const toothId = byFdi.get(spec.tooth)!;
  const side = m.byId.get(toothId)!.side as 'left' | 'right';
  const q = Math.floor(spec.tooth / 10);
  const maxId = `maxilla_${side}`, zygId = `zygomatic_bone_${side}`;
  const upperTeeth = m.structures.filter((s) => s.fdi && Math.floor(s.fdi / 10) === q && s.id !== toothId).map((s) => s.id);
  const guardIds = spec.teeth.map((n) => byFdi.get(n)!).filter(Boolean);
  const centres = m.toothCentres();
  const foramen = V(m.landmarks.find((l) => l.id === `lm_infra_orbital_foramen_${side}`)!.position);
  const ionId = `infra_orbital_nerve_${side}`;

  // ---- the sinus
  const f24 = toothFrame(q * 10 + 4, centres)!;
  const front = { point: V(centres[q * 10 + 3]).lerp(V(centres[q * 10 + 4]), 0.5), normal: V(f24.mesial).setY(0).normalize() };
  const sinus = deriveSinus(m, { side, wall: WALL, front });
  const inSinus = (p: THREE.Vector3) => sinus.inside(p);
  checks.push({ layer: 'anatomy', what: `maxillary sinus (derived, schematic): volume within the adult range (5–30 ml; often 10–20)`, ok: sinus.volume >= 5 && sinus.volume <= 30, value: sinus.volume, unit: 'ml' });
  checks.push({ layer: 'anatomy', what: `maxillary sinus: ${(sinus.size.height * 10).toFixed(0)} mm high, ${(sinus.size.length * 10).toFixed(0)} mm long (front to back) — adult about 25–45 / 30–45 mm`, ok: sinus.size.height >= 2.5 && sinus.size.height <= 4.5 && sinus.size.length >= 3 && sinus.size.length <= 4.5, value: sinus.size.height * 10, unit: 'mm high' });

  // ---- the arch: a curve along the buccal side of the teeth from in front of the canine to the second molar
  const fd = [3, 4, 5, 6, 7].map((n) => q * 10 + n);
  const ctr = fd.map((n) => V(centres[n]).setY(0));
  const bucc = fd.map((n) => V(toothFrame(n, centres)!.buccal).setY(0).normalize());
  const pts = [ctr[0].clone().lerp(ctr[1], -0.45), ...ctr];
  const bds = [bucc[0], ...bucc];
  const seg = pts.slice(1).map((p, i) => p.distanceTo(pts[i]));
  const total = seg.reduce((a, b) => a + b, 0);
  const archAt = (u: number) => {
    let s = u * total;
    for (let i = 0; i < seg.length; i++) {
      if (s <= seg[i] || i === seg.length - 1) {
        const t = Math.min(1, s / seg[i]);
        return { p: pts[i].clone().lerp(pts[i + 1], t), b: bds[i].clone().lerp(bds[i + 1], t).normalize() };
      }
      s -= seg[i];
    }
    throw new Error('arch');
  };
  const uOfTooth = (n: number) => {
    const c = V(centres[n]).setY(0);
    let best = 0, bd = Infinity;
    for (let k = 0; k <= 400; k++) {
      const dd = archAt(k / 400).p.distanceTo(c);
      if (dd < bd) [best, bd] = [k / 400, dd];
    }
    return best;
  };

  // what the tissue lies on: first hit from the cheek side
  const boneBvh = m.bvh(maxId), zygBvh = m.bvh(zygId), gumBvh = m.bvh('gingiva');
  const teethBvh = upperTeeth.map((id) => m.bvh(id));
  const surfaceHit = (u: number, y: number) => {
    const a = archAt(u);
    const ray = new THREE.Ray(a.p.clone().addScaledVector(a.b, 2.5).setY(y), a.b.clone().negate());
    let best: { point: THREE.Vector3; n: THREE.Vector3; what: string; dist: number } | null = null;
    const test = (bvh: MeshBVH, what: string) => {
      const h = bvh.raycastFirst(ray, THREE.DoubleSide);
      if (h && (!best || h.distance < best.dist)) {
        const n = h.face!.normal.clone();
        if (n.dot(ray.direction) > 0) n.negate();
        best = { point: h.point.clone(), n, what, dist: h.distance };
      }
    };
    test(boneBvh, 'bone');
    test(zygBvh, 'zyg');
    test(gumBvh, 'gum');
    teethBvh.forEach((b) => test(b, 'tooth'));
    return best as { point: THREE.Vector3; n: THREE.Vector3; what: string; dist: number } | null;
  };

  // ---- the shell: grid over u (along the arch) × height, from just under the gum's top edge to above the foramen
  const U0 = Math.max(0, uOfTooth(q * 10 + 3) - 0.03), U1 = Math.min(1, uOfTooth(q * 10 + 6) + 0.13), NU = 56; // to just past the incision's back end (further back the shell would lie on the curve of the tuberosity)
  const yTop = foramen.y + 0.45;
  const gumTop: number[] = [];
  for (let i = 0; i <= NU; i++) {
    const u = U0 + ((U1 - U0) * i) / NU;
    let top = 0.4;
    for (let y = 0.4; y < foramen.y; y += 0.01) {
      const h = surfaceHit(u, y);
      if (h && (h.what === 'gum' || h.what === 'tooth')) top = y;
    }
    gumTop.push(top);
  }
  // smooth the gum line a little
  for (let it = 0; it < 3; it++) for (let i = 1; i < NU; i++) gumTop[i] = (gumTop[i - 1] + 2 * gumTop[i] + gumTop[i + 1]) / 4;
  const uInc0 = uOfTooth(q * 10 + 3) - 0.015, uInc1 = Math.min(1, uOfTooth(q * 10 + 6) + 0.04);
  const incY = (i: number) => gumTop[i] + INC_ABOVE_GUM;
  // rows: NB below the incision, NA above (up to the top); the incision row is duplicated inside the cut
  const NB = 8, NA = 40;
  const rowsY = (i: number) => {
    const y0 = gumTop[i] - 0.05, yi = incY(i);
    return [...Array.from({ length: NB }, (_, j) => y0 + ((yi - y0) * j) / NB), ...Array.from({ length: NA + 1 }, (_, j) => yi + ((yTop - yi) * j) / NA)];
  };
  const NR = NB + NA + 1;
  const base: THREE.Vector3[][] = [], nrm: THREE.Vector3[][] = [], kind: string[][] = [];
  for (let i = 0; i <= NU; i++) {
    const u = U0 + ((U1 - U0) * i) / NU;
    base.push([]);
    nrm.push([]);
    kind.push([]);
    for (const y of rowsY(i)) {
      const h = surfaceHit(u, y);
      if (!h) throw new Error(`no surface at u=${u.toFixed(2)} y=${y.toFixed(2)}`);
      base[i].push(h.point);
      nrm[i].push(h.n);
      kind[i].push(h.what);
    }
  }
  // smooth the surface over the grid: the zygomatic bone's coarse facets would make the shell step (the lift below
  // puts any point that sinks into the bone back on its surface)
  for (let it = 0; it < 6; it++) {
    const c = base.map((col) => col.map((p) => p.clone()));
    for (let i = 1; i < NU; i++)
      for (let j = 1; j < NR - 1; j++) {
        if (j === NB) continue; // the incision row stays where it was measured
        base[i][j] = c[i - 1][j].clone().add(c[i + 1][j]).add(c[i][j - 1]).add(c[i][j + 1]).add(c[i][j].clone().multiplyScalar(4)).multiplyScalar(1 / 8);
      }
    for (const i of [0, NU]) for (let j = 1; j < NR - 1; j++) if (j !== NB) base[i][j] = c[i][j - 1].clone().add(c[i][j + 1]).add(c[i][j].clone().multiplyScalar(2)).multiplyScalar(0.25);
  }
  // smooth normals over the grid
  for (let it = 0; it < 4; it++) {
    const nn = nrm.map((col) => col.map((n) => n.clone()));
    for (let i = 0; i <= NU; i++)
      for (let j = 0; j < NR; j++) {
        const s = nrm[i][j].clone();
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const ii = i + di, jj = j + dj;
          if (ii >= 0 && jj >= 0 && ii <= NU && jj < NR) s.add(nrm[ii][jj]);
        }
        nn[i][j] = s.normalize();
      }
    nrm.splice(0, nrm.length, ...nn);
  }
  // the tissue lies on the bone, never in it: where the bone curves away from the ray (back of the jaw), the shell's
  // inner surface could dip into it and the bone would show through in steps — lift those points out along the normal
  const inSolid = [insideOf(boneBvh), insideOf(zygBvh)];
  for (let i = 0; i <= NU; i++)
    for (let j = 0; j < NR; j++) {
      let off = 0;
      const at = (o: number) => base[i][j].clone().addScaledVector(nrm[i][j], o);
      while (off < 0.3 && (inSolid.some((f) => f(at(0.012 + off))) || inSolid.some((f) => f(at(0.012 + TISSUE / 2 + off))))) off += 0.01;
      if (off > 0) base[i][j] = at(off);
    }
  const inFlapCol = (i: number) => {
    const u = U0 + ((U1 - U0) * i) / NU;
    return u >= uInc0 && u <= uInc1;
  };
  // vertices: outer layer then inner layer; the incision row (j = NB) is duplicated for flap columns
  const pos: number[] = [], flapA: number[] = [], bendA: number[] = [], rawA: number[] = [], turnA: number[] = [];
  const outerId: number[][] = [], innerId: number[][] = [];
  const dupO = new Map<number, number>(), dupI = new Map<number, number>();
  const hingeJ = NB + Math.round(NA * ((foramen.y - 0.02 - incY(NU / 2)) / (yTop - incY(NU / 2))));
  const push = (p: THREE.Vector3, flap: number, bend: number, raw: number) => {
    pos.push(p.x, p.y, p.z);
    flapA.push(flap);
    bendA.push(bend);
    rawA.push(raw);
    turnA.push(0);
    return pos.length / 3 - 1;
  };
  const flapW = (i: number, j: number) => (inFlapCol(i) && j >= NB && j <= hingeJ ? 1 : 0);
  const bendOf = (j: number) => 1 - (j - NB) / Math.max(1, hingeJ - NB);
  // the tissue thins out towards the shell's border (it carries on as the cheek's mucosa): no cut-out edge
  const BORDER = 6;
  const edgeW = (i: number, j: number) => {
    const e = Math.min(i, NU - i, NR - 1 - j) / BORDER;
    const t = Math.min(1, Math.max(0, e));
    return 0.08 + 0.92 * t * t * (3 - 2 * t);
  };
  for (let i = 0; i <= NU; i++) {
    outerId.push([]);
    innerId.push([]);
    for (let j = 0; j < NR; j++) {
      const b = base[i][j], n = nrm[i][j];
      const fl = flapW(i, j), bend = fl ? bendOf(j) : 0;
      outerId[i].push(push(b.clone().addScaledVector(n, 0.012 + TISSUE * (fl ? 1 : edgeW(i, j))), fl, bend, 0));
      innerId[i].push(push(b.clone().addScaledVector(n, 0.012), fl, bend, 1));
    }
    if (inFlapCol(i)) {
      // the incision row's lower copy stays (not flap)
      const b = base[i][NB], n = nrm[i][NB];
      dupO.set(i, push(b.clone().addScaledVector(n, 0.012 + TISSUE), 0, 0, 0));
      dupI.set(i, push(b.clone().addScaledVector(n, 0.012), 0, 0, 1));
    }
  }
  const tris: number[] = [];
  const quad = (a: number, b: number, c: number, dd: number, flip = false) => (flip ? tris.push(a, c, b, b, c, dd) : tris.push(a, b, c, b, dd, c));
  // orientation: outer faces must face outwards (+n)
  const testN = (() => {
    const a = V(pos, 3 * outerId[0][0]), b = V(pos, 3 * outerId[1][0]), c = V(pos, 3 * outerId[0][1]);
    return new THREE.Vector3().crossVectors(b.clone().sub(a), c.clone().sub(a)).dot(nrm[0][0]) < 0;
  })();
  const vO = (i: number, j: number, lower: boolean) => (lower && j === NB && dupO.has(i) ? dupO.get(i)! : outerId[i][j]);
  const vI = (i: number, j: number, lower: boolean) => (lower && j === NB && dupI.has(i) ? dupI.get(i)! : innerId[i][j]);
  for (let i = 0; i < NU; i++)
    for (let j = 0; j < NR - 1; j++) {
      const lower = j < NB; // the quad below the incision uses the lower copies of the incision row
      quad(vO(i, j, lower), vO(i + 1, j, lower), vO(i, j + 1, lower), vO(i + 1, j + 1, lower), testN);
      quad(vI(i, j, lower), vI(i + 1, j, lower), vI(i, j + 1, lower), vI(i + 1, j + 1, lower), !testN);
    }
  // walls: the shell's border and both sides of the incision
  const wall = (o1: number, o2: number, i1: number, i2: number) => {
    tris.push(o1, i1, o2, o2, i1, i2);
    tris.push(o1, o2, i1, o2, i2, i1);
  };
  for (let i = 0; i < NU; i++) {
    wall(outerId[i][0], outerId[i + 1][0], innerId[i][0], innerId[i + 1][0]);
    wall(outerId[i][NR - 1], outerId[i + 1][NR - 1], innerId[i][NR - 1], innerId[i + 1][NR - 1]);
    if (inFlapCol(i) && inFlapCol(i + 1)) {
      wall(outerId[i][NB], outerId[i + 1][NB], innerId[i][NB], innerId[i + 1][NB]);
      wall(dupO.get(i)!, dupO.get(i + 1)!, dupI.get(i)!, dupI.get(i + 1)!);
    }
  }
  for (let j = 0; j < NR - 1; j++) {
    wall(outerId[0][j], outerId[0][j + 1], innerId[0][j], innerId[0][j + 1]);
    wall(outerId[NU][j], outerId[NU][j + 1], innerId[NU][j], innerId[NU][j + 1]);
  }
  const incisionPts: THREE.Vector3[] = [];
  for (let i = 0; i <= NU; i++) if (inFlapCol(i)) incisionPts.push(V(pos, 3 * outerId[i][NB]));
  const incLen = incisionPts.reduce((s, p, k) => (k ? s + p.distanceTo(incisionPts[k - 1]) : 0), 0);
  checks.push({ layer: 'region', what: `incision in the vestibule, ${(INC_ABOVE_GUM * 10).toFixed(1)} mm above the attached gum, from the canine to the first molar`, ok: incisionPts.length > 4 && incLen > 1.5, value: incLen * 10, unit: 'mm long' });
  checks.push({ layer: 'region', what: 'the incision runs through soft tissue lying on bone (not on a tooth or the attached gum)', ok: [...Array(NU + 1).keys()].filter(inFlapCol).every((i) => kind[i][NB] === 'bone' || kind[i][NB] === 'zyg') });

  // ---- the flap turns outwards about its top edge (just above the foramen), the free edge (incision) first. The top
  // edge follows the curve of the jaw, so each column turns about its own piece of it: a pivot and an axis per column
  const iMid = Math.round((NU * ((uInc0 + uInc1) / 2 - U0)) / (U1 - U0));
  const colOf = (u: number) => Math.round((NU * (u - U0)) / (U1 - U0));
  const hP: THREE.Vector3[] = [], hA: THREE.Vector3[] = [];
  for (let i = 0; i <= NU; i++) hP.push(V(pos, 3 * outerId[i][hingeJ]).addScaledVector(nrm[i][hingeJ], 0.06));
  for (let i = 0; i <= NU; i++) {
    const ax = hP[Math.min(NU, i + 1)].clone().sub(hP[Math.max(0, i - 1)]).normalize();
    const down = V(pos, 3 * outerId[i][NB]).sub(hP[i]);
    if (new THREE.Vector3().crossVectors(ax, down).dot(nrm[i][NB]) < 0) ax.negate();
    hA.push(ax);
  }
  // smooth the axes along the edge
  for (let it = 0; it < 4; it++) {
    const c = hA.map((x) => x.clone());
    for (let i = 0; i <= NU; i++) hA[i] = c[Math.max(0, i - 1)].clone().add(c[i].clone().multiplyScalar(2)).add(c[Math.min(NU, i + 1)]).normalize();
  }
  const hinge0 = hP[colOf(uInc0)], hinge1 = hP[colOf(uInc1)];
  const colOfVert = new Int32Array(pos.length / 3).fill(-1);
  for (let i = 0; i <= NU; i++) for (let j = 0; j < NR; j++) colOfVert[outerId[i][j]] = colOfVert[innerId[i][j]] = i;
  const turnPt = (k: number, p: THREE.Vector3, F: number, turn: number) => {
    const i = colOfVert[k];
    if (i < 0) return p.clone();
    return flapPoint(p, flapA[k], bendA[k], F, turn, hP[i], hA[i]);
  };
  const solids = [boneBvh, zygBvh, ...teethBvh];
  const inBone = solids.map((b) => insideOf(b));
  const PRESS = 0.03; // soft tissue pressed ≤ 0.3 mm against the bone is not a collision
  const blocked = (p: THREE.Vector3) => inBone.some((f, k) => f(p) && solids[k].closestPointToPoint(p)!.distance > PRESS);
  // the flap's columns (its ends ramp down through DA below: the tissue beyond them is not cut)
  const taper = (i: number) => (inFlapCol(i) ? 1 : 0);
  const restBlocked = new Set<number>();
  for (let i = 0; i <= NU; i++) for (let j = NB; j <= hingeJ; j++) if (flapW(i, j)) for (const id of [outerId[i][j], innerId[i][j]]) if (blocked(V(pos, 3 * id))) restBlocked.add(id);
  // each column of the flap turns as far as it can (≤ AMAX) without any of its points entering bone or a tooth on
  // the way (checked at 6 angles along the arc); then smoothed along the incision (never above a column's own limit)
  const AMAX = 2.3;
  const colOk = (i: number, A: number) => {
    for (let j = NB; j <= hingeJ; j++)
      for (const id of [outerId[i][j], innerId[i][j]]) {
        if (restBlocked.has(id)) continue;
        for (let s2 = 1; s2 <= 6; s2++) if (blocked(flapPoint(V(pos, 3 * id), 1, 1, 1, (A * s2) / 6, hP[i], hA[i]))) return false;
      }
    return true;
  };
  const colA: number[] = [];
  for (let i = 0; i <= NU; i++) {
    let A = 0;
    if (inFlapCol(i)) for (let x = AMAX; x > 0; x -= 0.1) if (colOk(i, x * taper(i))) { A = x * taper(i); break; }
    colA.push(A);
  }
  // the flap is one piece of tissue: the turn changes by at most DA from one column to the next (the free edge
  // stretches, it never tears); every column stays within its own limit
  const DA = 0.13;
  const sm = colA.slice();
  for (let it = 0; it < 2; it++) {
    for (let i = 1; i <= NU; i++) sm[i] = Math.min(sm[i], sm[i - 1] + DA);
    for (let i = NU - 1; i >= 0; i--) sm[i] = Math.min(sm[i], sm[i + 1] + DA);
  }
  // and eased: no kinks where the ramps meet the plateau
  for (let it = 0; it < 6; it++) {
    const c = sm.slice();
    for (let i = 1; i < NU; i++) sm[i] = Math.min(colA[i], (c[i - 1] + 2 * c[i] + c[i + 1]) / 4);
  }
  for (let i = 0; i <= NU; i++)
    for (let j = NB; j <= hingeJ; j++) if (flapW(i, j)) for (const id of [outerId[i][j], innerId[i][j]]) turnA[id] = sm[i];
  let enter = 0;
  for (let k = 0; k < pos.length / 3; k++) if (flapA[k] && !restBlocked.has(k) && blocked(turnPt(k, V(pos, 3 * k), 1, turnA[k]))) enter++;
  // the turn over the flap's middle third (its ends ramp down to the uncut tissue)
  const fc = [...Array(NU + 1).keys()].filter(inFlapCol);
  const flapCols = fc.slice(Math.floor(fc.length / 3), Math.ceil((2 * fc.length) / 3)).map((i) => sm[i]);
  const turnBest = flapCols.length ? Math.max(...flapCols) : 0;
  const turnMin = flapCols.length ? Math.min(...flapCols) : 0;
  checks.push({ layer: 'mechanics', what: `flap lifted up to the infra-orbital foramen and turned outwards (${((turnMin * 180) / Math.PI).toFixed(0)}–${((turnBest * 180) / Math.PI).toFixed(0)}°, middle third; it eases off towards both ends) without entering bone or a tooth (tissue pressed ≤ 0.3 mm against a bump next to its base allowed)`, ok: turnBest >= 1.2 && enter === 0, value: enter, unit: 'points inside bone' });
  const flapAt = (F: number) => {
    const out = new Float32Array(pos.length);
    for (let k = 0; k < pos.length / 3; k++) turnPt(k, V(pos, 3 * k), F, turnA[k]).toArray(out, 3 * k);
    return out;
  };

  // ---- the bony window: search the largest ellipse in the flap's region
  // the nerve's trunk (in its canal, up to the foramen): its branches below the foramen run in the soft tissue and are
  // lifted with the flap
  const ionBvh = (() => {
    if (!m.geometries.has(ionId)) return null;
    const a = geoArrays(m.geometries.get(ionId)!);
    const keepT: number[] = [];
    for (let t = 0; t < a.tris.length; t += 3) if ([0, 1, 2].every((k) => a.pos[3 * a.tris[t + k] + 1] > foramen.y - 0.05)) keepT.push(a.tris[t], a.tris[t + 1], a.tris[t + 2]);
    return keepT.length ? new MeshBVH(geometryOf(a.pos, keepT)) : null;
  })();
  const guardBvh = guardIds.map((id) => m.bvh(id));
  const tmp = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 };
  const rootDist = (p: THREE.Vector3) => Math.min(...guardBvh.map((b) => (b.closestPointToPoint(p, tmp), tmp.distance)));
  const incisionY = (p: THREE.Vector3) => {
    let best = incisionPts[0], bd = Infinity;
    for (const x of incisionPts) {
      const dd = Math.hypot(x.x - p.x, x.z - p.z);
      if (dd < bd) [best, bd] = [x, dd];
    }
    return best;
  };
  // the raised flap must uncover the window
  const flapBvh = new MeshBVH(geometryOf(flapAt(1), tris));
  type Win = { c: THREE.Vector3; n: THREE.Vector3; tu: THREE.Vector3; tv: THREE.Vector3; a: number; b: number; rim: THREE.Vector3[]; deep: THREE.Vector3[]; clear: number; bone: number; foramen: number; aboveInc: number; ion: number };
  const tryWindow = (i: number, j: number, a: number, b: number): Win | null => {
    const c = base[i][j], n = nrm[i][j];
    const tu = base[Math.min(NU, i + 1)][j].clone().sub(base[Math.max(0, i - 1)][j]).projectOnPlane(n).normalize();
    const tv = new THREE.Vector3().crossVectors(n, tu).normalize();
    if (tv.y < 0) tv.negate();
    const rim: THREE.Vector3[] = [], deep: THREE.Vector3[] = [];
    let clear = Infinity, bone = 0, fo = Infinity, above = Infinity, ion = Infinity;
    const S = 24;
    const samples: [number, number][] = [[0, 0]];
    for (const r of [0.5, 1]) for (let k = 0; k < S; k++) samples.push([r * Math.cos((k / S) * 2 * Math.PI), r * Math.sin((k / S) * 2 * Math.PI)]);
    for (const [x, y] of samples) {
      const s0 = c.clone().addScaledVector(tu, a * x).addScaledVector(tv, b * y);
      const ray = new THREE.Ray(s0.clone().addScaledVector(n, 0.5), n.clone().negate());
      const hb = boneBvh.raycastFirst(ray, THREE.DoubleSide);
      const hz = zygBvh.raycastFirst(ray, THREE.DoubleSide);
      if (!hb || (hz && hz.distance < hb.distance)) return null;
      const P = hb.point.clone();
      // straight in to the sinus
      const into = new THREE.Ray(P, n.clone().negate());
      const hs = sinus.bvh.raycastFirst(into, THREE.DoubleSide);
      if (!hs || hs.distance > MAX_BONE) return null;
      bone = Math.max(bone, hs.distance);
      for (let t = 0; t <= 1; t += 0.25) clear = Math.min(clear, rootDist(P.clone().lerp(hs.point, t)));
      fo = Math.min(fo, P.distanceTo(foramen));
      if (ionBvh) {
        ionBvh.closestPointToPoint(P, tmp);
        ion = Math.min(ion, tmp.distance);
      }
      const ip = incisionY(P);
      above = Math.min(above, P.y - ip.y);
      if (flapBvh.raycastFirst(new THREE.Ray(P.clone().addScaledVector(n, 0.02), n), THREE.DoubleSide)) return null;
      if (x * x + y * y > 0.99) {
        rim.push(P);
        deep.push(hs.point.clone());
      }
    }
    if (clear < ROOT_CLEAR || fo < FORAMEN_CLEAR || above < SUTURE_BONE || ion < 0.3) return null;
    return { c, n, tu, tv, a, b, rim, deep, clear, bone, foramen: fo, aboveInc: above, ion };
  };
  let win: Win | null = null;
  // the window must pass the root tip (it is enlarged with rongeurs until it does): its short axis ≥ MIN_W
  const MIN_W = 0.52;
  for (let a = 0.6; a >= 0.25 && !win; a -= 0.025)
  for (const ratio of [0.8, 0.9, 1]) {
    if (win) break;
    const b = a * ratio;
    if (2 * Math.min(a, b) < MIN_W) continue;
    let best: Win | null = null;
    for (let i = 2; i <= NU - 2; i++) {
      if (!inFlapCol(i) || taper(i) < 0.9) continue;
      for (let j = NB + 2; j < hingeJ - 1; j++) {
        const w = tryWindow(i, j, a, b);
        if (w && (!best || Math.min(w.clear - ROOT_CLEAR, w.foramen - FORAMEN_CLEAR, w.aboveInc - SUTURE_BONE) > Math.min(best.clear - ROOT_CLEAR, best.foramen - FORAMEN_CLEAR, best.aboveInc - SUTURE_BONE))) best = w;
      }
    }
    win = best;
  }
  if (!win) throw new Error('no window fits: roots, foramen and incision leave no room in the canine fossa');
  checks.push({ layer: 'anatomy', what: `bony window in the canine fossa: ${(win.a * 20).toFixed(0)} × ${(win.b * 20).toFixed(0)} mm, opening the sinus through ≤ ${(MAX_BONE * 10).toFixed(0)} mm of bone`, ok: win.bone <= MAX_BONE, value: win.bone * 10, unit: 'mm thickest bone' });
  checks.push({ layer: 'anatomy', what: `window ≥ ${ROOT_CLEAR * 10} mm from every root (${spec.teeth.join(', ')})`, ok: win.clear >= ROOT_CLEAR, value: win.clear * 10, unit: 'mm' });
  checks.push({ layer: 'anatomy', what: `window ≥ ${FORAMEN_CLEAR * 10} mm below / away from the infra-orbital foramen`, ok: win.foramen >= FORAMEN_CLEAR, value: win.foramen * 10, unit: 'mm' });
  checks.push({ layer: 'region', what: `incision rests on sound bone: window ≥ ${SUTURE_BONE * 10} mm above the incision line`, ok: win.aboveInc >= SUTURE_BONE, value: win.aboveInc * 10, unit: 'mm' });
  if (ionBvh) checks.push({ layer: 'anatomy', what: 'window clear of the infra-orbital nerve trunk (≥ 3 mm; its lip branches below the foramen lie in the flap)', ok: win.ion >= 0.3, value: win.ion * 10, unit: 'mm' });
  const covered = win.rim.filter((p) => flapBvh.raycastFirst(new THREE.Ray(p.clone().addScaledVector(win!.n, 0.02), win!.n), THREE.DoubleSide)).length;
  const restGeo = new MeshBVH(geometryOf(pos, tris));
  const coveredRest = win.rim.filter((p) => restGeo.raycastFirst(new THREE.Ray(p.clone().addScaledVector(win!.n, 0.002), win!.n), THREE.DoubleSide)).length;
  checks.push({ layer: 'mechanics', what: 'the raised flap uncovers the whole window (and the closed flap covers it)', ok: covered === 0 && coveredRest >= win.rim.length * 0.9, value: covered, unit: 'rim points covered when raised' });

  // ---- the bone patch round the window: the maxilla's triangles near it, refined; each vertex's removal order is
  // its elliptical radius (drilled from the centre outwards; the window's edge is the ellipse at 1)
  const mg = m.geometries.get(maxId)!;
  const mp = mg.getAttribute('position'), mi = mg.getIndex()!;
  const R = Math.max(win.a, win.b) + 0.35;
  const drop: number[] = [], soup: number[] = [], removeAt: number[] = [];
  const rho = (p: THREE.Vector3) => {
    const v = p.clone().sub(win!.c);
    return Math.hypot(v.dot(win!.tu) / win!.a, v.dot(win!.tv) / win!.b);
  };
  const EDGE = 0.03;
  const split = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
    const l = Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a));
    if (l <= EDGE) {
      // wound to face out of the bone (the window's side): the source mesh may wind inwards (mirrored left side)
      if (new THREE.Triangle(a, b, c).getNormal(new THREE.Vector3()).dot(win!.n) < 0) [b, c] = [c, b];
      for (const p of [a, b, c]) {
        soup.push(p.x, p.y, p.z);
        removeAt.push(rho(p));
      }
      return;
    }
    const ab = a.clone().lerp(b, 0.5), bc = b.clone().lerp(c, 0.5), ca = c.clone().lerp(a, 0.5);
    split(a, ab, ca);
    split(ab, b, bc);
    split(ca, bc, c);
    split(ab, bc, ca);
  };
  for (let t = 0; t < mi.count / 3; t++) {
    const tri = [0, 1, 2].map((k) => V(mp.array as ArrayLike<number>, 3 * mi.getX(3 * t + k)));
    const cen = tri[0].clone().add(tri[1]).add(tri[2]).divideScalar(3);
    if (cen.distanceTo(win.c) > R) continue;
    const nn = new THREE.Triangle(...tri).getNormal(new THREE.Vector3());
    if (Math.abs(nn.dot(win.n)) < 0.2) continue;
    // only the outer surface (the side the window is drilled from)
    if (Math.abs(cen.clone().sub(win.c).dot(win.n)) > 0.25) continue;
    drop.push(t);
    split(tri[0], tri[1], tri[2]);
  }
  // the window's wall: from the rim on the surface straight in to the sinus
  const wallPos: number[] = [], wallTris: number[] = [];
  const K = win.rim.length;
  for (let k = 0; k < K; k++) {
    wallPos.push(...win.rim[k].toArray(), ...win.deep[k].toArray());
    const a = 2 * k, b = 2 * ((k + 1) % K);
    wallTris.push(a, a + 1, b, b, a + 1, b + 1);
  }

  // ---- the root tip: the apical part of the palatal root of the extracted tooth
  const tg = m.geometries.get(toothId)!;
  const tp = tg.getAttribute('position'), ti = tg.getIndex()!;
  const tpts = Array.from({ length: tp.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(tp, i));
  const apexY = Math.max(...tpts.map((p) => p.y));
  const CUT = 0.6; // to separate the roots; the tip itself is trimmed to TIP from the palatal root's own apex
  const TIP = 0.35;
  const keep = new Set<number>();
  tpts.forEach((p, i) => p.y > apexY - CUT && keep.add(i));
  // the palatal root: the piece nearest the midline
  const par = tpts.map((_, i) => i);
  const fnd = (x: number): number => (par[x] === x ? x : (par[x] = fnd(par[x])));
  const tipTris: number[] = [];
  for (let t = 0; t < ti.count / 3; t++) {
    const a = ti.getX(3 * t), b = ti.getX(3 * t + 1), c = ti.getX(3 * t + 2);
    if (keep.has(a) && keep.has(b) && keep.has(c)) {
      tipTris.push(a, b, c);
      par[fnd(a)] = fnd(b);
      par[fnd(b)] = fnd(c);
    }
  }
  const groups = new Map<number, number[]>();
  for (let t = 0; t < tipTris.length; t += 3) {
    const r = fnd(tipTris[t]);
    groups.set(r, [...(groups.get(r) ?? []), tipTris[t], tipTris[t + 1], tipTris[t + 2]]);
  }
  const roots = [...groups.values()].filter((g) => g.length >= 60).map((g) => {
    const ids = [...new Set(g)];
    const c = ids.reduce((s, i) => s.add(tpts[i]), new THREE.Vector3()).divideScalar(ids.length);
    return { tris: g, c };
  });
  const palatal0 = roots.sort((a, b) => Math.abs(a.c.x) - Math.abs(b.c.x))[0];
  const pApex = Math.max(...palatal0.tris.map((i) => tpts[i].y));
  const pt: number[] = [];
  for (let t = 0; t < palatal0.tris.length; t += 3) if ([0, 1, 2].every((k) => tpts[palatal0.tris[t + k]].y > pApex - TIP)) pt.push(palatal0.tris[t], palatal0.tris[t + 1], palatal0.tris[t + 2]);
  const pIds = [...new Set(pt)];
  const palatal = { tris: pt, c: pIds.reduce((s3, i) => s3.add(tpts[i]), new THREE.Vector3()).divideScalar(pIds.length) };
  checks.push({ layer: 'region', what: `root tip: the apical ${(TIP * 10).toFixed(1)} mm of ${spec.tooth}'s palatal root (${roots.length} root tips found)`, ok: roots.length >= 2 && !!palatal });
  // local mesh (centred) + a cap over the cut end
  const ids = [...new Set(palatal.tris)];
  const remap = new Map(ids.map((i, k) => [i, k]));
  const fragPos: number[] = [];
  ids.forEach((i) => fragPos.push(...tpts[i].clone().sub(palatal.c).toArray()));
  const fragTris = palatal.tris.map((i) => remap.get(i)!);
  const ecount = new Map<string, number>();
  for (let t = 0; t < fragTris.length; t += 3)
    for (let e = 0; e < 3; e++) {
      const a = fragTris[t + e], b = fragTris[t + ((e + 1) % 3)];
      const k = a < b ? `${a},${b}` : `${b},${a}`;
      ecount.set(k, (ecount.get(k) ?? 0) + 1);
    }
  const border: [number, number][] = [];
  for (let t = 0; t < fragTris.length; t += 3)
    for (let e = 0; e < 3; e++) {
      const a = fragTris[t + e], b = fragTris[t + ((e + 1) % 3)];
      if (ecount.get(a < b ? `${a},${b}` : `${b},${a}`) === 1) border.push([a, b]);
    }
  if (border.length) {
    const bc = border.reduce((s, [a]) => s.add(V(fragPos, 3 * a)), new THREE.Vector3()).divideScalar(border.length);
    const ci = fragPos.length / 3;
    fragPos.push(bc.x, bc.y, bc.z);
    for (const [a, b] of border) fragTris.push(b, a, ci);
  }
  let fragR = 0, fragL = 0;
  for (let k = 0; k < fragPos.length / 3; k++) {
    const p = V(fragPos, 3 * k);
    fragL = Math.max(fragL, p.length());
    fragR = Math.max(fragR, Math.hypot(p.x, p.z));
  }
  // rest: lying on the sinus floor above the socket, its long axis turned horizontal along the arch
  // the floor point: the lowest point of the sinus within 8 mm (horizontally) of the tooth's root tips
  const apexP = tpts.reduce((hi, p) => (p.y > hi.y ? p : hi), tpts[0]);
  let floor = new THREE.Vector3(0, Infinity, 0);
  for (let k = 0; k < sinus.pos.length / 3; k++) {
    const p = V(sinus.pos, 3 * k);
    if (Math.hypot(p.x - apexP.x, p.z - apexP.z) < 0.8 && p.y < floor.y) floor = p;
  }
  floor.y += 0.02;
  const fragInside = (P: THREE.Vector3, Q: THREE.Quaternion) => {
    let out = 0;
    for (let k = 0; k < fragPos.length / 3; k++) if (!inSinus(V(fragPos, 3 * k).applyQuaternion(Q).add(P))) out++;
    return out;
  };
  // search: lying (or slightly tilted) on the floor near the point above the socket — the lowest place where the
  // whole tip fits inside the sinus
  let restP = floor.clone(), restQ = new THREE.Quaternion(), restScore = Infinity;
  const Y = new THREE.Vector3(0, 1, 0);
  for (let ang = 0; ang < 180; ang += 30)
    for (const tilt of [0, 25, 50]) {
      const dir = new THREE.Vector3(Math.cos((ang * Math.PI) / 180), 0, Math.sin((ang * Math.PI) / 180)).multiplyScalar(Math.cos((tilt * Math.PI) / 180)).setY(Math.sin((tilt * Math.PI) / 180));
      const Q = new THREE.Quaternion().setFromUnitVectors(Y, dir.normalize());
      for (let dx = -0.5; dx <= 0.5; dx += 0.1)
        for (let dz = -0.5; dz <= 0.5; dz += 0.1)
          for (let dy = 0; dy <= 0.6; dy += 0.03) {
            const P = floor.clone().add(new THREE.Vector3(dx, dy, dz));
            const score = dy + 0.3 * Math.hypot(dx, dz);
            if (score >= restScore) break;
            if (fragInside(P, Q) === 0) {
              [restP, restQ, restScore] = [P, Q, score];
              break;
            }
          }
    }
  const outAtRest = fragInside(restP, restQ);
  checks.push({ layer: 'anatomy', what: `root tip lies inside the sinus on its floor, above the socket of ${spec.tooth}`, ok: outAtRest === 0, value: restP.distanceTo(floor) * 10, unit: 'mm from the floor point' });
  // way out: to just behind the window, then straight out through it
  const centreIn = sinus.bvh.raycastFirst(new THREE.Ray(win.c.clone(), win.n.clone().negate()), THREE.DoubleSide);
  const behind = win.c.clone().addScaledVector(win.n, -(centreIn ? centreIn.distance : win.bone) - 0.2);
  const outside = win.c.clone().addScaledVector(win.n, 0.9);
  const wayIn: THREE.Vector3[] = [];
  for (let k = 0; k <= 20; k++) wayIn.push(restP.clone().lerp(behind, k / 20));
  const wayInside = wayIn.filter((p) => inSinus(p)).length / wayIn.length;
  checks.push({ layer: 'mechanics', what: 'the way from the root tip to the window runs inside the sinus (seen and reached in a straight line)', ok: wayInside >= 0.95, value: wayInside * 100, unit: '% inside' });
  checks.push({ layer: 'mechanics', what: 'the root tip fits through the window', ok: fragR * 2 + 0.06 < Math.min(win.a, win.b) * 2, value: fragR * 20, unit: 'mm thick' });

  // ---- sutures along the incision
  const sutures: { p: Vec3; n: Vec3; t: Vec3 }[] = [];
  for (let s = 0.08; s < incLen - 0.05; s += 0.45) {
    let acc = 0;
    for (let k = 1; k < incisionPts.length; k++) {
      const l = incisionPts[k].distanceTo(incisionPts[k - 1]);
      if (acc + l >= s) {
        const p = incisionPts[k - 1].clone().lerp(incisionPts[k], (s - acc) / l);
        const t = incisionPts[k].clone().sub(incisionPts[k - 1]).normalize();
        const ii = [...Array(NU + 1).keys()].filter(inFlapCol)[k];
        sutures.push({ p: r3(p), n: r3(nrm[ii][NB]), t: r3(t) });
        break;
      }
      acc += l;
    }
  }

  // ---- numb: the quadrant's teeth and the nerves of the area
  const numb = m.structures
    .filter((s) => s.side === side && ((s.system === 'teeth' && s.fdi && Math.floor(s.fdi / 10) === q) || /^(infra_orbital|anterior_superior_alveolar|middle_superior_alveolar|posterior_superior_alveolar)_nerve/.test(s.id)))
    .map((s) => s.id);

  // ---- visibility
  const guide = resolvedGuide(m, d);
  const meshOf = (id: string) => geoArrays(m.geometries.get(id)!);
  const teethParts: Part[] = upperTeeth.map((id) => ({ name: id, ...meshOf(id) }));
  const handled = new Set([maxId, zygId, 'gingiva', toothId, ...upperTeeth]);
  let stepNow = 0;
  const highlightParts = (i: number): Part[] => {
    const hs = new Set(guide.steps[i].groups.flatMap((g) => g.ids).filter((id) => !handled.has(id) && m.geometries.has(id)));
    return [...hs].map((id) => ({ name: id, ...meshOf(id) }));
  };
  const highlightTeeth = (i: number) => new Set(guide.steps[i].groups.flatMap((g) => g.ids).filter((id) => upperTeeth.includes(id)));
  const maxArr = meshOf(maxId);
  const dropSet = new Set(drop);
  const maxKeep: number[] = [];
  for (let t = 0; t < maxArr.tris.length / 3; t++) if (!dropSet.has(t)) maxKeep.push(maxArr.tris[3 * t], maxArr.tris[3 * t + 1], maxArr.tris[3 * t + 2]);
  const patchIdx = (pred: (r: number) => boolean) => {
    const out: number[] = [];
    for (let t = 0; t < soup.length / 9; t++) if (pred((removeAt[3 * t] + removeAt[3 * t + 1] + removeAt[3 * t + 2]) / 3)) out.push(3 * t, 3 * t + 1, 3 * t + 2);
    return out;
  };
  const windowArr = { pos: soup, tris: patchIdx((r) => r < 1) };
  const fragAt = (P: THREE.Vector3, Q: THREE.Quaternion) => {
    const out: number[] = [];
    for (let k = 0; k < fragPos.length / 3; k++) out.push(...V(fragPos, 3 * k).applyQuaternion(Q).add(P).toArray());
    return { pos: out, tris: fragTris };
  };
  const retrievePos = (t: number) => {
    // inside: to just behind the window (0 → 0.7), then out through it (0.7 → 1)
    if (t <= 0.7) return restP.clone().lerp(behind, smooth(0, 0.7, t));
    return behind.clone().lerp(outside, smooth(0.7, 1, t));
  };
  const gumArr = meshOf('gingiva');
  const zygArr = meshOf(zygId);
  const partsAt = (vs: VisualState): Part[] => {
    const hl = highlightTeeth(stepNow);
    const out: Part[] = [...teethParts.filter((p) => vs.solid >= 0.5 || hl.has(p.name)), ...highlightParts(stepNow)];
    out.push({ name: 'fragment', ...fragAt(retrievePos(vs.retrieve ?? 0), restQ) });
    if (vs.solid < 0.5) return out;
    out.push({ name: maxId, pos: maxArr.pos, tris: maxKeep }, { name: zygId, ...zygArr }, { name: 'gingiva', ...gumArr });
    out.push({ name: 'window', pos: soup, tris: patchIdx((r) => r >= vs.bone) });
    if (vs.bone > 0.5) out.push({ name: 'wall', pos: wallPos, tris: wallTris });
    if (vs.incision > 0 || vs.flap > 0) out.push({ name: 'tissue', pos: flapAt(vs.flap), tris });
    else out.push({ name: 'tissue', pos, tris });
    return out;
  };
  const targetsFor = (prev: VisualState, next: VisualState): Target[] => {
    const out: Target[] = [];
    const add = (k: string, what: string, at: VisualState, geo: Pick<Target, 'shape' | 'samples' | 'probe'>, own: string[], hide: string[], oneSided?: boolean) => out.push({ key: k, what, kind: 'action', at, own, hide, oneSided, ...geo });
    for (const [k] of VISUAL_ORDER) {
      if ((prev[k] ?? 0) === (next[k] ?? 0) || k === 'solid' || k === 'xray') continue;
      const mid = midState(prev, next, k);
      if (k === 'numb') {
        const fdis = [3, 4, 5, 7].map((n) => q * 10 + n);
        // their crowns (the roots are in the bone)
        const crowns = fdis.map((n) => {
          const a2 = meshOf(byFdi.get(n)!);
          const keepT: number[] = [];
          for (let t = 0; t < a2.tris.length; t += 3) if ([0, 1, 2].every((k2) => a2.pos[3 * a2.tris[t + k2] + 1] < gumTop[NU >> 1] - 0.15)) keepT.push(a2.tris[t], a2.tris[t + 1], a2.tris[t + 2]);
          return { pos: a2.pos, tris: keepT };
        });
        add('numb', `the upper left teeth going numb (${fdis.join(', ')})`, mid, surfaceTarget(mergeArrays(crowns)), fdis.map((n) => byFdi.get(n)!), fdis.map((n) => `tooth:${n}`));
      }
      if (k === 'incision' && (next.incision ?? 0) > (prev.incision ?? 0)) add('incision', 'the incision in the vestibule', next, curveTarget(incisionPts), ['tissue'], ['incision', 'tissue']);
      if (k === 'flap' && (next.flap ?? 0) > (prev.flap ?? 0)) {
        // what the raised flap shows: the canine fossa (bone under the flap, round the window)
        {
          // the raised flap (its outer surface) and the canine fossa it uncovers
          const fl = flapAt(1);
          const flapOuter: number[] = [];
          for (let t = 0; t < tris.length; t += 3) if ([0, 1, 2].every((k2) => flapA[tris[t + k2]] > 0 && rawA[tris[t + k2]] === 0)) flapOuter.push(tris[t], tris[t + 1], tris[t + 2]);
          add('flap', 'the raised flap and the canine fossa under it', next, surfaceTarget(mergeArrays([{ pos: soup, tris: patchIdx((r) => r < 2.4) }, { pos: fl, tris: flapOuter }])), ['window', 'tissue'], ['window', 'tissue']);
        }
      }
      if (k === 'bone') add('window', 'the bony window into the sinus', mid, surfaceTarget(windowArr), ['window'], ['window', 'wall', 'sinus']);
      // what can be seen of it: through the window and out (the rest of its way lies behind the sinus wall)
      if (k === 'retrieve') {
        const seg2 = Array.from({ length: 12 }, (_, j) => behind.clone().lerp(outside, j / 11));
        add('fragment', 'the root tip coming out through the window', { ...next, retrieve: 0.85 }, curveTarget(seg2), ['fragment'], ['fragment']);
      }
      if (k === 'sutures') add('sutures', 'the sutures along the incision', next, curveTarget(incisionPts), ['tissue'], ['sutures', 'tissue']);
    }
    if (!out.length) {
      // planning: the root tip, and the sinus round it to know where it lies
      add('sinus', `the sinus with the root tip of ${spec.tooth} on its floor`, next, surfaceTarget({ pos: sinus.pos, tris: sinus.tris }), ['sinus', 'fragment'], ['sinus', 'fragment']);
      const n25 = q * 10 + 5, id25 = byFdi.get(n25)!;
      out.push({ key: 'orient', what: `orientation: ${n25}`, kind: 'orientation', at: next, own: [id25], hide: [`tooth:${n25}`], ...surfaceTarget(meshOf(id25), id25) });
      return out;
    }
    // orientation: the canine; once the window is open, the bone of the canine fossa round it (the close-up shows
    // where the window lies in the bone)
    if ((next.bone ?? 0) > 0.5 && (next.flap ?? 0) > 0.5) {
      out.push({ key: 'orient', what: 'orientation: the canine fossa round the window', kind: 'orientation', at: next, own: ['window'], hide: ['window'], ...surfaceTarget({ pos: soup, tris: patchIdx((r) => r >= 1.05 && r < 2.2) }) });
      return out;
    }
    // with the flap up, the guarded tooth nearest to the window; otherwise the canine
    const nearId = guardIds.map((id) => ({ id, d: (m.bvh(id).closestPointToPoint(win!.c, tmp), tmp.distance) })).sort((x, y) => x.d - y.d)[0].id;
    const oId = (next.flap ?? 0) > 0.5 ? nearId : byFdi.get(q * 10 + 3)!;
    const oFdi = m.byId.get(oId)!.fdi!;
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
    solidIds: [maxId, zygId, ...upperTeeth],
    // from in front of / beside the face only (never from inside the head, looking out through it)
    dirOk: (dir) => dir.dot(win!.n) > 0.25,
    store,
  });

  if (process.env.KIT_DEBUG)
    console.log({
      restBlocked: restBlocked.size,
      sinus: { ml: sinus.volume.toFixed(1), size: Object.values(sinus.size).map((x) => (x * 10).toFixed(0)) },
      gumTop: [gumTop[0], gumTop[NU >> 1], gumTop[NU]].map((x) => x.toFixed(2)),
      inc: { u: [uInc0, uInc1].map((x) => x.toFixed(2)), lenMm: (incLen * 10).toFixed(1) },
      hinge: { j: hingeJ, turnDeg: sm.filter((_, i) => i % 4 === 0).map((x) => ((x * 180) / Math.PI).toFixed(0)).join(' ') },
      window: { a: (win.a * 20).toFixed(1), b: (win.b * 20).toFixed(1), clear: (win.clear * 10).toFixed(1), bone: (win.bone * 10).toFixed(1), foramen: (win.foramen * 10).toFixed(1), aboveInc: (win.aboveInc * 10).toFixed(1), ion: (win.ion * 10).toFixed(1), c: r3(win.c) },
      frag: { R: (fragR * 10).toFixed(1), L: (fragL * 10).toFixed(1), outAtRest, restP: r3(restP) },
      patch: { drop: drop.length, soupTris: soup.length / 9 },
    });

  const kit: Omit<SurgeryKit, 'version' | 'id' | 'bin' | 'checks' | 'stats'> = {
    replaces: [maxId, zygId, 'gingiva', toothId, ...upperTeeth],
    solid: [maxId, zygId, 'gingiva', ...upperTeeth],
    tooth: { id: toothId },
    bone: { source: maxId, sourceTris: mi.count / 3, drop: store('u32', drop), patchPos: store('f32', soup), patchRemoveAt: store('f32', removeAt) },
    tissue: {
      pos: store('f32', pos),
      tris: store('u32', tris),
      flap: store('f32', flapA),
      bend: store('f32', bendA),
      raw: store('f32', rawA),
      owner: store('f32', new Float32Array(pos.length / 3)),
      peel: store('f32', new Float32Array(3)),
      turn: store('f32', turnA),
      hingeP: store('f32', (() => { const a2 = new Float32Array(pos.length); for (let k = 0; k < pos.length / 3; k++) (colOfVert[k] >= 0 ? hP[colOfVert[k]] : hinge0).toArray(a2, 3 * k); return a2; })()),
      hingeA: store('f32', (() => { const a2 = new Float32Array(pos.length); for (let k = 0; k < pos.length / 3; k++) (colOfVert[k] >= 0 ? hA[colOfVert[k]] : hA[0]).toArray(a2, 3 * k); return a2; })()),
    },
    flap: { hinge: [r3(hinge0), r3(hinge1)] },
    incision: incisionPts.map(r3),
    crown: null,
    roots: null,
    whole: null,
    antrum: {
      sinus: { pos: store('f32', sinus.pos), tris: store('u32', sinus.tris) },
      volumeMl: +sinus.volume.toFixed(1),
      window: { centre: r3(win.c), normal: r3(win.n), u: r3(win.tu), v: r3(win.tv), a: +win.a.toFixed(4), b: +win.b.toFixed(4) },
      wall: { pos: store('f32', wallPos), tris: store('u32', wallTris) },
      fragment: { pos: store('f32', fragPos), tris: store('u32', fragTris), rest: r3(restP), quat: [restQ.x, restQ.y, restQ.z, restQ.w].map((x) => +x.toFixed(5)) as [number, number, number, number], behind: r3(behind), out: r3(outside) },
    },
    needle: null,
    numb,
    sutures,
    views: vis.views,
  };
  const all: KitCheck[] = [...checks, ...vis.checks];
  return { kit, checks: all, stats: { sinusMl: +sinus.volume.toFixed(1), windowMm: +(win.a * 20).toFixed(1), turnDeg: +((turnBest * 180) / Math.PI).toFixed(0) } };
}

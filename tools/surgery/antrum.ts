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
import { peelFront, peelPoint, type PeelFrame } from '../../src/surgery/motion.ts';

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
  const U0 = uOfTooth(q * 10 + 3) - 0.2, U1 = uOfTooth(q * 10 + 6) + 0.2, NU = 72; // well past the incision at both ends: there the shell fades out into the face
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
  const uInc0 = uOfTooth(q * 10 + 3) - 0.015, uInc1 = uOfTooth(q * 10 + 6) - 0.05; // (ends in front of the zygomatic buttress)
  const incY = (i: number) => gumTop[i] + INC_ABOVE_GUM;
  // rows: NB below the incision, NA above (up to the top); the incision row is duplicated inside the cut
  const NB = 11, NA = 40;
  const rowsY = (i: number) => {
    const y0 = gumTop[i] - 0.2, yi = incY(i);
    return [...Array.from({ length: NB }, (_, j) => y0 + ((yi - y0) * j) / NB), ...Array.from({ length: NA + 1 }, (_, j) => yi + ((yTop - yi) * j) / NA)];
  };
  const NR = NB + NA + 1;
  const base: THREE.Vector3[][] = Array.from({ length: NU + 1 }, () => []), nrm: THREE.Vector3[][] = Array.from({ length: NU + 1 }, () => []), kind: string[][] = Array.from({ length: NU + 1 }, () => []);
  // from the middle outwards: where a ray misses the face (nasal opening, behind the buttress) or falls through to
  // something far behind, the surface is carried on from the two columns before (only in the part that fades out)
  const iStart = NU >> 1;
  const dists: number[][] = Array.from({ length: NU + 1 }, () => []);
  for (const i of [...Array.from({ length: NU + 1 - iStart }, (_, k) => iStart + k), ...Array.from({ length: iStart }, (_, k) => iStart - 1 - k)]) {
    const u = U0 + ((U1 - U0) * i) / NU;
    const st = i >= iStart ? -1 : 1;
    rowsY(i).forEach((y, j) => {
      const h = surfaceHit(u, y);
      const prev = i === iStart ? undefined : dists[i + st][j];
      const cut = u >= uInc0 - 0.02 && u <= uInc1 + 0.02;
      if (!h && (cut || i === iStart)) throw new Error(`no surface at u=${u.toFixed(2)} y=${y.toFixed(2)}`);
      if (h && (cut || prev === undefined || Math.abs(h.dist - prev) < 0.12)) {
        base[i].push(h.point);
        nrm[i].push(h.n);
        kind[i].push(h.what);
        dists[i].push(h.dist);
      } else {
        const p1 = base[i + st][j], p2 = base[i + 2 * st]?.[j] ?? p1;
        base[i].push(p1.clone().multiplyScalar(2).sub(p2).setY(y));
        nrm[i].push(nrm[i + st][j].clone());
        kind[i].push('none');
        dists[i].push(prev!);
      }
    });
  }
  // smooth the surface over the grid: the zygomatic bone's coarse facets would make the shell step (the lift below
  // puts any point that sinks into the bone back on its surface)
  for (let it = 0; it < 14; it++) {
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
  const pos: number[] = [], flapA: number[] = [], bendA: number[] = [], rawA: number[] = [], turnA: number[] = [], fadeA: number[] = [];
  const outerId: number[][] = [], innerId: number[][] = [];
  const dupO = new Map<number, number>(), dupI = new Map<number, number>();
  const hingeJ = NB + Math.round(NA * ((foramen.y - 0.02 - incY(NU / 2)) / (yTop - incY(NU / 2))));
  const push = (p: THREE.Vector3, flap: number, bend: number, raw: number, fade = 1) => {
    fadeA.push(fade);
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
    const e = Math.min(i / BORDER, (NU - i) / BORDER, (NR - 1 - j) / BORDER, j / 3);
    const t = Math.min(1, Math.max(0, e));
    return 0.08 + 0.92 * t * t * (3 - 2 * t);
  };
  // …and fades: 0 at the border, 1 before the cut begins
  const c0 = [...Array(NU + 1).keys()].find(inFlapCol)!, c1 = [...Array(NU + 1).keys()].filter(inFlapCol).pop()!;
  // (and wherever the surface had to be carried on without a face under it)
  let solidG = kind.map((col, i) => col.map((k) => (k === 'none' && (i < c0 || i > c1) ? 0 : 1)));
  for (let it = 0; it < 5; it++) solidG = solidG.map((col, i) => col.map((v, j) => Math.min(v, (v * 2 + (solidG[i - 1]?.[j] ?? v) + (solidG[i + 1]?.[j] ?? v) + (col[j - 1] ?? v) + (col[j + 1] ?? v)) / 6)));
  const fadeW = (i: number, j: number) => {
    const e = Math.min(i / (c0 - 1), (NU - i) / (NU - c1 - 1), (NR - 1 - j) / Math.max(1, NR - 1 - hingeJ), j / 6);
    const t = Math.min(1, Math.max(0, e * 1.25));
    return t * t * (3 - 2 * t) * (i >= c0 && i <= c1 ? 1 : Math.max(0, solidG[i][j] * 2 - 1));
  };
  for (let i = 0; i <= NU; i++) {
    outerId.push([]);
    innerId.push([]);
    for (let j = 0; j < NR; j++) {
      const b = base[i][j], n = nrm[i][j];
      const fl = flapW(i, j), bend = fl ? bendOf(j) : 0;
      outerId[i].push(push(b.clone().addScaledVector(n, 0.012 + TISSUE * (fl ? 1 : edgeW(i, j))), fl, bend, 0, fadeW(i, j)));
      innerId[i].push(push(b.clone().addScaledVector(n, 0.012), fl, bend, 1, fadeW(i, j)));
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
  // a short vertical release at the flap's front end (canine), from the incision up to the flap's base: there the
  // flap is cut free of the tissue in front of it, so it can be turned right up over the window (without it, it eases
  // off towards the end of the incision and stands out like a shelf over the window)
  const i0 = [...Array(NU + 1).keys()].find(inFlapCol)!;
  const i1 = [...Array(NU + 1).keys()].filter(inFlapCol).pop()!;
  // and one at its back end (first molar): a trapezoid flap that turns up as one piece over its whole length
  // (the cut runs through columns i0 and i1: the tissue beyond it keeps its own, still copy of their vertices)
  const inRelease = (i: number, j: number) => (i === i0 - 1 || i === i1) && j >= NB && j < hingeJ;
  const stillO = new Map<string, number>(), stillI = new Map<string, number>();
  for (const i of [i0, i1])
    for (let j = NB; j <= hingeJ; j++) {
      const o = outerId[i][j], n = innerId[i][j];
      stillO.set(`${i},${j}`, push(V(pos, 3 * o), 0, 0, 0));
      stillI.set(`${i},${j}`, push(V(pos, 3 * n), 0, 0, 1));
    }
  const sO = (i: number, j: number) => stillO.get(`${i},${j}`) ?? outerId[i][j], sI = (i: number, j: number) => stillI.get(`${i},${j}`) ?? innerId[i][j];
  for (let i = 0; i < NU; i++)
    for (let j = 0; j < NR - 1; j++) {
      if (inRelease(i, j)) {
        quad(sO(i, j), sO(i + 1, j), sO(i, j + 1), sO(i + 1, j + 1), testN);
        quad(sI(i, j), sI(i + 1, j), sI(i, j + 1), sI(i + 1, j + 1), !testN);
        continue;
      }
      const lower = j < NB; // the quad below the incision uses the lower copies of the incision row
      quad(vO(i, j, lower), vO(i + 1, j, lower), vO(i, j + 1, lower), vO(i + 1, j + 1, lower), testN);
      quad(vI(i, j, lower), vI(i + 1, j, lower), vI(i, j + 1, lower), vI(i + 1, j + 1, lower), !testN);
    }
  // walls: the shell's border and both sides of the incision
  // the walls get their own copies of the vertices: shared with the surfaces, their normals would bend the surfaces'
  // shading at the border and along the (still closed) incision — a dark line before anything is cut
  const wallSrc = new Map<number, number>();
  const dupV = (k: number) => {
    const d2 = push(V(pos, 3 * k), flapA[k], bendA[k], rawA[k], fadeA[k]);
    wallSrc.set(d2, k);
    return d2;
  };
  const wall = (o1: number, o2: number, i1: number, i2: number) => {
    [o1, o2, i1, i2] = [dupV(o1), dupV(o2), dupV(i1), dupV(i2)];
    // one winding (the material is two-sided: both windings on the same vertices would cancel their normals)
    tris.push(o1, i1, o2, o2, i1, i2);
  };
  for (let i = 0; i < NU; i++) {
    wall(outerId[i][0], outerId[i + 1][0], innerId[i][0], innerId[i + 1][0]);
    wall(outerId[i][NR - 1], outerId[i + 1][NR - 1], innerId[i][NR - 1], innerId[i + 1][NR - 1]);
    if (inFlapCol(i) && inFlapCol(i + 1)) {
      wall(outerId[i][NB], outerId[i + 1][NB], innerId[i][NB], innerId[i + 1][NB]);
      wall(dupO.get(i)!, dupO.get(i + 1)!, dupI.get(i)!, dupI.get(i + 1)!);
    }
  }
  for (let j = NB; j < hingeJ; j++) {
    wall(sO(i0, j), sO(i0, j + 1), sI(i0, j), sI(i0, j + 1));
    wall(outerId[i0][j], outerId[i0][j + 1], innerId[i0][j], innerId[i0][j + 1]);
    wall(outerId[i1][j], outerId[i1][j + 1], innerId[i1][j], innerId[i1][j + 1]);
    wall(sO(i1, j), sO(i1, j + 1), sI(i1, j), sI(i1, j + 1));
  }
  for (let j = 0; j < NR - 1; j++) {
    wall(outerId[0][j], outerId[0][j + 1], innerId[0][j], innerId[0][j + 1]);
    wall(outerId[NU][j], outerId[NU][j + 1], innerId[NU][j], innerId[NU][j + 1]);
  }
  // the incision in cutting order: down the release, then along the vestibule (with the tissue's normal at each point)
  const incisionPts: THREE.Vector3[] = [], incN: THREE.Vector3[] = [];
  for (let j = hingeJ - 1; j > NB; j--) {
    incisionPts.push(V(pos, 3 * outerId[i0][j]));
    incN.push(nrm[i0][j].clone());
  }
  const releaseLen = incisionPts.reduce((s2, p, k) => (k ? s2 + p.distanceTo(incisionPts[k - 1]) : 0), 0);
  for (let i = 0; i <= NU; i++) if (inFlapCol(i)) {
    incisionPts.push(V(pos, 3 * outerId[i][NB]));
    incN.push(nrm[i][NB].clone());
  }
  for (let j = NB + 1; j < hingeJ; j++) {
    incisionPts.push(V(pos, 3 * outerId[i1][j]));
    incN.push(nrm[i1][j].clone());
  }
  const incLen = incisionPts.reduce((s, p, k) => (k ? s + p.distanceTo(incisionPts[k - 1]) : 0), 0);
  checks.push({ layer: 'region', what: `incision in the vestibule, ${(INC_ABOVE_GUM * 10).toFixed(1)} mm above the attached gum, from the canine to the first molar`, ok: incisionPts.length > 4 && incLen > 1.5, value: incLen * 10, unit: 'mm long' });
  checks.push({ layer: 'region', what: 'vertical releases at both ends (canine, first molar), from the incision up to the flap\'s base: a trapezoid flap', ok: releaseLen > 0.4, value: releaseLen * 10, unit: 'mm' });
  checks.push({ layer: 'region', what: 'the incision runs through soft tissue lying on bone (not on a tooth or the attached gum)', ok: [...Array(NU + 1).keys()].filter(inFlapCol).every((i) => kind[i][NB] === 'bone' || kind[i][NB] === 'zyg') });

  // ---- the flap is peeled off the bone from its free edge (the incision) up to its base just above the foramen, and
  // rolled outwards there: each column bends about its own piece of the base, which follows the curve of the jaw
  // (src/surgery/motion.ts peelPoint: the same in the kit's checks and in the app's shader)
  const colOf = (u: number) => Math.round((NU * (u - U0)) / (U1 - U0));
  const frames: PeelFrame[] = [];
  {
    const h = Array.from({ length: NU + 1 }, (_, i) => V(pos, 3 * innerId[i][hingeJ]));
    const free = Array.from({ length: NU + 1 }, (_, i) => V(pos, 3 * innerId[i][NB]));
    let d = h.map((x, i) => free[i].clone().sub(x).normalize());
    let n = nrm.map((col) => col.slice(NB, hingeJ + 1).reduce((t, x) => t.add(x), new THREE.Vector3()).normalize());
    // one sheet of tissue: the directions change gently from column to column (the bone's bumps stay in its base)
    const soft = (a: THREE.Vector3[]) => a.map((x, i) => a[Math.max(0, i - 1)].clone().add(x).add(a[Math.min(NU, i + 1)]).normalize());
    for (let it = 0; it < 60; it++) [d, n] = [soft(d), soft(n)];
    for (let i = 0; i <= NU; i++) {
      // bending about a: from d towards the outside
      const a = new THREE.Vector3().crossVectors(d[i], n[i]).normalize();
      frames.push({ h: h[i], a, d: d[i].clone(), S: Math.max(0.05, free[i].clone().sub(h[i]).dot(d[i])) });
    }
  }
  const hP = frames.map((f) => f.h), hA = frames.map((f) => f.a);
  const hinge0 = hP[colOf(uInc0)], hinge1 = hP[colOf(uInc1)];
  const colOfVert = new Int32Array(pos.length / 3).fill(-1);
  for (let i = 0; i <= NU; i++) for (let j = 0; j < NR; j++) colOfVert[outerId[i][j]] = colOfVert[innerId[i][j]] = i;
  const turnPt = (k: number, p: THREE.Vector3, F: number, turn: number) => {
    const i = colOfVert[k];
    if (i < 0) return p.clone();
    return flapA[k] ? peelPoint(p, frames[i], turn, F) : p.clone();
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
  const AMAX = 2.8; // (≈ 160°: folded right up against the cheek, out of the way)
  const colOk = (i: number, A: number) => {
    for (let j = NB; j <= hingeJ; j++)
      for (const id of [outerId[i][j], innerId[i][j]]) {
        if (restBlocked.has(id)) continue;
        for (let s2 = 1; s2 <= 6; s2++) if (blocked(peelPoint(V(pos, 3 * id), frames[i], A, s2 / 6))) return false;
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
    for (let i = 1; i <= NU; i++) if (i !== i0) sm[i] = Math.min(sm[i], sm[i - 1] + DA); // (no ramp at the release)
    for (let i = NU - 1; i >= 0; i--) if (i !== i1) sm[i] = Math.min(sm[i], sm[i + 1] + DA);
  }
  // and eased: no kinks where the ramps meet the plateau
  for (let it = 0; it < 6; it++) {
    const c = sm.slice();
    for (let i = 1; i < NU; i++) sm[i] = Math.min(colA[i], i === i0 ? (2 * c[i] + c[i + 1]) / 3 : i === i1 ? (c[i - 1] + 2 * c[i]) / 3 : i === i0 - 1 || i === i1 + 1 ? c[i] : (c[i - 1] + 2 * c[i] + c[i + 1]) / 4);
  }
  for (let i = 0; i <= NU; i++)
    for (let j = NB; j <= hingeJ; j++) if (flapW(i, j)) for (const id of [outerId[i][j], innerId[i][j]]) turnA[id] = sm[i];
  for (const [d2, src] of wallSrc) {
    turnA[d2] = turnA[src];
    colOfVert[d2] = colOfVert[src];
  }
  let enter = 0;
  for (let k = 0; k < pos.length / 3; k++) if (flapA[k] && !restBlocked.has(wallSrc.get(k) ?? k) && blocked(turnPt(k, V(pos, 3 * k), 1, turnA[k]))) enter++;
  // the turn over the flap's middle third (its ends ramp down to the uncut tissue)
  const fc = [...Array(NU + 1).keys()].filter(inFlapCol);
  const flapCols = fc.slice(Math.floor(fc.length / 3), Math.ceil((2 * fc.length) / 3)).map((i) => sm[i]);
  const turnBest = flapCols.length ? Math.max(...flapCols) : 0;
  const turnMin = flapCols.length ? Math.min(...flapCols) : 0;
  checks.push({ layer: 'mechanics', what: `flap lifted up to the infra-orbital foramen and turned outwards (${((turnMin * 180) / Math.PI).toFixed(0)}–${((turnBest * 180) / Math.PI).toFixed(0)}°, middle third; free at both releases) without entering bone or a tooth (tissue pressed ≤ 0.3 mm against a bump next to its base allowed)`, ok: turnBest >= 1.2 && enter === 0, value: enter, unit: 'points inside bone' });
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
  // the same patch for the app: shared vertices with the bone's own smooth normals (its large facets do not show)
  const patchV = new Map<string, number>(), patchP: number[] = [], patchN: number[] = [], patchR: number[] = [], patchI: number[] = [];
  if (!mg.getAttribute('normal')) mg.computeVertexNormals();
  const mn = mg.getAttribute('normal');
  let nOf: (p: THREE.Vector3) => THREE.Vector3 = () => win!.n;
  const rho = (p: THREE.Vector3) => {
    const v = p.clone().sub(win!.c);
    return Math.hypot(v.dot(win!.tu) / win!.a, v.dot(win!.tv) / win!.b);
  };
  const EDGE = 0.045;
  const split = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
    const l = Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a));
    if (l <= EDGE) {
      // wound to face out of the bone (the window's side): the source mesh may wind inwards (mirrored left side)
      if (new THREE.Triangle(a, b, c).getNormal(new THREE.Vector3()).dot(win!.n) < 0) [b, c] = [c, b];
      for (const p of [a, b, c]) {
        soup.push(p.x, p.y, p.z);
        removeAt.push(rho(p));
        const key = `${p.x.toFixed(4)},${p.y.toFixed(4)},${p.z.toFixed(4)}`;
        let id = patchV.get(key);
        if (id === undefined) {
          patchV.set(key, (id = patchP.length / 3));
          const n = nOf(p);
          patchP.push(p.x, p.y, p.z);
          patchN.push(n.x, n.y, n.z);
          patchR.push(rho(p));
        }
        patchI.push(id);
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
    const T = new THREE.Triangle(tri[0], tri[1], tri[2]), bc = new THREE.Vector3();
    const ns = [0, 1, 2].map((k) => {
      const n = new THREE.Vector3().fromBufferAttribute(mn, mi.getX(3 * t + k));
      return n.dot(win!.n) < 0 ? n.negate() : n;
    });
    nOf = (p) => (T.getBarycoord(p, bc), ns[0].clone().multiplyScalar(bc.x).addScaledVector(ns[1], bc.y).addScaledVector(ns[2], bc.z).normalize());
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
  // rest: displaced away from the socket (the case for opening the sinus from the front — a tip right above the
  // socket is first sought through the socket): on the sinus floor 8–14 mm in front of the socket, towards the window
  const apexP = tpts.reduce((hi, p) => (p.y > hi.y ? p : hi), tpts[0]);
  let floor = new THREE.Vector3(0, Infinity, 0);
  for (let k = 0; k < sinus.pos.length / 3; k++) {
    const p = V(sinus.pos, 3 * k);
    const dh = Math.hypot(p.x - apexP.x, p.z - apexP.z);
    if (dh >= 0.8 && dh <= 1.4 && p.z > apexP.z && p.y < floor.y) floor = p;
  }
  const fromSocket = Math.hypot(floor.x - apexP.x, floor.z - apexP.z);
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
  checks.push({ layer: 'anatomy', what: `root tip lies inside the sinus on its floor, displaced ${(fromSocket * 10).toFixed(0)} mm forward from the socket of ${spec.tooth} (out of reach through the socket)`, ok: outAtRest === 0 && fromSocket >= 0.8, value: restP.distanceTo(floor) * 10, unit: 'mm from the floor point' });
  // way out: to just behind the window, then straight out through it
  const centreIn = sinus.bvh.raycastFirst(new THREE.Ray(win.c.clone(), win.n.clone().negate()), THREE.DoubleSide);
  const behind = win.c.clone().addScaledVector(win.n, -(centreIn ? centreIn.distance : win.bone) - 0.2);
  const outside = win.c.clone().addScaledVector(win.n, 0.9);
  // lifted off the floor first (the floor dips between the roots' bulges), then across to just behind the window
  const insideShare = (a2: THREE.Vector3, b2: THREE.Vector3) => {
    let n2 = 0;
    for (let k = 0; k <= 20; k++) if (inSinus(a2.clone().lerp(b2, k / 20))) n2++;
    return n2 / 21;
  };
  let via = restP.clone(), wayInside = insideShare(restP, behind);
  for (let h = 0.1; h <= 1.5 && wayInside < 0.98; h += 0.05)
    for (const k2 of [0, 0.2, 0.4]) {
      const v2 = restP.clone().lerp(behind, k2).add(new THREE.Vector3(0, h, 0));
      const sh = Math.min(insideShare(restP, v2), insideShare(v2, behind));
      if (sh > wayInside) [via, wayInside] = [v2, sh];
      if (wayInside >= 0.98) break;
    }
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
        sutures.push({ p: r3(p), n: r3(incN[k]), t: r3(t) });
        break;
      }
      acc += l;
    }
  }

  // ---- numb: the quadrant's teeth (26 is gone) and the nerves of the area
  const numb = m.structures
    .filter((s) => s.side === side && ((s.system === 'teeth' && s.fdi && Math.floor(s.fdi / 10) === q && s.id !== toothId) || /^(infra_orbital|anterior_superior_alveolar|middle_superior_alveolar|posterior_superior_alveolar)_nerve/.test(s.id)))
    .map((s) => s.id);

  // ---- the injections, one after the other: an infra-orbital block (from the vestibule over the first premolar, up
  // along the tooth's long axis to just in front of the foramen) and a posterior superior alveolar block (from the
  // vestibule over the second molar, up, back and in, round the tuberosity to the nerve). Each needle's whole way in is
  // checked clear of bone and teeth, and its syringe clear of the lower jaw and teeth.
  const lowerObs = [m.bvh('mandible'), ...m.structures.filter((s) => s.fdi && Math.floor(s.fdi / 10) >= 3).map((s) => m.bvh(s.id))];
  const inLower = lowerObs.map((b) => insideOf(b));
  const segClear = (a2: THREE.Vector3, b2: THREE.Vector3, test: (p: THREE.Vector3) => boolean) => {
    const n2 = Math.max(2, Math.ceil(a2.distanceTo(b2) / 0.04));
    for (let k = 0; k <= n2; k++) if (test(a2.clone().lerp(b2, k / n2))) return false;
    return true;
  };
  const hitLower = (p: THREE.Vector3) => inLower.some((f) => f(p));
  const SHAFT = 0.8, BARREL = 3.2; // the renderer draws the needle 8 mm beyond the entry, then the 32 mm syringe
  const needleOk = (entry: THREE.Vector3, tip: THREE.Vector3) => {
    if (blocked(tip) || !segClear(entry, tip, blocked)) return false;
    const back = entry.clone().sub(tip).normalize();
    const hub = entry.clone().addScaledVector(back, SHAFT);
    return segClear(entry, hub.clone().addScaledVector(back, BARREL), (p) => hitLower(p) || blocked(p));
  };
  const nerveDist = (id: string) => {
    const b = m.bvh(id);
    return (p: THREE.Vector3) => (b.closestPointToPoint(p, tmp), tmp.distance);
  };
  type Inj = { entry: THREE.Vector3; tip: THREE.Vector3; d: number };
  const injections: { label: string; entry: Vec3; tip: Vec3; barrel: Vec3 }[] = [];
  // infra-orbital block
  {
    const dION = nerveDist(ionId);
    const u24 = uOfTooth(q * 10 + 4);
    const fa = archAt(u24);
    let best: Inj | null = null;
    for (const du of [0, -0.02, 0.02, -0.04, 0.04])
      for (const out of [0.2, 0.35, 0.5, 0.7]) {
        const h = surfaceHit(u24 + du, incY(colOf(u24 + du)) - 0.05);
        if (!h) continue;
        const entry = h.point.clone().addScaledVector(h.n, out);
        for (const o1 of [0.08, 0.12, 0.18, 0.25])
          for (const o2 of [0, 0.06, 0.12]) {
            const tip = foramen.clone().addScaledVector(fa.b, o1).add(new THREE.Vector3(0, -o2, 0));
            const L = tip.distanceTo(entry);
            if (L < 1 || L > 2.4 || !needleOk(entry, tip)) continue;
            const d = o1 + o2 + Math.abs(du) + out * 0.2;
            if (!best || d < best.d) best = { entry, tip, d };
          }
      }
    checks.push({ layer: 'mechanics', what: 'infra-orbital block: the needle reaches the foramen from the vestibule over the first premolar without touching bone or teeth (syringe clear of the lower jaw)', ok: !!best });
    if (best) {
      checks.push({ layer: 'anatomy', what: 'infra-orbital block: needle tip ↔ foramen (just in front of it, not in the canal)', ok: best.tip.distanceTo(foramen) <= 0.35, value: best.tip.distanceTo(foramen) * 10, unit: 'mm' });
      checks.push({ layer: 'anatomy', what: 'infra-orbital block: needle tip ↔ infra-orbital nerve', ok: dION(best.tip) < 0.4, value: dION(best.tip) * 10, unit: 'mm' });
      injections.push({ label: 'infra-orbital block', entry: r3(best.entry), tip: r3(best.tip), barrel: r3(best.entry.clone().addScaledVector(best.entry.clone().sub(best.tip).normalize(), SHAFT + BARREL)) });
    }
  }
  // posterior superior alveolar block
  {
    const psaId = `posterior_superior_alveolar_nerve_${side}`;
    const dPSA = nerveDist(psaId);
    const medial = new THREE.Vector3(side === 'left' ? -1 : 1, 0, 0);
    const up = new THREE.Vector3(0, 1, 0), backW = new THREE.Vector3(0, 0, -1);
    let best: Inj | null = null;
    for (const uu of [1, 0.97, 0.94])
      for (const out of [0.2, 0.35, 0.5]) {
        const h = surfaceHit(uu, gumTop[NU] + INC_ABOVE_GUM);
        if (!h) continue;
        const entry = h.point.clone().addScaledVector(h.n, out);
        for (let a1 = 20; a1 <= 70; a1 += 5)
          for (let a2 = 0; a2 <= 60; a2 += 10)
            for (const L of [1.2, 1.4, 1.6, 1.8]) {
              // up by a1 from the horizontal, turned in by a2 from straight back
              const r1 = (a1 * Math.PI) / 180, r2 = (a2 * Math.PI) / 180;
              const dir = backW.clone().multiplyScalar(Math.cos(r2)).addScaledVector(medial, Math.sin(r2)).multiplyScalar(Math.cos(r1)).addScaledVector(up, Math.sin(r1)).normalize();
              const tip = entry.clone().addScaledVector(dir, L);
              const dn = dPSA(tip);
              if (dn < 0.08 || dn > 0.45) continue;
              if (!needleOk(entry, tip)) continue;
              const d = Math.abs(dn - 0.2) + Math.abs(a1 - 45) / 200 + Math.abs(a2 - 45) / 200 + Math.abs(L - 1.6) / 4;
              if (!best || d < best.d) best = { entry, tip, d };
            }
      }
    checks.push({ layer: 'mechanics', what: 'posterior superior alveolar block: the needle passes up, back and in round the tuberosity without touching bone or teeth (syringe clear of the lower jaw)', ok: !!best });
    if (best) {
      checks.push({ layer: 'anatomy', what: 'posterior superior alveolar block: needle tip ↔ the nerve (1–4.5 mm: close, not in it)', ok: dPSA(best.tip) >= 0.08 && dPSA(best.tip) <= 0.45, value: dPSA(best.tip) * 10, unit: 'mm' });
      checks.push({ layer: 'anatomy', what: 'posterior superior alveolar block: depth of the needle (about 16 mm)', ok: best.tip.distanceTo(best.entry) >= 1.1 && best.tip.distanceTo(best.entry) <= 1.9, value: best.tip.distanceTo(best.entry) * 10, unit: 'mm' });
      injections.push({ label: 'posterior superior alveolar block', entry: r3(best.entry), tip: r3(best.tip), barrel: r3(best.entry.clone().addScaledVector(best.entry.clone().sub(best.tip).normalize(), SHAFT + BARREL)) });
    }
  }

  // ---- instruments that handle the flap, at the column over the window: the periosteal elevator under the flap's
  // free edge while it is raised (its tip on the edge's inner side, against the bone), the retractor holding the raised
  // flap up (its blade on the flap's outer surface near the free edge)
  const iWin = [...Array(NU + 1).keys()].filter(inFlapCol).sort((x, y) => base[x][NB].distanceTo(win.c) - base[y][NB].distanceTo(win.c))[0];
  const edgeAt = (F: number) => {
    const o = outerId[iWin][NB], i2 = innerId[iWin][NB];
    const po = turnPt(o, V(pos, 3 * o), F, turnA[o]), pi = turnPt(i2, V(pos, 3 * i2), F, turnA[i2]);
    return { inner: pi, outer: po, n: po.clone().sub(pi).normalize() };
  };
  // the elevator works at the peeling front: its tip between flap and bone, where the tissue still holds, the hollow of
  // its blade towards the bone; n = out of the bone there, d = down along the bone (towards the free edge)
  const elevator = Array.from({ length: 11 }, (_, k) => {
    const f = frames[iWin], sf = peelFront(k / 10, f.S);
    const j = Math.round(hingeJ - ((hingeJ - NB) * Math.min(1, sf / f.S)));
    return { p: r3(V(pos, 3 * innerId[iWin][j]).addScaledVector(nrm[iWin][j], 0.01).addScaledVector(f.d, 0.12)), n: r3(nrm[iWin][j]), d: r3(f.d) };
  });
  const e1 = edgeAt(1);
  // the retractor: its blade in front of the raised flap (on its raw side), holding it up against the cheek
  const jR = Math.round(NB + (hingeJ - NB) * 0.35), oR = outerId[iWin][jR], iR = innerId[iWin][jR];
  const rI = turnPt(iR, V(pos, 3 * iR), 1, turnA[iR]), rN = rI.clone().sub(turnPt(oR, V(pos, 3 * oR), 1, turnA[oR])).normalize();
  const retractor = { p: r3(rI.clone().addScaledVector(rN, 0.1)), n: r3(rN), up: r3(e1.outer.clone().sub(hP[iWin]).normalize()), along: r3(hA[iWin]) };
  checks.push({ layer: 'mechanics', what: 'retractor blade on the raised flap stays clear of the window (the flap is held away from the bone being drilled)', ok: rI.distanceTo(win.c) > Math.max(win.a, win.b) + 0.2, value: rI.distanceTo(win.c) * 10, unit: 'mm from the window centre' });

  // ---- the socket of 26 (the tooth is out; its root tip is in the sinus) and the roots of its neighbours: the part
  // of each tooth above the gum line, in the bone. The socket is the roots' surface turned inside out (it is looked
  // into); the neighbours' roots are shown through the bone where the sinus floor and the window are planned.
  const rootPart = (id: string, n: number, inside: boolean) => {
    const a2 = geoArrays(m.geometries.get(id)!);
    const yCut = gumTop[Math.max(0, Math.min(NU, colOf(uOfTooth(n))))] + 0.05;
    const out: number[] = [];
    for (let t = 0; t < a2.tris.length; t += 3) {
      const tri = [a2.tris[t], a2.tris[t + 1], a2.tris[t + 2]];
      if (!tri.every((k2) => a2.pos[3 * k2 + 1] > yCut)) continue;
      for (const k2 of inside ? [tri[0], tri[2], tri[1]] : tri) out.push(a2.pos[3 * k2], a2.pos[3 * k2 + 1], a2.pos[3 * k2 + 2]);
    }
    return out;
  };
  const socketLining = rootPart(toothId, spec.tooth, true);
  const neighbourRoots = spec.teeth.flatMap((n) => rootPart(byFdi.get(n)!, n, false));
  checks.push({ layer: 'region', what: `the socket of ${spec.tooth} (its roots' shape, open to the sinus where the tip went through) and the roots of ${spec.teeth.join(', ')} drawn`, ok: socketLining.length > 900 && neighbourRoots.length > 900 * spec.teeth.length });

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
    // inside: lifted off the floor (0 → 0.35), to just behind the window (→ 0.7), then out through it (0.7 → 1)
    if (t <= 0.35) return restP.clone().lerp(via, smooth(0, 0.35, t));
    if (t <= 0.7) return via.clone().lerp(behind, smooth(0.35, 0.7, t));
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
        const fdis = [3, 4, 5].map((n) => q * 10 + n); // (27 lies behind them from the front)
        // the cheek side of their crowns (the roots are in the bone; the palatal side faces away from any view here)
        const crowns = fdis.map((n) => {
          const a2 = meshOf(byFdi.get(n)!);
          const fr = toothFrame(n, centres)!;
          const cc = V(centres[n]), bd = V(fr.buccal);
          const keepT: number[] = [];
          for (let t = 0; t < a2.tris.length; t += 3) {
            const tri = [0, 1, 2].map((k2) => V(a2.pos, 3 * a2.tris[t + k2]));
            if (tri.every((p2) => p2.y < gumTop[NU >> 1] - 0.15) && tri[0].clone().add(tri[1]).add(tri[2]).divideScalar(3).sub(cc).dot(bd) > 0) keepT.push(a2.tris[t], a2.tris[t + 1], a2.tris[t + 2]);
          }
          return { pos: a2.pos, tris: keepT };
        });
        add('numb', `the upper left teeth going numb (${fdis.join(', ')}, cheek side)`, mid, surfaceTarget(mergeArrays(crowns)), fdis.map((n) => byFdi.get(n)!), fdis.map((n) => `tooth:${n}`));
      }
      if (k === 'needle' && (next.needle ?? 0) > (prev.needle ?? 0))
        injections.forEach((inj, ii) => {
          // the needle while it is held in (its way in from the mucosa; the tip of a block lies deep, behind bone)
          // the syringe and the needle up to where it disappears into the tissue
          const e = V(inj.entry), t2 = V(inj.tip), bar = V(inj.barrel);
          const ps = [...Array.from({ length: 12 }, (_, j) => bar.clone().lerp(e, j / 11)), ...Array.from({ length: 5 }, (_, j) => e.clone().lerp(t2, (0.4 * (j + 1)) / 5))];
          add(`needle${ii}`, `syringe and needle: ${inj.label}`, { ...next, numb: 0, needle: (ii + 0.6) / injections.length }, curveTarget(ps), [], ['needle']);
        });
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
    bone: { source: maxId, sourceTris: mi.count / 3, drop: store('u32', drop), patchPos: store('f32', patchP), patchRemoveAt: store('f32', patchR), patchIdx: store('u32', patchI), patchNrm: store('f32', patchN) },
    tissue: {
      pos: store('f32', pos),
      tris: store('u32', tris),
      flap: store('f32', flapA),
      bend: store('f32', bendA),
      raw: store('f32', rawA),
      owner: store('f32', new Float32Array(pos.length / 3)),
      peel: store('f32', new Float32Array(3)),
      turn: store('f32', turnA),
      fade: store('f32', fadeA),
      hingeD: store('f32', (() => { const a2 = new Float32Array((pos.length / 3) * 4); for (let k = 0; k < pos.length / 3; k++) { const f = frames[Math.max(0, colOfVert[k])]; a2.set([f.d.x, f.d.y, f.d.z, f.S], 4 * k); } return a2; })()),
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
      tools: { elevator, retractor },
      socket: store('f32', socketLining),
      roots: store('f32', neighbourRoots),
      fragment: { pos: store('f32', fragPos), tris: store('u32', fragTris), rest: r3(restP), quat: [restQ.x, restQ.y, restQ.z, restQ.w].map((x) => +x.toFixed(5)) as [number, number, number, number], via: r3(via), behind: r3(behind), out: r3(outside) },
    },
    needle: null,
    needles: injections,
    numb,
    sutures,
    views: vis.views,
  };
  const all: KitCheck[] = [...checks, ...vis.checks];
  return { kit, checks: all, stats: { sinusMl: +sinus.volume.toFixed(1), windowMm: +(win.a * 20).toFixed(1), turnDeg: +((turnBest * 180) / Math.PI).toFixed(0) } };
}

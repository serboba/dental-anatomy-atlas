// Root-end surgery (apicoectomy), measured and checked on the atlas model.
//
// Built and checked:
//   - the gum over the front of the upper jaw as a shell (own gum below, mucoperiosteum on the bone above), with a
//     scalloped cut in the attached gum (submarginal), a release at each end, and a flap that peels up off the bone
//   - the root: its long axis, the cut 3 mm from the tip at a right angle to it, the outline of the cut face, the canal
//   - the bone window: a round hole over the tip, its hollow (crypt) inside the bone, clear of the neighbours' roots
//   - the ultrasonic tip (3 mm long) fits between cut face and window edge; its cavity stays inside the root
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { toothFrame, type Vec3 } from '../../src/anatomy/frame.ts';
import { VISUAL_ORDER, midState, type BinRef, type KitCheck, type SurgeryKit, type VisualState } from '../../src/surgery/kit.ts';
import { peelFront, peelPoint, type PeelFrame } from '../../src/surgery/motion.ts';
import type { SurgeryDef } from '../../src/surgery/types.ts';
import type { Model } from '../scene/model.ts';
import { jawGum, mergeArrays } from './common.ts';
import type { Check } from './field.ts';
import { insideOf } from './mechanics.ts';
import { curveTarget, geoArrays, planViews, resolvedGuide, surfaceTarget, type Part, type Target } from './views.ts';

const r3 = (v: THREE.Vector3): Vec3 => [+v.x.toFixed(4), +v.y.toFixed(4), +v.z.toFixed(4)];
const V = (a: readonly number[] | ArrayLike<number>, i = 0) => new THREE.Vector3(a[i], a[i + 1], a[i + 2]);
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const deg = (x: number) => (x * Math.PI) / 180;

const CUT = 0.3; // root end removed (cm)
const WINDOW = 0.24; // radius of the bone window: 4.8 mm wide
const CAVITY_R = 0.04; // root-end cavity: 0.8 mm wide, 3 mm deep (the model's root is slim there)
const CAVITY = 0.3;
const TISSUE = 0.12; // gum and periosteum over the bone (cm)
const ABOVE = 0.4; // the cut lies this far above the gum margin
const LESION = 0.19;

export function buildApical(m: Model, d: SurgeryDef, store: (type: 'f32' | 'u32', data: ArrayLike<number>) => BinRef) {
  const spec = d.apical!;
  const checks: Check[] = [];
  const byFdi = new Map(m.structures.filter((s) => s.fdi).map((s) => [s.fdi!, s.id]));
  const toothId = byFdi.get(spec.tooth)!;
  const side = m.byId.get(toothId)!.side as 'left' | 'right';
  const q = Math.floor(spec.tooth / 10);
  const maxId = `maxilla_${side}`, otherMax = `maxilla_${side === 'left' ? 'right' : 'left'}`;
  const upperTeeth = m.structures.filter((s) => s.fdi && Math.floor(s.fdi / 10) <= 2 && s.id !== toothId).map((s) => s.id);
  const centres = m.toothCentres();
  const fr = toothFrame(spec.tooth, centres)!;
  const B = V(fr.buccal).setY(0).normalize(), UP = new THREE.Vector3(0, 1, 0);
  const [mesId, disId] = [byFdi.get(spec.neighbours[0])!, byFdi.get(spec.neighbours[1])!];
  const maxB = m.bvh(maxId), gumB = m.bvh('gingiva'), toothB = m.bvh(toothId);
  const inBone = insideOf(maxB), inTooth = insideOf(toothB);
  const tmp = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 };
  const dist = (b: MeshBVH, p: THREE.Vector3) => (b.closestPointToPoint(p, tmp), tmp.distance);
  const mm = (x: number) => (x * 10).toFixed(1);

  // ---- the root: axis (towards the tip), tip, cut plane
  const N = m.longAxis(toothId).clone().normalize();
  if (N.y < 0) N.negate();
  const tg = geoArrays(m.geometries.get(toothId)!);
  let apex = new THREE.Vector3(), hi = -Infinity;
  for (let k = 0; k < tg.pos.length; k += 3) {
    const p = V(tg.pos, k), h = p.dot(N);
    if (h > hi) [apex, hi] = [p, h];
  }
  /** outline of the root at a height below the tip: points round its middle, and that middle */
  const slice = (below: number) => {
    const h = hi - below, pts: THREE.Vector3[] = [];
    for (let t = 0; t < tg.tris.length; t += 3) {
      const tr = [0, 1, 2].map((k) => V(tg.pos, 3 * tg.tris[t + k]));
      for (let k = 0; k < 3; k++) {
        const a = tr[k], b = tr[(k + 1) % 3], da = a.dot(N) - h, db = b.dot(N) - h;
        if (da < 0 !== db < 0) pts.push(a.clone().lerp(b, da / (da - db)));
      }
    }
    const c = pts.reduce((a, p) => a.add(p), new THREE.Vector3()).divideScalar(Math.max(1, pts.length));
    return { pts, c };
  };
  // directions in the cut plane: Q out of the bone (towards the cheek), U sideways
  const Q = B.clone().addScaledVector(N, -B.dot(N)).normalize(), U = new THREE.Vector3().crossVectors(N, Q).normalize();
  const K = 48;
  const outlineAt = (below: number) => {
    const { pts, c } = slice(below);
    const rad = Array<number>(K).fill(0);
    for (const p of pts) {
      const v = p.clone().sub(c), k = Math.round(((Math.atan2(v.dot(U), v.dot(Q)) + 2 * Math.PI) / (2 * Math.PI)) * K) % K;
      rad[k] = Math.max(rad[k], Math.hypot(v.dot(U), v.dot(Q)));
    }
    // directions without a point: between the nearest ones that have one
    const full = rad.map((r0, k) => {
      if (r0) return r0;
      let a = 1, b = 1;
      while (!rad[(k + a) % K]) a++;
      while (!rad[(k - b + K) % K]) b++;
      return (rad[(k + a) % K] * b + rad[(k - b + K) % K] * a) / (a + b);
    });
    return { c, rad: full };
  };
  const cut = outlineAt(CUT);
  const P0 = cut.c.clone();
  checks.push({ layer: 'region', what: `cut face of ${spec.tooth}, 3 mm from the tip at a right angle to the root: width of the root there`, ok: Math.min(...cut.rad) > 0.065, value: 20 * (cut.rad.reduce((a, b) => a + b, 0) / K), unit: 'mm' });
  // the canal (schematic: through the middle of the root); the old root filling ends short of the tip
  const canal: THREE.Vector3[] = [];
  for (let b = 0.11; b <= 1.75; b += 0.08) canal.push(slice(b).c);
  for (let it = 0; it < 4; it++) for (let k = 1; k < canal.length - 1; k++) canal[k].copy(canal[k - 1].clone().add(canal[k + 1]).add(canal[k].clone().multiplyScalar(2)).multiplyScalar(0.25));
  // the root-end cavity: along the canal from the cut face
  const deepC = slice(CUT + CAVITY).c, cavD = deepC.clone().sub(P0).normalize();
  let wallMin = Infinity;
  for (let t = 0; t <= 1; t += 0.25) wallMin = Math.min(wallMin, dist(toothB, P0.clone().lerp(deepC, t).addScaledVector(N, -0.02)) - CAVITY_R);
  checks.push({ layer: 'anatomy', what: 'root-end cavity (0.8 mm wide, 3 mm deep, in line with the canal): dentin left round it ≥ 0.4 mm', ok: wallMin >= 0.04, value: wallMin * 10, unit: 'mm' });

  // ---- the front of the jaw as columns (angle ph round an upright line behind the teeth) × height y
  const O = V(centres[spec.tooth]).setY(0).addScaledVector(B, -1.9);
  const dirAt = (ph: number) => B.clone().applyAxisAngle(UP, ph);
  const at = (ph: number, y: number, r: number) => O.clone().setY(y).addScaledVector(dirAt(ph), r);
  const polar = (p: THREE.Vector3) => {
    const v = p.clone().sub(O).setY(0);
    return { ph: Math.atan2(v.clone().cross(B).dot(UP) * -1, v.dot(B)), y: p.y, r: v.length() };
  };
  const first = (bvh: MeshBVH, ph: number, y: number) => {
    const h = bvh.raycastFirst(new THREE.Ray(at(ph, y, 3.4), dirAt(ph).negate()), THREE.DoubleSide);
    return h && h.distance < 2.4 ? 3.4 - h.distance : NaN;
  };
  const mxB = m.bvh(otherMax);
  const firstBone = (ph: number, y: number) => {
    const a = first(maxB, ph, y), b = first(mxB, ph, y);
    return Number.isFinite(a) && Number.isFinite(b) ? Math.max(a, b) : Number.isFinite(a) ? a : b;
  };
  const NU = 120, PH = deg(56);
  const phOf = (i: number) => mix(-PH, PH, i / NU);
  const cols = [...Array(NU + 1).keys()];
  // the gum margin over each column: lowest height at which the gum lies in front of the teeth
  const toothBs = [...upperTeeth, toothId].map((id) => m.bvh(id));
  const margin = cols.map((i) => {
    let y = 0.7;
    for (; y > -0.6; y -= 0.02) {
      const g = first(gumB, phOf(i), y), t = Math.max(...toothBs.map((b) => first(b, phOf(i), y)).map((x) => (Number.isFinite(x) ? x : 0)));
      if (!Number.isFinite(g) || g < t) break;
    }
    return y + 0.02;
  });
  const relax = (a: number[], n: number) => {
    let x = a.slice();
    for (let it = 0; it < n; it++) x = x.map((v, i) => ((x[i - 1] ?? v) + 2 * v + (x[i + 1] ?? v)) / 4);
    return x;
  };
  const m1 = relax(margin, 6), m2 = relax(margin, 160);
  // the cut follows the margin's curves, flattened; at least 2 mm of gum stays below it everywhere
  const incY0 = cols.map((i) => m2[i] + ABOVE + 0.55 * (m1[i] - m2[i]));
  const lift = Math.max(0, ...cols.slice(24, -24).map((i) => margin[i] + 0.2 - incY0[i]));
  const incY = relax(incY0.map((y) => y + lift), 4);

  const apexP = polar(apex);
  const YH = apex.y + 0.62, YT = YH + 0.55; // the flap's base; the shell's upper border
  const NB = 9, NA = 60, NR = NB + NA + 2; // rows: margin … cut | cut … top (the cut's row twice)
  const yOf = (i: number, j: number) => (j <= NB ? mix(margin[i], incY[i], j / NB) : mix(incY[i], YT, (j - NB - 1) / NA));
  const boneR: number[][] = [], rawR: number[][] = [], gumR: number[][] = [];
  for (const i of cols) {
    const ph = phOf(i), raw: number[] = [], bone: number[] = [], gum: number[] = [];
    for (let j = 0; j < NR; j++) {
      const y = yOf(i, j);
      const b = firstBone(ph, y), g = first(gumB, ph, y), t = Math.max(0, ...toothBs.map((x) => first(x, ph, y)).filter(Number.isFinite));
      const prev = bone[j - 1];
      let r = Number.isFinite(b) ? b : NaN;
      if (y < 0.62) {
        // near the necks the bone's own surface starts only here and there: a hair under the gum, or the root
        if (!(r > (Number.isFinite(g) ? g : 0) - 0.22)) r = Number.isFinite(g) ? Math.max(g - 0.07, t + 0.01) : prev ?? t + 0.01;
      } else if (!(r > prev - 0.09 && r < prev + 0.12)) r = prev; // (the opening of the nose: carried on upwards)
      else raw[j] = b;
      bone.push(r);
      gum.push(Number.isFinite(g) && g > r - 0.01 && g < r + 0.4 ? g : NaN);
    }
    rawR.push(raw);
    boneR.push(bone);
    gumR.push(gum);
  }
  const blur = (g: number[][], n: number) => {
    for (let it = 0; it < n; it++) {
      const c = g.map((x) => x.slice());
      for (let i = 0; i <= NU; i++)
        for (let j = 0; j < NR; j++) {
          const lo = j === NB + 1 ? NB - 1 : Math.max(0, j - 1), up = j === NB ? NB + 2 : Math.min(NR - 1, j + 1);
          g[i][j] = (c[Math.max(0, i - 1)][j] + c[Math.min(NU, i + 1)][j] + c[i][lo] + c[i][up] + 4 * c[i][j]) / 8;
        }
      for (let i = 0; i <= NU; i++) g[i][NB] = g[i][NB + 1] = (g[i][NB] + g[i][NB + 1]) / 2;
    }
  };
  blur(boneR, 8);
  for (const i of cols) for (let j = 0; j < NR; j++) if (rawR[i][j] !== undefined) boneR[i][j] = Math.max(boneR[i][j], rawR[i][j]);
  // solid part of the shell; it fades out into the model's own gum (below, at the sides) and the face (above)
  const fade = (i: number, j: number) => {
    // (above the model's own gum it is the inside of lip and cheek: there it fades slowly, without an edge)
    const y = yOf(i, j), e = Math.min(i, NU - i) / mix(12, 26, smooth(0.9, 1.5, y));
    return smooth(0, 1, e) * smooth(-0.01, 0.06, y - margin[i]) * (1 - smooth(YT - 0.42, YT, y));
  };
  const outR = boneR.map((c, i) => c.map((r, j) => {
    const g = gumR[i][j], own = Number.isFinite(g) ? Math.max(g, r + 0.03) + 0.006 : r + 0.03;
    return mix(own, Math.max(own, r + TISSUE), smooth(0.2, 1, fade(i, j)));
  }));
  blur(outR, 8);
  for (const i of cols) for (let j = 0; j < NR; j++) {
    const g = gumR[i][j], w = smooth(0.1, 0.9, fade(i, j)), own = Number.isFinite(g) ? Math.max(g, boneR[i][j] + 0.03) + 0.006 : outR[i][j];
    outR[i][j] = Math.max(mix(own, outR[i][j], w), boneR[i][j] + 0.035);
  }

  // ---- the shell: outer + inner layer, the cut's row double; the flap is everything above the cut between the releases
  const HALF = deg(27);
  const phC = apexP.ph * 0.5;
  const i0 = cols.find((i) => phOf(i) >= phC - HALF)!, i1 = cols.filter((i) => phOf(i) <= phC + HALF).pop()!;
  const inCut = (i: number) => i >= i0 && i <= i1;
  const jH = NB + 1 + Math.round((NA * (YH - incY[(i0 + i1) >> 1])) / (YT - incY[(i0 + i1) >> 1]));
  const isFlap = (i: number, j: number) => inCut(i) && j > NB && j <= jH;
  const pos: number[] = [], flapA: number[] = [], rawA: number[] = [], fadeA: number[] = [], turnA: number[] = [], colOf: number[] = [];
  const push = (p: THREE.Vector3, flap: number, raw: number, fd: number, col: number) => {
    pos.push(p.x, p.y, p.z);
    flapA.push(flap);
    rawA.push(raw);
    fadeA.push(fd);
    turnA.push(0);
    colOf.push(col);
    return pos.length / 3 - 1;
  };
  const pO = (i: number, j: number) => at(phOf(i), yOf(i, j), outR[i][j]), pI = (i: number, j: number) => at(phOf(i), yOf(i, j), boneR[i][j] + 0.014);
  const OU: number[][] = [], IN: number[][] = [];
  for (const i of cols) {
    OU.push([]);
    IN.push([]);
    for (let j = 0; j < NR; j++) {
      OU[i].push(push(pO(i, j), +isFlap(i, j), 0, fade(i, j), i));
      IN[i].push(push(pI(i, j), +isFlap(i, j), 1, fade(i, j), i));
    }
  }
  const stillO = new Map<string, number>(), stillI = new Map<string, number>();
  for (const i of [i0, i1]) for (let j = NB + 1; j <= jH; j++) {
    stillO.set(`${i},${j}`, push(pO(i, j), 0, 0, 1, i));
    stillI.set(`${i},${j}`, push(pI(i, j), 0, 1, 1, i));
  }
  const tris: number[] = [];
  const quad = (a: number, b: number, c: number, e: number, flip: boolean) => (flip ? tris.push(a, c, b, b, c, e) : tris.push(a, b, c, b, e, c));
  const flip = (() => {
    const i = NU >> 1, a = V(pos, 3 * OU[i][20]), b = V(pos, 3 * OU[i + 1][20]), c = V(pos, 3 * OU[i][21]);
    return new THREE.Vector3().crossVectors(b.sub(a), c.sub(a)).dot(dirAt(phOf(i))) < 0;
  })();
  for (let i = 0; i < NU; i++)
    for (let j = 0; j < NR - 1; j++) {
      if (j === NB) continue;
      const beyond = (i === i0 - 1 || i === i1) && j > NB && j < jH;
      const o = (x: number, y: number) => (beyond && stillO.get(`${x},${y}`)) || OU[x][y];
      const n = (x: number, y: number) => (beyond && stillI.get(`${x},${y}`)) || IN[x][y];
      quad(o(i, j), o(i + 1, j), o(i, j + 1), o(i + 1, j + 1), flip);
      quad(n(i, j), n(i + 1, j), n(i, j + 1), n(i + 1, j + 1), !flip);
    }
  const src = new Map<number, number>();
  const dup = (k: number) => {
    const x = push(V(pos, 3 * k), flapA[k], rawA[k], fadeA[k], colOf[k]);
    src.set(x, k);
    return x;
  };
  const wall = (...v: number[]) => {
    const [a, b, c, e] = v.map(dup);
    tris.push(a, c, b, b, c, e);
  };
  for (let i = i0; i < i1; i++) for (const j of [NB, NB + 1]) wall(OU[i][j], OU[i + 1][j], IN[i][j], IN[i + 1][j]);
  for (const i of [i0, i1]) for (let j = NB + 1; j < jH; j++) {
    wall(OU[i][j], OU[i][j + 1], IN[i][j], IN[i][j + 1]);
    wall(...[`${i},${j}`, `${i},${j + 1}`].map((k) => stillO.get(k)!), ...[`${i},${j}`, `${i},${j + 1}`].map((k) => stillI.get(k)!));
  }

  // ---- the flap peels off the bone from the cut upwards
  const soft = (a: THREE.Vector3[]) => a.map((x, i) => a[Math.max(0, i - 1)].clone().add(x).add(a[Math.min(NU, i + 1)]).normalize());
  const base = cols.map((i) => pI(i, jH)), free = cols.map((i) => pI(i, NB + 1));
  let dd = base.map((x, i) => free[i].clone().sub(x).normalize()), nn = cols.map((i) => dirAt(phOf(i)));
  for (let it = 0; it < 30; it++) [dd, nn] = [soft(dd), soft(nn)];
  const frames: PeelFrame[] = cols.map((i) => ({ h: base[i], a: new THREE.Vector3().crossVectors(dd[i], nn[i]).normalize(), d: dd[i], S: Math.max(0.05, free[i].clone().sub(base[i]).dot(dd[i])) }));
  const teethIn = [mesId, disId, toothId].map((id) => [insideOf(m.bvh(id)), m.bvh(id)] as const);
  const PRESS = 0.03;
  const blocked = (p: THREE.Vector3) => (inBone(p) && dist(maxB, p) > PRESS) || teethIn.some(([f, b]) => f(p) && dist(b, p) > PRESS);
  const rest = new Set<number>();
  for (let k = 0; k < pos.length / 3; k++) if (flapA[k] && blocked(V(pos, 3 * k))) rest.add(k);
  const AMAX = deg(152);
  const colA = cols.map((i) => {
    if (!inCut(i)) return 0;
    const ids = Array.from({ length: Math.floor((jH - NB) / 3) }, (_, k) => NB + 1 + 3 * k).flatMap((j) => [OU[i][j], IN[i][j]]).filter((k) => !rest.has(k));
    for (let A = AMAX; A > 0; A -= 0.08) if (ids.every((k) => [1, 2, 3, 4, 5, 6].every((x) => !blocked(peelPoint(V(pos, 3 * k), frames[i], A, x / 6))))) return A;
    return 0;
  });
  const turn = colA.slice();
  for (let it = 0; it < 2; it++) {
    for (let i = i0 + 1; i <= i1; i++) turn[i] = Math.min(turn[i], turn[i - 1] + 0.12);
    for (let i = i1 - 1; i >= i0; i--) turn[i] = Math.min(turn[i], turn[i + 1] + 0.12);
  }
  for (let it = 0; it < 8; it++) {
    const c = turn.slice();
    for (let i = i0; i <= i1; i++) turn[i] = Math.min(colA[i], (c[Math.max(i0, i - 1)] + 2 * c[i] + c[Math.min(i1, i + 1)]) / 4);
  }
  for (let k = 0; k < pos.length / 3; k++) if (flapA[k]) turnA[k] = turn[colOf[k]];
  const flapPoint = (k: number, F: number) => (flapA[k] ? peelPoint(V(pos, 3 * k), frames[colOf[k]], turnA[k], F) : V(pos, 3 * k));
  const flapAt = (F: number) => {
    const out = new Float32Array(pos.length);
    for (let k = 0; k < pos.length / 3; k++) flapPoint(k, F).toArray(out, 3 * k);
    return out;
  };
  let enter = 0;
  for (let k = 0; k < pos.length / 3; k++) if (flapA[k] && !rest.has(src.get(k) ?? k) && blocked(flapPoint(k, 1))) enter++;
  const least = (Math.min(...turn.slice(i0, i1 + 1)) * 180) / Math.PI;
  checks.push({ layer: 'mechanics', what: `flap folded up ${least.toFixed(0)}° without entering bone or a tooth`, ok: enter === 0 && least >= 120, value: enter, unit: 'points inside bone' });

  // ---- the window: a round hole towards the cheek, over the root end
  const D = dirAt(apexP.ph);
  const mid = P0.clone().addScaledVector(N, (CUT + 0.36) / 2 - 0.17);
  const hitBone = (p: THREE.Vector3) => {
    const h = maxB.raycastFirst(new THREE.Ray(p.clone().addScaledVector(D, 1.5), D.clone().negate()), THREE.DoubleSide);
    return h ? h.point : null;
  };
  const W0 = hitBone(mid)!;
  const E1 = new THREE.Vector3().crossVectors(UP, D).normalize(), E2 = new THREE.Vector3().crossVectors(D, E1).normalize();
  const ringP = (r: number, a: number, y = 0) => W0.clone().addScaledVector(E1, r * Math.cos(a)).addScaledVector(E2, r * Math.sin(a)).addScaledVector(D, y);
  const rim = Array.from({ length: K }, (_, k) => {
    const h = hitBone(ringP(WINDOW, (k / K) * 2 * Math.PI));
    return h ? +h.sub(W0).dot(D).toFixed(4) : NaN;
  });
  checks.push({ layer: 'region', what: 'the window lies on bone all round', ok: rim.every((x) => Number.isFinite(x) && Math.abs(x) < 0.15), value: 10 * (Math.max(...rim) - Math.min(...rim)), unit: 'mm between its highest and lowest edge' });
  // deep enough to pass 1 mm behind the root
  let back = 0;
  for (let b = 0; b <= CUT + 0.02; b += 0.05) {
    const o = outlineAt(Math.max(0.03, b));
    for (let k = 0; k < K; k++) {
      const a = (k / K) * 2 * Math.PI, p = o.c.clone().addScaledVector(Q, o.rad[k] * Math.cos(a)).addScaledVector(U, o.rad[k] * Math.sin(a));
      back = Math.max(back, -p.sub(W0).dot(D));
    }
  }
  const DEPTH = back + 0.07;
  const NEAR = [mesId, disId].map((id, k) => ({ n: spec.neighbours[k], b: m.bvh(id) }));
  const hollow = Array.from({ length: 6 }, (_, y) => Array.from({ length: 16 }, (_, k) => ringP(WINDOW * (y === 5 ? 0.6 : 1), (k / 16) * 2 * Math.PI, -DEPTH * (y / 5)))).flat();
  for (const x of NEAR) {
    const g = Math.min(...hollow.map((p) => dist(x.b, p)));
    checks.push({ layer: 'anatomy', what: `hollow in the bone ↔ root of ${x.n} ≥ 1.5 mm`, ok: g >= 0.15, value: g * 10, unit: 'mm' });
  }
  const deepPts = hollow.filter((p) => p.clone().sub(W0).dot(D) < -0.12);
  const out = deepPts.filter((p) => !inBone(p) && !inTooth(p) && dist(toothB, p) > 0.08);
  checks.push({ layer: 'anatomy', what: 'the hollow stays inside the bone (nose and palate not opened)', ok: out.length === 0, value: out.length, unit: `of ${deepPts.length} points outside` });
  const wy = (p: THREE.Vector3) => Math.hypot(p.clone().sub(W0).dot(E1), p.clone().sub(W0).dot(E2));
  checks.push({ layer: 'mechanics', what: 'the whole root end (tip and cut face) lies in the window', ok: wy(apex) < WINDOW && wy(P0) < WINDOW, value: 10 * (WINDOW - Math.max(wy(apex), wy(P0))), unit: 'mm to the edge' });
  // the ultrasonic tip: 3 mm above the cut face, then through the window
  const tipTop = P0.clone().addScaledVector(N, CAVITY + 0.05), room = WINDOW - wy(tipTop);
  checks.push({ layer: 'mechanics', what: 'the 3 mm ultrasonic tip fits between the cut face and the edge of the window', ok: room >= 0.02, value: room * 10, unit: 'mm' });
  checks.push({ layer: 'mechanics', what: 'the flap leaves the window free (base of the flap above it)', ok: YH - (W0.y + WINDOW) >= 0.12, value: 10 * (YH - W0.y - WINDOW), unit: 'mm' });

  // ---- the inflamed tissue: a soft ball round the tip, inside the hollow
  const LC = apex.clone().addScaledVector(N, -0.04);
  const lesion = (() => {
    const g = new THREE.IcosahedronGeometry(1, 5), p = g.getAttribute('position'), P: number[] = [];
    for (let k = 0; k < p.count; k++) {
      const v = new THREE.Vector3().fromBufferAttribute(p, k).normalize();
      const w = 1 + 0.06 * Math.sin(5 * v.x + 1) * Math.sin(4 * v.y) + 0.05 * Math.sin(6 * v.z + 2 * v.x);
      const x = LC.clone().addScaledVector(v, LESION * w);
      // it stays in the hollow, behind the bone's surface
      const rel = x.clone().sub(W0), rr = wy(x), y = rel.dot(D);
      if (rr > WINDOW * 0.96) x.addScaledVector(rel.addScaledVector(D, -y).normalize(), WINDOW * 0.96 - rr);
      const top = -0.03, over = y - top;
      if (over > 0) x.addScaledVector(D, -over);
      if (y < -DEPTH + 0.01) x.addScaledVector(D, -DEPTH + 0.01 - y);
      P.push(...x.toArray());
    }
    return geoArrays(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)));
  })();

  // ---- the needle: from the vestibule up along the bone to the height of the tip
  const needle = (() => {
    const tipR = first(maxB, apexP.ph, apex.y);
    for (let o = 0.09; o < 0.3; o += 0.02) for (const down of [0.85, 0.7, 1]) for (const outw of [0.3, 0.4, 0.5]) {
      const tip = at(apexP.ph, apex.y, tipR + o), entry = at(apexP.ph + deg(4), apex.y - down, tipR + o + outw);
      const dir = tip.clone().sub(entry).normalize();
      const clear = Array.from({ length: 60 }, (_, k) => tip.clone().addScaledVector(dir, -k * 0.08)).every((p, k) => !blocked(p) && dist(maxB, p) > 0.03 && (k < 25 || Math.min(...toothBs.map((b) => dist(b, p))) > 0.35));
      if (clear) return { entry, tip, barrel: entry.clone().addScaledVector(dir, -3), gap: o };
    }
    return null;
  })();
  checks.push({ layer: 'mechanics', what: 'needle: from the vestibule to the bone at the height of the root tip, clear of bone and teeth', ok: !!needle, value: needle ? needle.gap * 10 : undefined, unit: 'mm in front of the bone' });

  // ---- what the gum loses under the shell
  const gg = m.geometries.get('gingiva')!, gp = gg.getAttribute('position'), gi = gg.getIndex()!;
  const iOf = (ph: number) => ((ph + PH) / (2 * PH)) * NU;
  const solidAt = (p: THREE.Vector3) => {
    const c = polar(p), i = Math.round(iOf(c.ph));
    if (i < 0 || i > NU || c.r < 1.2) return false;
    const yi = incY[i], j = Math.round(c.y <= yi ? (NB * (c.y - margin[i])) / (yi - margin[i]) : NB + 1 + (NA * (c.y - yi)) / (YT - yi));
    return j >= 0 && j < NR && fade(i, j) > 0.97 && c.r > boneR[i][j] - 0.25;
  };
  const gumDrop = new Set<number>();
  for (let t = 0; t < gi.count / 3; t++) {
    const cn = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(gp, gi.getX(3 * t + k)));
    if (cn[0].distanceTo(apex) > 3) continue;
    const pts = [...cn, cn[0].clone().lerp(cn[1], 0.5), cn[1].clone().lerp(cn[2], 0.5), cn[2].clone().lerp(cn[0], 0.5)];
    // …and every triangle that would reach across the cut into the open field
    const across = pts.some((p) => {
      const c = polar(p), i = Math.round(iOf(c.ph));
      return i >= i0 - 1 && i <= i1 + 1 && c.y > incY[i] - 0.03 && c.y < YH && c.r > boneR[i][NB + 1] - 0.35;
    });
    if (pts.every(solidAt) || across) gumDrop.add(t);
  }
  const gumCut = jawGum(m, 'upper', gumDrop);
  checks.push({ layer: 'region', what: 'the gum under the flap is replaced by the flap', ok: gumDrop.size > 40, value: gumDrop.size, unit: 'triangles' });

  // ---- the cut: up … one release, along the scallops, the other release
  const incisionPts: THREE.Vector3[] = [], incN: THREE.Vector3[] = [];
  const addCut = (i: number, j: number) => (incisionPts.push(V(pos, 3 * OU[i][j])), incN.push(dirAt(phOf(i))));
  for (let j = jH - 2; j > NB + 1; j -= 2) addCut(i0, j);
  const n0 = incisionPts.length;
  for (let i = i0; i <= i1; i++) addCut(i, NB + 1);
  const n1 = incisionPts.length;
  for (let j = NB + 3; j < jH; j += 2) addCut(i1, j);
  const band = Math.min(...cols.slice(i0, i1 + 1).map((i) => incY[i] - margin[i]));
  checks.push({ layer: 'region', what: 'gum left untouched between the cut and the gum margin ≥ 2 mm', ok: band >= 0.2, value: band * 10, unit: 'mm' });
  const onBone = cols.slice(i0, i1 + 1).filter((i) => {
    const b = first(maxB, phOf(i), incY[i] + 0.04);
    return Number.isFinite(b) && b > boneR[i][NB + 1] - 0.12;
  }).length / (i1 - i0 + 1);
  checks.push({ layer: 'region', what: 'the cut lies on bone', ok: onBone > 0.85, value: onBone * 100, unit: '% of its length' });
  const sutures: { p: Vec3; n: Vec3; t: Vec3 }[] = [];
  const stitch = (k: number) => {
    const a = incisionPts[Math.max(0, k - 1)], b = incisionPts[Math.min(incisionPts.length - 1, k + 1)];
    sutures.push({ p: r3(incisionPts[k]), n: r3(incN[k]), t: r3(b.clone().sub(a).normalize()) });
  };
  stitch(Math.round(n0 * 0.5));
  for (const t of [0.04, 0.27, 0.5, 0.73, 0.96]) stitch(Math.round(mix(n0, n1 - 1, t)));
  stitch(Math.round(mix(n1, incisionPts.length - 1, 0.5)));

  // ---- instruments on the flap (middle column)
  const iMid = Math.max(i0 + 2, Math.min(i1 - 2, Math.round(iOf(apexP.ph)))), fB = frames[iMid];
  const elevator = Array.from({ length: 11 }, (_, k) => {
    const sf = peelFront(k / 10, fB.S), j = Math.round(mix(jH, NB + 1, Math.min(1, sf / fB.S))), n = dirAt(phOf(iMid));
    return { p: r3(pI(iMid, j).addScaledVector(n, 0.012).addScaledVector(fB.d, 0.1)), n: r3(n), d: r3(fB.d) };
  });
  const jR = Math.round(mix(NB + 1, jH, 0.35));
  const rI = flapPoint(IN[iMid][jR], 1), rN = rI.clone().sub(flapPoint(OU[iMid][jR], 1)).normalize();
  // the blade is flat, the flap is not: it lies on the highest point of the patch it covers
  const patch = [-6, -3, 0, 3, 6].flatMap((a) => [-3, 0, 3].map((b) => [Math.max(i0, Math.min(i1, iMid + a)), Math.max(NB + 1, Math.min(jH, jR + b))]));
  for (const [i, j] of patch) rN.add(flapPoint(IN[i][j], 1).sub(flapPoint(OU[i][j], 1)).normalize());
  rN.normalize();
  const proud = Math.max(...patch.map(([i, j]) => flapPoint(IN[i][j], 1).sub(rI).dot(rN)));
  // `along` so that the handle (blade normal × along) leaves upwards, out of the field
  const along = E1.clone();
  if (new THREE.Vector3().crossVectors(rN, along).y < 0) along.negate();
  const retractor = { p: r3(rI.clone().addScaledVector(rN, proud + 0.05)), n: r3(rN), along: r3(along), up: true };

  // ---- distances
  const nearest = (b: MeshBVH, p: THREE.Vector3) => (b.closestPointToPoint(p, tmp), tmp.point.clone());
  const measures: { a: Vec3; b: Vec3; text: string }[] = [];
  const off = Q.clone().multiplyScalar(0.02).addScaledVector(U, 0);
  measures.push({ a: r3(apex.clone().add(off)), b: r3(P0.clone().addScaledVector(Q, 0.02)), text: '3 mm to cut off' });
  for (const x of NEAR) {
    const p = nearest(x.b, apex), a = nearest(toothB, p);
    measures.push({ a: r3(a), b: r3(p), text: `${mm(a.distanceTo(p))} mm to ${x.n}` });
  }

  // ---- visibility
  const guide = resolvedGuide(m, d);
  const meshOf = (id: string) => geoArrays(m.geometries.get(id)!);
  const teethParts: Part[] = upperTeeth.map((id) => ({ name: id, ...meshOf(id) }));
  const mArr = meshOf(maxId), oArr = meshOf(otherMax), gArr = meshOf('gingiva');
  const holed: number[] = [];
  for (let t = 0; t < mArr.tris.length; t += 3) {
    const c = V(mArr.pos, 3 * mArr.tris[t]).add(V(mArr.pos, 3 * mArr.tris[t + 1])).add(V(mArr.pos, 3 * mArr.tris[t + 2])).divideScalar(3), y = c.clone().sub(W0).dot(D);
    if (!(wy(c) < WINDOW && y < 0.5 && y > -DEPTH)) holed.push(mArr.tris[t], mArr.tris[t + 1], mArr.tris[t + 2]);
  }
  const bowl = (() => {
    const P: number[] = [], F: number[] = [], rows = 8;
    for (let y = 0; y <= rows; y++) for (let k = 0; k < K; k++) {
      const t = y / rows, r = WINDOW * (t < 0.6 ? 1 : Math.sqrt(Math.max(0.02, 1 - ((t - 0.6) / 0.4) ** 2)));
      P.push(...ringP(r, (k / K) * 2 * Math.PI, mix(rim[k] || 0, -DEPTH, t)).toArray());
    }
    for (let y = 0; y < rows; y++) for (let k = 0; k < K; k++) {
      const k2 = (k + 1) % K, a = y * K + k, b = y * K + k2, c = a + K, e = b + K;
      F.push(a, b, c, b, e, c);
    }
    return { pos: P, tris: F };
  })();
  const keepBelow: number[] = [], keepTip: number[] = [];
  for (let t = 0; t < tg.tris.length; t += 3) {
    const h = (V(tg.pos, 3 * tg.tris[t]).dot(N) + V(tg.pos, 3 * tg.tris[t + 1]).dot(N) + V(tg.pos, 3 * tg.tris[t + 2]).dot(N)) / 3;
    (h < hi - CUT ? keepBelow : keepTip).push(tg.tris[t], tg.tris[t + 1], tg.tris[t + 2]);
  }
  const face = (() => {
    const P: number[] = [...P0.toArray()], F: number[] = [];
    for (let k = 0; k < K; k++) {
      const a = (k / K) * 2 * Math.PI;
      P.push(...P0.clone().addScaledVector(Q, cut.rad[k] * Math.cos(a)).addScaledVector(U, cut.rad[k] * Math.sin(a)).toArray());
      F.push(0, 1 + k, 1 + ((k + 1) % K));
    }
    return { pos: P, tris: F };
  })();
  let stepNow = 0;
  const handled = new Set([maxId, otherMax, 'gingiva', toothId, ...upperTeeth]);
  const highlightParts = (i: number): Part[] => [...new Set(guide.steps[i].groups.flatMap((g) => g.ids).filter((id) => !handled.has(id) && m.geometries.has(id)))].map((id) => ({ name: id, ...meshOf(id) }));
  const partsAt = (vs: VisualState): Part[] => {
    const o: Part[] = [...teethParts, ...highlightParts(stepNow)];
    o.push({ name: 'tooth', pos: tg.pos, tris: (vs.resect ?? 0) > 0.5 ? keepBelow : tg.tris });
    if (vs.solid < 0.5) return o;
    o.push({ name: 'bone', pos: mArr.pos, tris: vs.bone > 0.5 ? holed : mArr.tris }, { name: 'bone2', ...oArr }, { name: 'gingiva', pos: gArr.pos, tris: gumCut.keep }, { name: 'tissue', pos: flapAt(vs.flap), tris });
    if (vs.bone > 0.5) o.push({ name: 'bowl', ...bowl });
    if (vs.bone > 0.5 && !((vs.curette ?? 0) > 0.6)) o.push({ name: 'lesion', ...lesion });
    if ((vs.resect ?? 0) > 0.5) o.push({ name: 'face', ...face });
    return o;
  };
  const flapOuter = tris.reduce<number[]>((a, _, k) => {
    if (k % 3 === 0 && [0, 1, 2].every((x) => flapA[tris[k + x]] && rawA[tris[k + x]])) a.push(tris[k], tris[k + 1], tris[k + 2]);
    return a;
  }, []);
  const bare = (() => {
    // the bone laid bare between cut and flap base
    const P: number[] = [], F: number[] = [];
    const is = cols.filter((i) => i > i0 + 3 && i < i1 - 3), js = Array.from({ length: 12 }, (_, k) => Math.round(mix(NB + 3, jH - 12, k / 11)));
    for (const i of is) for (const j of js) P.push(...at(phOf(i), yOf(i, j), boneR[i][j] + 0.004).toArray());
    for (let a = 0; a + 1 < is.length; a++) for (let b = 0; b + 1 < js.length; b++) {
      const x = a * js.length + b, y = x + js.length;
      F.push(x, y, x + 1, y, y + 1, x + 1);
    }
    return { pos: P, tris: F };
  })();
  const near = {
    pos: bare.pos,
    tris: Array.from({ length: bare.tris.length / 3 }, (_, t) => [0, 1, 2].map((x) => bare.tris[3 * t + x])).filter((t) => V(bare.pos, 3 * t[0]).distanceTo(W0) < 0.6).flat(),
  };
  // (the crowns: the roots lie in the bone)
  const crowns = (() => {
    const a = mergeArrays([mesId, toothId, disId].map(meshOf)), t: number[] = [];
    for (let k = 0; k < a.tris.length; k += 3) if ([0, 1, 2].every((x) => a.pos[3 * a.tris[k + x] + 1] < -0.1)) t.push(a.tris[k], a.tris[k + 1], a.tris[k + 2]);
    return { pos: a.pos, tris: t };
  })();
  const circle = (r: number) => Array.from({ length: 24 }, (_, k) => ringP(r, (k / 24) * 2 * Math.PI, (rim[2 * k] || 0) + 0.01));
  const faceRing = Array.from({ length: K / 2 }, (_, k) => P0.clone().addScaledVector(N, 0.01).addScaledVector(Q, 0.9 * cut.rad[2 * k] * Math.cos((k / K) * 4 * Math.PI)).addScaledVector(U, 0.9 * cut.rad[2 * k] * Math.sin((k / K) * 4 * Math.PI)));
  const toolLine = (sink: number) => Array.from({ length: 12 }, (_, k) => P0.clone().addScaledVector(N, 0.38 - sink).addScaledVector(D, mix(0.05, 0.55, k / 11)));
  const targetsFor = (prev: VisualState, next: VisualState): Target[] => {
    const o: Target[] = [];
    const add = (key: string, what: string, at3: VisualState, geo: Pick<Target, 'shape' | 'samples' | 'probe'>, own: string[], hide: string[]) => o.push({ key, what, kind: 'action', at: at3, own, hide, ...geo });
    for (const [k] of VISUAL_ORDER) {
      if ((next[k] ?? 0) <= (prev[k] ?? 0) || k === 'solid') continue;
      const half = midState(prev, next, k);
      if (k === 'xray') {
        add('lesion', 'the inflamed tissue round the root tip', next, surfaceTarget(lesion), ['lesion', 'tooth'], ['lesion', 'apical', 'measures']);
        add('measures', 'the distances: what is cut off, and to the roots beside it', next, curveTarget(measures.flatMap((x) => [0, 0.5, 1].map((t) => V(x.a).lerp(V(x.b), t)))), [mesId, disId, 'tooth', 'lesion'], ['measures', 'lesion', 'apical']);
      }
      if (k === 'needle' && needle) add('needle', 'syringe and needle going in', half, curveTarget([...Array.from({ length: 10 }, (_, j) => needle.barrel.clone().lerp(needle.entry, j / 9)), needle.entry]), [], ['needle']);
      if (k === 'numb') add('numb', `the teeth going numb (${[...spec.neighbours, spec.tooth].join(', ')})`, half, surfaceTarget(crowns), [mesId, disId, 'tooth'], [...spec.neighbours.map((n) => `tooth:${n}`), 'apical']);
      if (k === 'incision') add('incision', 'the scalloped cut with its releases', next, curveTarget(incisionPts), ['tissue'], ['incision', 'tissue']);
      if (k === 'flap') add('flap', 'the raised flap and the bare bone', next, surfaceTarget(mergeArrays([bare, { pos: flapAt(1), tris: flapOuter }])), ['bone', 'tissue'], [maxId, 'tissue', 'retractor']);
      if (k === 'bone') add('window', 'the window in the bone, with the inflamed tissue in it', next, curveTarget(circle(WINDOW)), ['bone', 'bowl', 'lesion'], [maxId, 'bowl', 'lesion']);
      if (k === 'curette') add('tip', 'the root tip standing free in the hollow', next, surfaceTarget({ pos: tg.pos, tris: keepTip }), ['tooth'], ['apical']);
      if (k === 'resect') add('face', 'the cut face of the root', next, curveTarget(faceRing), ['face', 'tooth'], ['apical']);
      if (k === 'retro' || k === 'retrofill') {
        add(k === 'retro' ? 'ultrasonic' : 'plugger', k === 'retro' ? 'the ultrasonic tip in the root end' : 'the micro-plugger pressing the cement in', { ...next, [k]: 0.5 }, curveTarget(toolLine(k === 'retro' ? 0.2 : 0.15)), [], [k === 'retro' ? 'ultrasonic' : 'plugger']);
        add('face', k === 'retro' ? 'the hollowed-out root end' : 'the sealed root end', next, curveTarget(faceRing), ['face', 'tooth'], ['apical']);
      }
      if (k === 'sutures') add('sutures', 'the closed cut', next, curveTarget(incisionPts), ['tissue'], ['sutures', 'tissue', 'incision']);
    }
    // close-ups on the root end: the bare bone round the window tells where one is
    if (next.bone > 0.5 && next.flap > 0.5) o.push({ key: 'orient', what: 'orientation: the bone round the window', kind: 'orientation', at: next, own: ['bone', 'bowl'], hide: [maxId, 'bowl'], ...surfaceTarget(near) });
    else o.push({ key: 'orient', what: `orientation: ${spec.neighbours.join(' and ')}`, kind: 'orientation', at: next, own: [mesId, disId], hide: spec.neighbours.map((n) => `tooth:${n}`), ...surfaceTarget(mergeArrays([meshOf(mesId), meshOf(disId)])) });
    return o;
  };
  const vis = planViews(m, d, {
    targetsFor: (i, a, b) => ((stepNow = i), targetsFor(a, b)),
    partsAt: (vs, i) => ((stepNow = i), partsAt(vs)),
    solidIds: [maxId, otherMax, toothId, ...upperTeeth],
    dirOk: (v) => v.dot(B) > 0.45,
    minRadius: 0.19, // the whole window and some bone round it, not only the root end
    store,
  });

  if (process.env.KIT_DEBUG)
    console.log({ apex: r3(apex), N: r3(N), P0: r3(P0), W0: r3(W0), D: r3(D), DEPTH, room, YH, margin: margin.filter((_, i) => i % 8 === 0).map((x) => x.toFixed(2)).join(' '), incY: incY.filter((_, i) => i % 8 === 0).map((x) => x.toFixed(2)).join(' '), turn: turn.slice(i0, i1 + 1).filter((_, i) => i % 6 === 0).map((x) => ((x * 180) / Math.PI).toFixed(0)).join(' '), rest: rest.size, measures, needle: needle && [r3(needle.entry), r3(needle.tip)] });

  const nv = pos.length / 3;
  const fill = (n: number, f: (k: number) => number[]) => {
    const a = new Float32Array(nv * n);
    for (let k = 0; k < nv; k++) a.set(f(k), n * k);
    return a;
  };
  const kit: Omit<SurgeryKit, 'version' | 'id' | 'bin' | 'checks' | 'stats'> = {
    replaces: [toothId, maxId, otherMax, 'gingiva', ...upperTeeth],
    solid: [maxId, otherMax, 'gingiva', ...upperTeeth],
    tooth: { id: toothId },
    gingiva: { source: 'gingiva', sourceTris: gumCut.sourceTris, drop: store('u32', gumCut.drop) },
    tissue: {
      pos: store('f32', pos),
      tris: store('u32', tris),
      flap: store('f32', flapA),
      bend: store('f32', new Float32Array(nv)),
      raw: store('f32', rawA),
      owner: store('f32', new Float32Array(nv)),
      peel: store('f32', new Float32Array(3)),
      turn: store('f32', turnA),
      fade: store('f32', fadeA),
      hingeP: store('f32', fill(3, (k) => frames[colOf[k]].h.toArray())),
      hingeA: store('f32', fill(3, (k) => frames[colOf[k]].a.toArray())),
      hingeD: store('f32', fill(4, (k) => [...frames[colOf[k]].d.toArray(), frames[colOf[k]].S])),
    },
    flap: { hinge: [r3(base[i0]), r3(base[i1])] },
    incision: incisionPts.map(r3),
    crown: null,
    roots: null,
    whole: null,
    apical: {
      bone: maxId,
      window: { centre: r3(W0), dir: r3(D), u: r3(E1), v: r3(E2), radius: WINDOW, depth: +DEPTH.toFixed(4), rim: rim.map((x) => (Number.isFinite(x) ? x : 0)) },
      cut: { centre: r3(P0), normal: r3(N), q: r3(Q), u: r3(U), outline: cut.rad.map((x) => +x.toFixed(4)) },
      cavity: { dir: r3(cavD), radius: CAVITY_R, depth: CAVITY },
      canal: canal.map(r3),
      lesion: { pos: store('f32', lesion.pos), centre: r3(LC) },
      elevator,
      retractor,
    },
    measures,
    measuresUntil: 'resect',
    needle: needle ? { entry: r3(needle.entry), tip: r3(needle.tip), barrel: r3(needle.barrel) } : null,
    numb: [toothId, mesId, disId, byFdi.get(q * 10 + 1)!, `anterior_superior_alveolar_nerve_${side}`],
    sutures,
    views: vis.views,
  };
  const all: KitCheck[] = [...checks, ...vis.checks];
  return { kit, checks: all, stats: { windowMm: WINDOW * 20, depthMm: +mm(DEPTH), bandMm: +mm(band) } };
}

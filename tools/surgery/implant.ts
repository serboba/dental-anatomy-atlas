// A dental implant in a healed gap, measured and checked on the atlas model. The model has every tooth: the gap is made
// by leaving the tooth out and closing its socket (schematic, as a healed ridge).
//
// Built and checked:
//   - the healed ridge: a bone surface between the neighbours that keeps the jaw's own sides and closes the socket over
//     the crest; the old socket's walls are taken out of the bone under it
//   - the gum over it (a shell on that ridge), with a mid-crestal incision, two short releases down the cheek side, a
//     buccal flap that peels off the bone and a lingual edge that is only lifted (one piece of tissue at its ends)
//   - the implant's place: searched over position and tilt for the largest margins to the nerve, to the neighbours'
//     roots and to the outside of the bone on the cheek and tongue side
//   - the drills (each wider, same axis and depth) and the handpiece: clear of the neighbouring crowns
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { toothFrame, type Vec3 } from '../../src/anatomy/frame.ts';
import { VISUAL_ORDER, midState, type BinRef, type KitCheck, type SurgeryKit, type VisualState } from '../../src/surgery/kit.ts';
import { bedAt, peelFront, peelPoint, type PeelFrame } from '../../src/surgery/motion.ts';
import type { SurgeryDef } from '../../src/surgery/types.ts';
import type { Model } from '../scene/model.ts';
import { lowerGum, mergeArrays, numbedBy } from './common.ts';
import type { Check } from './field.ts';
import { geometryOf, insideOf, obstacle, planNeedle } from './mechanics.ts';
import { curveTarget, geoArrays, planViews, resolvedGuide, surfaceTarget, type Part, type Target } from './views.ts';

const r3 = (v: THREE.Vector3): Vec3 => [+v.x.toFixed(4), +v.y.toFixed(4), +v.z.toFixed(4)];
const V = (a: readonly number[] | ArrayLike<number>, i = 0) => new THREE.Vector3(a[i], a[i + 1], a[i + 2]);
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const deg = (x: number) => (x * Math.PI) / 180;

const LENGTH = 1.0; // implant 4.8 × 10 mm
const RADIUS = 0.24;
const DRILLS = [0.11, 0.14, 0.175, 0.21]; // 2.2, 2.8, 3.5, 4.2 mm
const TIP_OVER = 0.05; // the drill's point cuts this much deeper than its mark
const NERVE = 0.2; // ≥ 2 mm to the nerve
const TOOTH = 0.15; // ≥ 1.5 mm to the neighbours' roots
const PLATE = 0.1, PLATE_CHEEK = 0.15; // bone left: ≥ 1 mm on the tongue side, ≥ 1.5 mm on the cheek side
const GUM = 0.22; // gum over the healed ridge (cm)

export function buildImplant(m: Model, d: SurgeryDef, store: (type: 'f32' | 'u32', data: ArrayLike<number>) => BinRef) {
  const spec = d.implant!;
  const checks: Check[] = [];
  const byFdi = new Map(m.structures.filter((s) => s.fdi).map((s) => [s.fdi!, s.id]));
  const toothId = byFdi.get(spec.tooth)!;
  const side = m.byId.get(toothId)!.side as 'left' | 'right';
  const q = Math.floor(spec.tooth / 10);
  const lowerTeeth = m.structures.filter((s) => s.fdi && Math.floor(s.fdi / 10) >= 3 && s.id !== toothId).map((s) => s.id);
  const centres = m.toothCentres();
  const fr = toothFrame(spec.tooth, centres)!;
  const B = V(fr.buccal).setY(0).normalize(), T = V(fr.mesial).setY(0).normalize(), UP = new THREE.Vector3(0, 1, 0);
  T.addScaledVector(B, -T.dot(B)).normalize();
  const [mesN, disN] = spec.neighbours.slice().sort((a, b) => V(centres[b]).sub(V(centres[a])).dot(T));
  const mesId = byFdi.get(mesN)!, disId = byFdi.get(disN)!;
  const mand = m.bvh('mandible'), gumB = m.bvh('gingiva'), oldTooth = m.bvh(toothId);
  const mesB = m.bvh(mesId), disB = m.bvh(disId);
  const inOld = insideOf(oldTooth), inMes = insideOf(mesB), inDis = insideOf(disB);
  const tmp = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 };
  const dist = (b: MeshBVH, p: THREE.Vector3) => (b.closestPointToPoint(p, tmp), tmp.distance);

  // ---- sections across the ridge: a point is station s (cm along the arch, + = towards the front), angle th round a
  // line inside the bone (0 = up, + = cheek side) and distance r from that line
  const c36 = V(centres[spec.tooth]);
  const O0 = c36.clone().setY(-1.9);
  const axisAt = (s: number) => O0.clone().addScaledVector(T, s);
  const dirAt = (th: number) => UP.clone().multiplyScalar(Math.cos(th)).addScaledVector(B, Math.sin(th));
  const at = (s: number, th: number, r: number) => axisAt(s).addScaledVector(dirAt(th), r);
  const polar = (p: THREE.Vector3) => {
    const v = p.clone().sub(O0);
    return { s: v.dot(T), th: Math.atan2(v.dot(B), v.y), r: Math.hypot(v.dot(B), v.y) };
  };
  const first = (bvh: MeshBVH, s: number, th: number) => {
    const h = bvh.raycastFirst(new THREE.Ray(at(s, th, 2.2), dirAt(th).negate()), THREE.DoubleSide);
    return h ? 2.2 - h.distance : NaN;
  };
  // how far the gap reaches at the height of the ridge
  const reach = (sgn: 1 | -1, b: MeshBVH) => {
    const h = b.raycastFirst(new THREE.Ray(axisAt(0).setY(-1.15), T.clone().multiplyScalar(sgn)), THREE.DoubleSide);
    return h ? h.distance * sgn : sgn * 0.6;
  };
  const sM = reach(1, mesB), sD = reach(-1, disB);
  checks.push({ layer: 'region', what: `gap between ${mesN} and ${disN} at the level of the ridge (an implant of ${RADIUS * 20} mm needs ≥ ${(RADIUS * 20 + 3).toFixed(1)} mm)`, ok: sM - sD >= 2 * RADIUS + 0.3, value: (sM - sD) * 10, unit: 'mm' });

  // ---- the healed ridge and the gum over it: one grid
  const S0 = sD - 0.3, S1 = sM + 0.3, NU = 84;
  const TH = deg(100), NHALF = 34, NR = 2 * NHALF + 2; // rows: tongue side −TH … 0 | 0 … +TH (the crest row twice: the cut)
  const NB = NHALF; // last row of the tongue side; NB + 1 is the same line on the cheek side
  const cols0 = [...Array(NU + 1).keys()];
  const sOf = (i: number) => mix(S0, S1, i / NU);
  const thOf = (j: number) => (j <= NB ? mix(-TH, 0, j / NB) : mix(0, TH, (j - NB - 1) / NHALF));
  const boneR: number[][] = [], gumR: number[][] = [], boneRaw: number[][] = [], gumOwn: boolean[][] = [];
  for (let i = 0; i <= NU; i++) {
    const s = sOf(i);
    const inGap = smooth(sD - 0.12, sD + 0.12, s) * (1 - smooth(sM - 0.12, sM + 0.12, s)); // 1 between the neighbours
    const raw = Array.from({ length: NR }, (_, j) => first(mand, s, thOf(j)));
    const gum = Array.from({ length: NR }, (_, j) => first(gumB, s, thOf(j)));
    boneRaw.push(raw);
    const side2 = (sgn: number, list: number[]) => {
      // the jaw's own surface next to the crest on that side (mean over 52–66°)
      const v = list.filter((x, j) => Number.isFinite(x) && Math.abs(thOf(j) * sgn - deg(59)) < deg(7));
      return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0.8;
    };
    const crest = 0.7 + 0.12 * (1 - inGap); // healed crest: a little lower in the middle
    const profile = (th: number, list: number[], top: number) => {
      const e = side2(Math.sign(th) || 1, list), t = Math.min(1, Math.abs(th) / deg(59));
      return mix(top, e, t * t * (3 - 2 * t));
    };
    boneR.push(raw.map((r, j) => {
      const th = thOf(j), a = Math.abs(th);
      const p = profile(th, raw, crest);
      const own = Number.isFinite(r) && Math.abs(r - p) < 0.3 + 1.5 * smooth(deg(55), deg(72), a) ? r : p;
      return mix(p, own, smooth(deg(48), deg(68), a));
    }));
    // (a ray may meet the upper gum first — the model's mouth is closed — or pass the jaw and meet gum on its far side)
    const real = gum.map((g, j) => Number.isFinite(g) && g > Math.max(boneR[i][j], raw[j] || 0) - 0.03 && g < Math.max(boneR[i][j], raw[j] || 0) + 0.45);
    gumOwn.push(real);
    gumR.push(gum.map((g, j) => (real[j] ? g : boneR[i][j] + mix(0.2, 0.1, smooth(deg(60), deg(85), Math.abs(thOf(j)))))));
  }
  const blur = (g: number[][], n: number, keep: (i: number, j: number) => number) => {
    for (let it = 0; it < n; it++) {
      const c = g.map((x) => x.slice());
      for (let i = 1; i < NU; i++)
        for (let j = 1; j < NR - 1; j++) {
          const lo = j === NB + 1 ? NB - 1 : j - 1, hi = j === NB ? NB + 2 : j + 1; // (across the doubled crest row)
          const v = (c[i - 1][j] + c[i + 1][j] + c[i][lo] + c[i][hi] + 4 * c[i][j]) / 8;
          g[i][j] = mix(v, g[i][j], keep(i, j));
        }
      for (let i = 0; i <= NU; i++) g[i][NB + 1] = g[i][NB] = (g[i][NB] + g[i][NB + 1]) / 2;
    }
  };
  blur(boneR, 14, (_, j) => smooth(deg(70), deg(84), Math.abs(thOf(j))));
  // the patch lies on the jaw's own surface at its border and sinks into it there (no seam)
  const patchR = boneR.map((col, i) => col.map((r, j) => {
    const a = Math.abs(thOf(j)), s = sOf(i);
    const out = Math.max(smooth(deg(78), deg(92), a), 1 - smooth(S0, S0 + 0.16, s), smooth(S1 - 0.16, S1, s));
    return r + mix(0.006, -0.05, out);
  }));

  // ---- the gum: the ridge plus its thickness in the gap, the model's own gum at the neighbours and at the sides
  const inner = (i: number) => smooth(sD - 0.16, sD + 0.16, sOf(i)) * (1 - smooth(sM - 0.16, sM + 0.16, sOf(i)));
  const outR = boneR.map((col, i) => col.map((r, j) => {
    const a = Math.abs(thOf(j));
    const own = Math.min(Math.max(gumR[i][j], r + 0.05), r + 0.3);
    const w = inner(i) * (1 - smooth(deg(50), deg(82), a));
    return mix(own, r + GUM, w);
  }));
  blur(outR, 10, () => 0);
  // never under the jaw's own surface (the shelf beside 37 stands far out)
  for (let i = 0; i <= NU; i++) for (let j = 0; j < NR; j++) if (Math.abs(thOf(j)) > deg(50) && Number.isFinite(boneRaw[i][j]) && Math.abs(boneRaw[i][j] - boneR[i][j]) < 0.5) outR[i][j] = Math.max(outR[i][j], boneRaw[i][j] + 0.05);
  const own = (i: number, j: number) => (gumOwn[i][j] ? 1 : 0);
  // where the jaw has no gum of its own, the shell ends too (not between the neighbours: there it is new)
  let there = cols0.map((i) => Array.from({ length: NR }, (_, j) => (own(i, j) || Math.abs(thOf(j)) < deg(64) ? 1 : 0)));
  // (drawn back a little from the edge of the jaw's own gum, then softened: no toothed border)
  for (let it = 0; it < 3; it++) there = there.map((c, i) => c.map((v, j) => Math.min(v, there[i - 1]?.[j] ?? 1, there[i + 1]?.[j] ?? 1, c[j - 1] ?? 1, c[j + 1] ?? 1)));
  for (let it = 0; it < 6; it++) there = there.map((c, i) => c.map((v, j) => Math.min(v, ((there[i - 1]?.[j] ?? v) + (there[i + 1]?.[j] ?? v) + (c[j - 1] ?? v) + (c[j + 1] ?? v) + 2 * v) / 6)));
  // it runs out into the model's gum: there it lies a hair above it and fades
  const HINGE = { b: deg(62), l: deg(38) };
  const fade = (i: number, j: number) => {
    const s = sOf(i), a = Math.abs(thOf(j));
    return smooth(S0, S0 + 0.2, s) * (1 - smooth(S1 - 0.2, S1, s)) * (1 - smooth(deg(78), deg(97), a)) * smooth(0.3, 1, there[i][j]);
  };
  for (let i = 0; i <= NU; i++) for (let j = 0; j < NR; j++) if (own(i, j)) outR[i][j] = mix(gumR[i][j] + 0.006, outR[i][j], smooth(0.1, 0.95, fade(i, j)));

  for (let i = 0; i <= NU; i++) for (let j = 0; j < NR; j++) {
    // beside the neighbours (and down the jaw's sides) the jaw's own bone and gum may stand higher than the healed ridge
    if (Math.abs(thOf(j)) <= deg(45) && inner(i) > 0.75) continue;
    if (Number.isFinite(boneRaw[i][j]) && boneRaw[i][j] - boneR[i][j] < 1) outR[i][j] = Math.max(outR[i][j], boneRaw[i][j] + 0.04);
  }

  // ---- the shell (outer + inner layer; the crest row is double: the cut)
  const pos: number[] = [], flapA: number[] = [], bendA: number[] = [], rawA: number[] = [], fadeA: number[] = [], turnA: number[] = [];
  const colOf: number[] = [], sideOf: number[] = [];
  const push = (p: THREE.Vector3, flap: number, raw: number, fd: number, col: number, sd: number) => {
    pos.push(p.x, p.y, p.z);
    flapA.push(flap);
    bendA.push(0);
    rawA.push(raw);
    fadeA.push(fd);
    turnA.push(0);
    colOf.push(col);
    sideOf.push(sd);
    return pos.length / 3 - 1;
  };
  const cols = [...Array(NU + 1).keys()];
  const jB = NB + 1 + Math.round((NHALF * HINGE.b) / TH);
  // the cut keeps ≥ 0.8 mm from the neighbours (their crowns bulge over the gum)
  const freeOf = (i: number) => Array.from({ length: jB - NB }, (_, k) => at(sOf(i), thOf(NB + 1 + k), outR[i][NB + 1 + k])).every((p) => dist(mesB, p) >= 0.08 && dist(disB, p) >= 0.08);
  const ok = cols.filter((i) => sOf(i) >= sD + 0.1 && sOf(i) <= sM - 0.1 && freeOf(i));
  const i0 = ok[0], i1 = ok[ok.length - 1];
  const jL = NB - Math.round((NHALF * HINGE.l) / TH);
  const inCut = (i: number) => i >= i0 && i <= i1;
  const isFlap = (i: number, j: number) => inCut(i) && j >= jL && j <= jB;
  const O: number[][] = [], I: number[][] = [];
  const pO = (i: number, j: number) => at(sOf(i), thOf(j), outR[i][j]), pI = (i: number, j: number) => at(sOf(i), thOf(j), boneR[i][j] + 0.014);
  for (let i = 0; i <= NU; i++) {
    O.push([]);
    I.push([]);
    for (let j = 0; j < NR; j++) {
      const sd = j <= NB ? 0 : 1, f = isFlap(i, j) ? 1 : 0;
      // (outside the cut the two crest rows are one and the same point)
      O[i].push(push(pO(i, j), f, 0, fade(i, j), i, sd));
      I[i].push(push(pI(i, j), f, 1, fade(i, j), i, sd));
    }
  }
  // the releases (cheek side): the tissue beyond keeps its own, still copy of the cut's vertices
  const stillO = new Map<string, number>(), stillI = new Map<string, number>();
  for (const i of [i0, i1])
    for (let j = NB + 1; j <= jB; j++) {
      stillO.set(`${i},${j}`, push(pO(i, j), 0, 0, 1, -1, 1));
      stillI.set(`${i},${j}`, push(pI(i, j), 0, 1, 1, -1, 1));
    }
  const tris: number[] = [];
  const quad = (a: number, b: number, c: number, e: number, flip: boolean) => (flip ? tris.push(a, c, b, b, c, e) : tris.push(a, b, c, b, e, c));
  const flip = (() => {
    const mid = NU >> 1, a = V(pos, 3 * O[mid][5]), b = V(pos, 3 * O[mid + 1][5]), c = V(pos, 3 * O[mid][6]);
    return new THREE.Vector3().crossVectors(b.sub(a), c.sub(a)).dot(dirAt(thOf(5))) < 0;
  })();
  for (let i = 0; i < NU; i++)
    for (let j = 0; j < NR - 1; j++) {
      if (j === NB) {
        if (!(inCut(i) && inCut(i + 1))) continue; // same points: nothing to draw
        continue;
      }
      const beyond = (i === i0 - 1 || i === i1) && j > NB && j < jB;
      const o = (x: number, y: number) => (beyond && stillO.get(`${x},${y}`)) || O[x][y];
      const n = (x: number, y: number) => (beyond && stillI.get(`${x},${y}`)) || I[x][y];
      quad(o(i, j), o(i + 1, j), o(i, j + 1), o(i + 1, j + 1), flip);
      quad(n(i, j), n(i + 1, j), n(i, j + 1), n(i + 1, j + 1), !flip);
    }
  const wallSrc = new Map<number, number>();
  const dup = (k: number) => {
    const x = push(V(pos, 3 * k), flapA[k], rawA[k], fadeA[k], colOf[k], sideOf[k]);
    wallSrc.set(x, k);
    return x;
  };
  const wall = (a: number, b: number, c: number, e: number) => {
    [a, b, c, e] = [a, b, c, e].map(dup);
    tris.push(a, c, b, b, c, e);
  };
  for (let i = i0; i < i1; i++) for (const j of [NB, NB + 1]) wall(O[i][j], O[i + 1][j], I[i][j], I[i + 1][j]);
  for (const i of [i0, i1])
    for (let j = NB + 1; j < jB; j++) {
      wall(O[i][j], O[i][j + 1], I[i][j], I[i][j + 1]);
      wall(stillO.get(`${i},${j}`)!, stillO.get(`${i},${j + 1}`)!, stillI.get(`${i},${j}`)!, stillI.get(`${i},${j + 1}`)!);
    }

  // ---- how each column peels (both sides): its base, its direction along the bone, the axis it bends about
  const soft = (a: THREE.Vector3[]) => a.map((x, i) => a[Math.max(0, i - 1)].clone().add(x).add(a[Math.min(NU, i + 1)]).normalize());
  const frames: PeelFrame[][] = [0, 1].map((sd) => {
    const jh = sd ? jB : jL, jf = sd ? NB + 1 : NB;
    const h = cols.map((i) => pI(i, jh)), free = cols.map((i) => pI(i, jf));
    let dd = h.map((x, i) => free[i].clone().sub(x).normalize());
    let n = cols.map(() => dirAt(thOf(Math.round((jh + jf) / 2))));
    for (let it = 0; it < 30; it++) [dd, n] = [soft(dd), soft(n)];
    return cols.map((i) => ({ h: h[i], a: new THREE.Vector3().crossVectors(dd[i], n[i]).normalize(), d: dd[i], S: Math.max(0.05, free[i].clone().sub(h[i]).dot(dd[i])) }));
  });
  const ridgePos: number[] = [], ridgeN: number[] = [], ridgeTris: number[] = [];
  {
    // the ridge's bone patch (one crest row)
    const rows = [...Array(NR).keys()].filter((j) => j !== NB + 1);
    const id = (i: number, k: number) => i * rows.length + k;
    for (let i = 0; i <= NU; i++) for (const j of rows) ridgePos.push(...at(sOf(i), thOf(j), patchR[i][j]).toArray());
    for (let i = 0; i < NU; i++)
      for (let k = 0; k < rows.length - 1; k++) {
        const [a, b, c, e] = [id(i, k), id(i + 1, k), id(i, k + 1), id(i + 1, k + 1)];
        if (flip) ridgeTris.push(a, c, b, b, c, e);
        else ridgeTris.push(a, b, c, b, e, c);
      }
    const g = geometryOf(ridgePos, ridgeTris);
    g.computeVertexNormals();
    ridgeN.push(...(g.getAttribute('normal').array as Float32Array));
  }
  let ridgeB = new MeshBVH(geometryOf(ridgePos, ridgeTris));
  const solids = [ridgeB, mesB, disB];
  const inTeeth = [inMes, inDis];
  const PRESS = 0.03;
  // inside the healed bone = below the ridge patch in its own section
  const inRidge = (p: THREE.Vector3) => {
    const { s, th, r } = polar(p);
    if (s < S0 + 0.16 || s > S1 - 0.16 || Math.abs(th) > deg(78)) return false;
    const x = ((s - S0) / (S1 - S0)) * NU, i = Math.min(NU - 1, Math.floor(x)), f = x - i;
    const jf = th <= 0 ? ((th + TH) / TH) * NB : NB + 1 + (th / TH) * NHALF;
    const j = Math.min(th <= 0 ? NB - 1 : NR - 2, Math.floor(jf)), g = jf - j;
    const R = mix(mix(boneR[i][j], boneR[i + 1][j], f), mix(boneR[i][j + 1], boneR[i + 1][j + 1], f), g);
    return r < R - PRESS;
  };
  const blocked = (p: THREE.Vector3) => inRidge(p) || inTeeth.some((f, k) => f(p) && dist(solids[k + 1], p) > PRESS);
  const restBlocked = new Set<number>();
  for (let k = 0; k < pos.length / 3; k++) if (flapA[k] && blocked(V(pos, 3 * k))) restBlocked.add(k);
  const AMAX = [deg(48), deg(118)];
  const colA = [0, 1].map((sd) =>
    cols.map((i) => {
      if (!inCut(i)) return 0;
      const js = sd ? Array.from({ length: jB - NB }, (_, k) => NB + 1 + k) : Array.from({ length: NB - jL + 1 }, (_, k) => jL + k);
      const ids = js.flatMap((j) => [O[i][j], I[i][j]]).filter((k) => !restBlocked.has(k));
      for (let A = AMAX[sd]; A > 0; A -= 0.08) if (ids.every((k) => [1, 2, 3, 4, 5, 6].every((x) => !blocked(peelPoint(V(pos, 3 * k), frames[sd][i], A, x / 6))))) return A;
      return 0;
    }),
  );
  const turn = colA.map((a, sd) => {
    const x = a.slice();
    // the tongue side has no release: it eases off to nothing at both ends of the cut
    if (!sd) for (let i = i0; i <= i1; i++) x[i] = Math.min(x[i], AMAX[0] * smooth(0, 9, Math.min(i - i0, i1 - i)));
    const DA = 0.12;
    for (let it = 0; it < 2; it++) {
      for (let i = i0 + 1; i <= i1; i++) x[i] = Math.min(x[i], x[i - 1] + DA);
      for (let i = i1 - 1; i >= i0; i--) x[i] = Math.min(x[i], x[i + 1] + DA);
    }
    for (let it = 0; it < 8; it++) {
      const c = x.slice();
      for (let i = i0; i <= i1; i++) x[i] = Math.min(a[i], (c[Math.max(i0, i - 1)] + 2 * c[i] + c[Math.min(i1, i + 1)]) / 4);
      if (!sd) x[i0] = x[i1] = 0;
    }
    return x;
  });
  for (let k = 0; k < pos.length / 3; k++) if (flapA[k] && colOf[k] >= 0) turnA[k] = turn[sideOf[k]][colOf[k]];
  const flapPoint = (k: number, F: number) => (flapA[k] && colOf[k] >= 0 ? peelPoint(V(pos, 3 * k), frames[sideOf[k]][colOf[k]], turnA[k], F) : V(pos, 3 * k));
  const flapAt = (F: number) => {
    const out = new Float32Array(pos.length);
    for (let k = 0; k < pos.length / 3; k++) flapPoint(k, F).toArray(out, 3 * k);
    return out;
  };
  let enter = 0;
  for (let k = 0; k < pos.length / 3; k++) if (flapA[k] && !restBlocked.has(wallSrc.get(k) ?? k) && blocked(flapPoint(k, 1))) enter++;
  const midTurn = (sd: number) => (Math.min(...turn[sd].slice(Math.round(mix(i0, i1, 0.3)), Math.round(mix(i0, i1, 0.7)))) * 180) / Math.PI;
  checks.push({ layer: 'mechanics', what: `flaps peeled off the ridge: cheek side turned out ${midTurn(1).toFixed(0)}°, tongue side only lifted (${midTurn(0).toFixed(0)}°), without entering bone or a tooth`, ok: enter === 0 && midTurn(1) >= 70 && midTurn(0) >= 15 && midTurn(0) <= 60, value: enter, unit: 'points inside bone' });

  // ---- the nerve: its trunk (the fine branches up to the lost tooth are gone with it)
  const ianId = `inferior_alveolar_nerve_${side}`;
  const ia = geoArrays(m.geometries.get(ianId)!);
  const trunkT: number[] = [], triOf: number[] = [];
  for (let t = 0; t < ia.tris.length; t += 3) {
    const v = [0, 1, 2].map((k) => V(ia.pos, 3 * ia.tris[t + k]));
    if (v.every((p) => Math.abs(polar(p).s) < 1.4 && p.y < -2.5)) (trunkT.push(ia.tris[t], ia.tris[t + 1], ia.tris[t + 2]), triOf.push(t / 3));
  }
  // the nerve is made of separate tubes: those that lie closest to the lost tooth and reach up to it
  const lostT: number[] = [];
  {
    const at3 = new Map<string, number>(), par: number[] = [];
    const find = (x: number): number => (par[x] === x ? x : (par[x] = find(par[x])));
    const vid = Array.from({ length: ia.pos.length / 3 }, (_, k) => {
      const key = [0, 1, 2].map((c) => ia.pos[3 * k + c].toFixed(4)).join();
      if (!at3.has(key)) at3.set(key, par.push(par.length) - 1);
      return at3.get(key)!;
    });
    for (let t = 0; t < ia.tris.length; t += 3) for (const k of [1, 2]) par[find(vid[ia.tris[t]])] = find(vid[ia.tris[t + k]]);
    const tubes = new Map<number, number[]>();
    for (let t = 0; t < ia.tris.length; t += 3) {
      const c = find(vid[ia.tris[t]]);
      tubes.set(c, [...(tubes.get(c) ?? []), t / 3]);
    }
    for (const ts of tubes.values()) {
      const pts = ts.map((t) => V(ia.pos, 3 * ia.tris[3 * t]));
      const near = (b: MeshBVH) => Math.min(...pts.filter((_, k) => k % 4 === 0).map((p) => dist(b, p)));
      const box = new THREE.Box3().setFromPoints(pts), size = box.getSize(new THREE.Vector3());
      const tops = pts.filter((p) => p.y > box.max.y - 0.1), top = tops.reduce((a, p) => a.add(p), new THREE.Vector3()).divideScalar(tops.length);
      const mine = Math.hypot(size.x, size.z) < 1.4 && near(oldTooth) < 0.12 && dist(oldTooth, top) < Math.min(dist(mesB, top), dist(disB, top));
      if (process.env.KIT_DEBUG && box.distanceToPoint(O0) < 1.2) console.log('nerve tube', ts.length, size.toArray().map((x) => x.toFixed(2)).join(' '), 'top', top.y.toFixed(2), mine ? 'dropped' : '');
      if (mine) lostT.push(...ts);
    }
  }
  // (only what is drawn: without the branches left out)
  const lostSet = new Set(lostT);
  const trunk = new MeshBVH(geometryOf(ia.pos, trunkT.filter((_, k) => !lostSet.has(triOf[Math.floor(k / 3)]))));
  checks.push({ layer: 'region', what: `the nerve's fine branches to the lost ${spec.tooth} left out`, ok: lostT.length > 0, value: lostT.length, unit: 'triangles' });

  // ---- the implant's place: position and tilt with the largest margins
  const ridgeTop = (p: THREE.Vector3, dir: THREE.Vector3) => {
    const h = ridgeB.raycastFirst(new THREE.Ray(p.clone().addScaledVector(dir, 1), dir.clone().negate()), THREE.DoubleSide);
    return h ? h.point : null;
  };
  type Place = { top: THREE.Vector3; dir: THREE.Vector3; nerve: number; tooth: [number, number]; plate: number; score: number };
  /** thickness of bone outside a point, towards the cheek and the tongue side */
  const plateAt = (p: THREE.Vector3) => {
    const out: number[] = [];
    for (const sgn of [1, -1]) {
      const dir2 = B.clone().multiplyScalar(sgn);
      const hs = [mand, ridgeB].flatMap((b) => b.raycast(new THREE.Ray(p, dir2), THREE.DoubleSide).map((h) => h.distance));
      // (the jaw's outer surface on that side: not the far side of the arch)
      const near = hs.filter((h) => h < 1.1);
      out.push(near.length ? Math.max(...near) : 0);
    }
    // (cheek side first; its extra half millimetre taken off, so that one number stands for both)
    return Math.min(out[0] - (PLATE_CHEEK - PLATE), out[1]);
  };
  const crownC = c36.clone().setY(-0.75);
  let best: Place | null = null;
  const midS = (sM + sD) / 2;
  for (let ds = -0.1; ds <= 0.1001; ds += 0.05)
    for (let db = -0.2; db <= 0.2001; db += 0.05)
      for (let tb = -16; tb <= 16; tb += 4)
        for (let tt = -8; tt <= 8; tt += 4) {
          const dir = UP.clone().applyAxisAngle(T, deg(tb)).applyAxisAngle(B, deg(tt)).normalize();
          const top = ridgeTop(axisAt(midS + ds).addScaledVector(B, db).setY(-1.2), dir);
          if (!top) continue;
          const at2 = (y: number, r: number, a: number) => top.clone().addScaledVector(dir, -y).addScaledVector(B, r * Math.cos(a)).addScaledVector(T, r * Math.sin(a));
          const nerve = dist(trunk, top.clone().addScaledVector(dir, -LENGTH - TIP_OVER));
          let mes = Infinity, dis = Infinity, plate = Infinity;
          for (let y = 0; y <= LENGTH; y += 0.1) {
            const c = at2(y, 0, 0);
            mes = Math.min(mes, dist(mesB, c) - RADIUS);
            dis = Math.min(dis, dist(disB, c) - RADIUS);
            if (y >= 0.1) plate = Math.min(plate, plateAt(c) - RADIUS);
          }
          const off = top.clone().addScaledVector(dir, 0.45).sub(crownC).setY(0).length();
          const score = Math.min((nerve - NERVE) / 0.2, 1) + Math.min((Math.min(mes, dis) - TOOTH) / 0.1, 1) + 1.4 * Math.min((plate - PLATE) / 0.08, 1) - 0.9 * off - Math.abs(tb) / 60 - Math.abs(tt) / 60;
          if (!best || score > best.score) best = { top, dir, nerve, tooth: [mes, dis], plate, score };
        }
  const im = best!;
  const mm = (x: number) => (x * 10).toFixed(1);
  const TIP = im.top.clone().addScaledVector(im.dir, -LENGTH);
  checks.push({ layer: 'anatomy', what: `drill point (0.5 mm beyond the implant's tip) ↔ inferior alveolar nerve ≥ ${NERVE * 10} mm`, ok: im.nerve >= NERVE, value: im.nerve * 10, unit: 'mm' });
  checks.push({ layer: 'anatomy', what: `implant ↔ ${mesN} ≥ ${TOOTH * 10} mm`, ok: im.tooth[0] >= TOOTH, value: im.tooth[0] * 10, unit: 'mm' });
  checks.push({ layer: 'anatomy', what: `implant ↔ ${disN} ≥ ${TOOTH * 10} mm`, ok: im.tooth[1] >= TOOTH, value: im.tooth[1] * 10, unit: 'mm' });
  checks.push({ layer: 'anatomy', what: `bone left (from 1 mm below its shoulder): ≥ ${PLATE_CHEEK * 10} mm on the cheek side, ≥ ${PLATE * 10} mm on the tongue side`, ok: im.plate >= PLATE, value: im.plate * 10, unit: 'mm' });
  checks.push({ layer: 'anatomy', what: 'the implant stands under the crown (tilt from upright)', ok: im.dir.angleTo(UP) <= deg(18), value: (im.dir.angleTo(UP) * 180) / Math.PI, unit: '°' });

  // ---- frame of the bed: u (towards the front), w; and the ridge's height round each drill's edge
  const U = T.clone().addScaledVector(im.dir, -T.dot(im.dir)).normalize(), W = new THREE.Vector3().crossVectors(im.dir, U).normalize();
  const K = 48;
  const rimOf = (r: number) =>
    Array.from({ length: K }, (_, k) => {
      const a = (k / K) * 2 * Math.PI;
      const p = im.top.clone().addScaledVector(U, r * Math.cos(a)).addScaledVector(W, r * Math.sin(a));
      const h = ridgeTop(p, im.dir);
      return h ? +h.sub(p).dot(im.dir).toFixed(4) : 0;
    });
  // the shoulder is level with the ridge: sunk to the lowest point of the rim (never standing out of the bone)
  const rim0 = rimOf(RADIUS), low = Math.min(...rim0);
  im.top.addScaledVector(im.dir, Math.max(-0.2, low));
  // … and the ridge round it is smoothed flat at that height, as one does before drilling
  for (let k = 0; k < ridgePos.length; k += 3) {
    const p = V(ridgePos, k).sub(im.top), y = p.dot(im.dir), r = p.addScaledVector(im.dir, -y).length();
    if (r > 0.5 || y <= 0 || y > 0.4) continue;
    V(ridgePos, k).addScaledVector(im.dir, -y * (1 - smooth(0.31, 0.5, r))).toArray(ridgePos, k);
  }
  ridgeB = new MeshBVH(geometryOf(ridgePos, ridgeTris));
  {
    const g = geometryOf(ridgePos, ridgeTris);
    g.computeVertexNormals();
    ridgeN.splice(0, ridgeN.length, ...(g.getAttribute('normal').array as Float32Array));
  }
  TIP.copy(im.top).addScaledVector(im.dir, -LENGTH);
  const rims = DRILLS.map(rimOf);
  const proud = -Math.min(...rimOf(RADIUS));
  const nerveEnd = dist(trunk, TIP.clone().addScaledVector(im.dir, -TIP_OVER));
  checks.push({ layer: 'anatomy', what: 'shoulder level with the ridge: stands out of the bone nowhere by more than 0.3 mm; still ≥ 2 mm above the nerve', ok: proud <= 0.03 && nerveEnd >= NERVE, value: proud * 10, unit: 'mm proud' });

  // ---- the handpiece over the longest way out of the drill: head (radius 4.6 mm) clear of the neighbours' crowns
  const headY = 1.58, headR = 0.46;
  let headGap = Infinity, shankGap = Infinity;
  for (let y = 0; y <= 1; y += 0.1) headGap = Math.min(headGap, ...[mesB, disB].map((b) => dist(b, im.top.clone().addScaledVector(im.dir, headY + y)) - headR));
  for (let y = 0; y <= headY; y += 0.1) shankGap = Math.min(shankGap, ...[mesB, disB].map((b) => dist(b, im.top.clone().addScaledVector(im.dir, y)) - DRILLS[DRILLS.length - 1]));
  checks.push({ layer: 'mechanics', what: `handpiece and drill clear of the crowns of ${mesN} and ${disN}`, ok: headGap > 0 && shankGap > 0.05, value: Math.min(headGap, shankGap) * 10, unit: 'mm' });

  // ---- what the bone and the gum lose
  const mg = m.geometries.get('mandible')!, mp = mg.getAttribute('position'), mi = mg.getIndex()!;
  const drop: number[] = [], keep: number[] = [];
  for (let t = 0; t < mi.count / 3; t++) {
    const ids = [0, 1, 2].map((k) => mi.getX(3 * t + k));
    const c = ids.reduce((a, i) => a.add(new THREE.Vector3().fromBufferAttribute(mp, i)), new THREE.Vector3()).divideScalar(3);
    let gone = false;
    if (c.distanceTo(O0) < 1.6) {
      const { s, th, r } = polar(c);
      const inside = s > S0 && s < S1 && Math.abs(th) < deg(76);
      if (inside) {
        const x = Math.max(0, Math.min(NU, Math.round(((s - S0) / (S1 - S0)) * NU)));
        const j = Math.round(th <= 0 ? ((th + TH) / TH) * NB : NB + 1 + (th / TH) * NHALF);
        gone = r < patchR[x][j] - 0.012 && (inOld(c) || dist(oldTooth, c) < 0.09);
      } else gone = r < 0.75 && (inOld(c) || dist(oldTooth, c) < 0.05) && !(Number.isFinite(first(mand, s, th)) && first(mand, s, th) - r < 0.03);
      // (bone that stood above the healed ridge: the old socket's rim)
      if (inside && !gone && s > sD - 0.05 && s < sM + 0.05 && Math.abs(th) < deg(60)) {
        const x = Math.round(((s - S0) / (S1 - S0)) * NU), j = Math.round(th <= 0 ? ((th + TH) / TH) * NB : NB + 1 + (th / TH) * NHALF);
        gone = r > patchR[x][j];
      }
    }
    if (gone) drop.push(t);
    else keep.push(...ids);
  }
  const gg = m.geometries.get('gingiva')!, gp = gg.getAttribute('position'), gi = gg.getIndex()!;
  const gumDrop = new Set<number>();
  for (let t = 0; t < gi.count / 3; t++) {
    const c = [0, 1, 2].reduce((a, k) => a.add(new THREE.Vector3().fromBufferAttribute(gp, gi.getX(3 * t + k))), new THREE.Vector3()).divideScalar(3);
    if (c.distanceTo(O0) > 1.9) continue;
    const { s, th } = polar(c);
    if (s > S0 && s < S1 && Math.abs(th) < TH) {
      // every corner under the solid part of the shell (a triangle reaching beyond it would leave a hole)
      const cn = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(gp, gi.getX(3 * t + k)));
      const under = [...cn, c, cn[0].clone().lerp(cn[1], 0.5), cn[1].clone().lerp(cn[2], 0.5), cn[2].clone().lerp(cn[0], 0.5)].every((p) => {
        const v = polar(p);
        if (v.s <= S0 || v.s >= S1 || Math.abs(v.th) >= TH) return false;
        return fade(Math.round(((v.s - S0) / (S1 - S0)) * NU), Math.round(v.th <= 0 ? ((v.th + TH) / TH) * NB : NB + 1 + (v.th / TH) * NHALF)) > 0.96;
      });
      // and what is left of the gum that stood between the lost tooth and its neighbours, above the healed ridge
      const { r } = polar(c);
      const i = Math.round(((s - S0) / (S1 - S0)) * NU), j = Math.round(th <= 0 ? ((th + TH) / TH) * NB : NB + 1 + (th / TH) * NHALF);
      const spike = cn.every((p) => polar(p).s > sD - 0.08 && polar(p).s < sM + 0.08) && Math.abs(th) < deg(62) && r > outR[i][j] + 0.03;
      if (under || spike) gumDrop.add(t);
    }
  }
  const gumCut = lowerGum(m, gumDrop);
  checks.push({ layer: 'region', what: `healed ridge between ${mesN} and ${disN} (schematic): the old socket (${drop.length} triangles) closed over, the gum over it ${(GUM * 10).toFixed(1)} mm thick`, ok: drop.length > 50 && gumDrop.size > 50 });

  // ---- the cut: down the front release, back along the crest … drawn as one line: release (back), crest, release (front)
  const incisionPts: THREE.Vector3[] = [], incN: THREE.Vector3[] = [];
  const addCut = (i: number, j: number) => (incisionPts.push(V(pos, 3 * O[i][j])), incN.push(dirAt(thOf(j))));
  for (let j = jB - 1; j > NB + 1; j--) addCut(i0, j);
  const n0 = incisionPts.length;
  for (let i = i0; i <= i1; i++) addCut(i, NB + 1);
  const n1 = incisionPts.length;
  for (let j = NB + 2; j < jB; j++) addCut(i1, j);
  const len = (a: THREE.Vector3[]) => a.reduce((x, p, k) => (k ? x + p.distanceTo(a[k - 1]) : 0), 0);
  checks.push({ layer: 'region', what: 'mid-crestal incision over the healed ridge (lies on bone, stops short of both neighbours)', ok: len(incisionPts.slice(n0, n1)) > 0.8, value: len(incisionPts.slice(n0, n1)) * 10, unit: 'mm long' });
  const nearTooth = Math.min(...incisionPts.map((p) => Math.min(dist(mesB, p), dist(disB, p))));
  checks.push({ layer: 'region', what: `the gum round ${mesN} and ${disN} is left in place: cut ↔ teeth`, ok: nearTooth >= 0.05, value: nearTooth * 10, unit: 'mm' });

  // ---- sutures: on the crest in front of and behind the cap, and one on each release
  const sutures: { p: Vec3; n: Vec3; t: Vec3 }[] = [];
  const stitch = (k: number) => {
    const a = incisionPts[Math.max(0, k - 1)], b = incisionPts[Math.min(incisionPts.length - 1, k + 1)];
    sutures.push({ p: r3(incisionPts[k]), n: r3(incN[k]), t: r3(b.clone().sub(a).normalize()) });
  };
  stitch(Math.round(n0 * 0.45));
  const capS = polar(im.top).s;
  for (const ds of [-0.42, 0.42]) {
    let k = n0;
    for (let x = n0; x < n1; x++) if (Math.abs(polar(incisionPts[x]).s - capS - ds) < Math.abs(polar(incisionPts[k]).s - capS - ds)) k = x;
    stitch(Math.min(n1 - 3, Math.max(n0 + 2, k)));
  }
  stitch(Math.round(mix(n1, incisionPts.length - 1, 0.55)));

  // ---- the crown: the model's own crown of the lost tooth from its neck up, on a neck that comes out of the implant
  const crown = (() => {
    const g = m.geometries.get(toothId)!, a = geoArrays(g);
    const cutY = Math.max(-1.02, im.top.y + 0.12);
    const map = new Map<string, number>(), P: number[] = [], F: number[] = [], loop: THREE.Vector3[] = [];
    const add = (p: THREE.Vector3) => {
      const k = `${p.x.toFixed(4)},${p.y.toFixed(4)},${p.z.toFixed(4)}`;
      let i = map.get(k);
      if (i === undefined) map.set(k, (i = P.push(p.x, p.y, p.z) / 3 - 1));
      return i;
    };
    const vol = (() => {
      let v = 0;
      for (let t = 0; t < a.tris.length; t += 3) v += V(a.pos, 3 * a.tris[t]).dot(V(a.pos, 3 * a.tris[t + 1]).cross(V(a.pos, 3 * a.tris[t + 2])));
      return v;
    })();
    for (let t = 0; t < a.tris.length; t += 3) {
      const tr = [0, 1, 2].map((k) => V(a.pos, 3 * a.tris[t + (vol < 0 && k ? 3 - k : k)]));
      const poly: THREE.Vector3[] = [], cutP: THREE.Vector3[] = [];
      for (let k = 0; k < 3; k++) {
        const p = tr[k], r = tr[(k + 1) % 3];
        if (p.y >= cutY) poly.push(p);
        if (p.y >= cutY !== r.y >= cutY) {
          const x = p.clone().lerp(r, (cutY - p.y) / (r.y - p.y));
          poly.push(x);
          cutP.push(x);
        }
      }
      loop.push(...cutP);
      for (let k = 1; k + 1 < poly.length; k++) F.push(add(poly[0]), add(poly[k]), add(poly[k + 1]));
    }
    // the outline of the cut, as a radius round the implant's axis (outermost: inner surfaces such as the pulp ignored)
    const N = 48, c = im.top.clone().addScaledVector(im.dir, (cutY - im.top.y) / im.dir.y);
    const rad = Array(N).fill(0) as number[];
    for (const p of loop) {
      const k = Math.round(((Math.atan2(p.z - c.z, p.x - c.x) + 2 * Math.PI) / (2 * Math.PI)) * N) % N;
      rad[k] = Math.max(rad[k], Math.hypot(p.x - c.x, p.z - c.z));
    }
    for (let k = 0; k < N; k++) if (!rad[k]) {
      let x = 1;
      while (!rad[(k + x) % N] && !rad[(k - x + N) % N]) x++;
      rad[k] = rad[(k + x) % N] || rad[(k - x + N) % N];
    }
    const ring: number[][] = [];
    const steps = 7;
    for (let y = 0; y <= steps; y++) {
      const t = y / steps, cc = im.top.clone().lerp(c, t);
      ring.push(Array.from({ length: N }, (_, k) => {
        const an = (k / N) * 2 * Math.PI, r = mix(0.2, rad[k] * 0.995, t * t * (3 - 2 * t));
        return P.push(cc.x + r * Math.cos(an), cc.y + (y === steps ? 0.004 : 0), cc.z + r * Math.sin(an)) / 3 - 1;
      }));
    }
    for (let y = 0; y < steps; y++) for (let k = 0; k < N; k++) {
      const k2 = (k + 1) % N;
      F.push(ring[y][k], ring[y + 1][k], ring[y][k2], ring[y][k2], ring[y + 1][k], ring[y + 1][k2]);
    }
    return { pos: P, tris: F };
  })();

  // ---- the needle (inferior alveolar nerve block), as for any lower tooth on this side
  const needle = planNeedle(m, side, [obstacle('mandible', mand), ...lowerTeeth.map((id) => obstacle(id, m.bvh(id)))], c36);
  checks.push(...needle.checks);
  // the second injection: into the cheek-side gum next to the gap (buccal nerve)
  const buccalAt = (() => {
    const tip = at((sM + sD) / 2 - 0.25, deg(42), 0), out2 = dirAt(deg(42));
    const g = ridgeB.raycastFirst(new THREE.Ray(tip.clone().addScaledVector(out2, 2), out2.clone().negate()), THREE.DoubleSide);
    if (g) tip.copy(g.point);
    tip.addScaledVector(out2, 0.08);
    const dir = B.clone().multiplyScalar(0.45).addScaledVector(T, 0.75).addScaledVector(UP, 0.5).normalize();
    return { entry: tip.clone().addScaledVector(dir, 0.35), tip, barrel: tip.clone().addScaledVector(dir, 2) };
  })();

  // ---- instruments for the flap (cheek side, middle column)
  const iMid = (i0 + i1) >> 1, fB = frames[1][iMid];
  const elevator = Array.from({ length: 11 }, (_, k) => {
    const sf = peelFront(k / 10, fB.S), j = Math.round(mix(jB, NB + 1, Math.min(1, sf / fB.S))), n = dirAt(thOf(j));
    return { p: r3(pI(iMid, j).addScaledVector(n, 0.012).addScaledVector(fB.d, 0.1)), n: r3(n), d: r3(fB.d) };
  });
  const jR = Math.round(mix(NB + 1, jB, 0.35));
  const rI = flapPoint(I[iMid][jR], 1), rN = rI.clone().sub(flapPoint(O[iMid][jR], 1)).normalize();
  const retractor = { p: r3(rI.clone().addScaledVector(rN, 0.06)), n: r3(rN), along: r3(T) };

  // ---- the distances shown while planning and in the look through the bone
  const nearest = (b: MeshBVH, p: THREE.Vector3) => (b.closestPointToPoint(p, tmp), tmp.point.clone());
  const measures: NonNullable<SurgeryKit['measures']> = [];
  const toNerve = nearest(trunk, TIP);
  measures.push({ a: r3(TIP), b: r3(toNerve), text: `${mm(TIP.distanceTo(toNerve))} mm to the nerve` });
  for (const [b, n] of [[mesB, mesN], [disB, disN]] as const) {
    // straight across from the side of the implant to the root (bone level and below)
    let bd = Infinity, pa = im.top, pb = im.top;
    const g = (b as unknown as { geometry: THREE.BufferGeometry }).geometry.getAttribute('position');
    for (let k = 0; k < g.count; k++) {
      const x = new THREE.Vector3().fromBufferAttribute(g, k), y = x.clone().sub(im.top).dot(im.dir);
      if (y > 0 || y < -LENGTH) continue;
      const c = im.top.clone().addScaledVector(im.dir, y), dd = x.distanceTo(c) - RADIUS;
      if (dd < bd) [bd, pa, pb] = [dd, c.addScaledVector(x.clone().sub(c).normalize(), RADIUS), x];
    }
    measures.push({ a: r3(pa), b: r3(pb), text: `${mm(bd)} mm to ${n}`, planOnly: true });
  }

  // ---- visibility
  const guide = resolvedGuide(m, d);
  const meshOf = (id: string) => geoArrays(m.geometries.get(id)!);
  const teethParts: Part[] = lowerTeeth.map((id) => ({ name: id, ...meshOf(id) }));
  const mArr = meshOf('mandible'), gArr = meshOf('gingiva');
  const cyl = (r: number, y0: number, y1: number, n = 24) => {
    const g = new THREE.CylinderGeometry(r, r, y1 - y0, n, 1).translate(0, (y0 + y1) / 2, 0);
    return geoArrays(g, new THREE.Matrix4().compose(im.top, new THREE.Quaternion().setFromUnitVectors(UP, im.dir), new THREE.Vector3(1, 1, 1)));
  };
  const outside = (tr: number[], ps: ArrayLike<number>, r: number) => {
    // triangles that a hole of radius r takes away
    const out: number[] = [];
    for (let t = 0; t < tr.length; t += 3) {
      const c = V(ps, 3 * tr[t]).add(V(ps, 3 * tr[t + 1])).add(V(ps, 3 * tr[t + 2])).divideScalar(3).sub(im.top);
      const y = c.dot(im.dir);
      if (y > -LENGTH - 0.05 && y < 0.3 && c.addScaledVector(im.dir, -y).length() < r) continue;
      out.push(tr[t], tr[t + 1], tr[t + 2]);
    }
    return out;
  };
  let stepNow = 0;
  const handled = new Set(['mandible', 'gingiva', toothId, ...lowerTeeth]);
  const highlightParts = (i: number): Part[] => [...new Set(guide.steps[i].groups.flatMap((g) => g.ids).filter((id) => !handled.has(id) && m.geometries.has(id)))].map((id) => ({ name: id, ...meshOf(id) }));
  const fixtureArr = cyl(RADIUS, -LENGTH, 0), capArr = cyl(0.29, 0, 0.4);
  const holeR = (vs: VisualState) => {
    const h = bedAt(DRILLS, vs).holes[0];
    return h ? DRILLS[h.k] : 0;
  };
  const partsAt = (vs: VisualState): Part[] => {
    const out: Part[] = [...teethParts, ...highlightParts(stepNow)];
    if (vs.solid < 0.5) return out;
    const r = (vs.fixture ?? 0) > 0.5 ? RADIUS : holeR(vs);
    out.push({ name: 'mandible', pos: mArr.pos, tris: r ? outside(keep, mArr.pos, r) : keep }, { name: 'window', pos: ridgePos, tris: r ? outside(ridgeTris, ridgePos, r) : ridgeTris });
    out.push({ name: 'gingiva', pos: gArr.pos, tris: gumCut.keep }, { name: 'tissue', pos: flapAt(vs.flap), tris });
    if (vs.fixture) out.push({ name: 'implant', ...fixtureArr });
    if ((vs.cap ?? 0) > 0.5 && !vs.crown) out.push({ name: 'cap', ...capArr });
    if (vs.crown) out.push({ name: 'crown', ...crown });
    return out;
  };
  const outerFlap = tris.reduce<number[]>((a, _, k) => {
    if (k % 3 === 0 && [0, 1, 2].every((x) => flapA[tris[k + x]] && !rawA[tris[k + x]] && sideOf[tris[k + x]] === 1)) a.push(tris[k], tris[k + 1], tris[k + 2]);
    return a;
  }, []);
  // the bare ridge between the neighbours
  const bare = ridgeTris.reduce<number[]>((a, _, k) => {
    if (k % 3) return a;
    const { s, th } = polar(V(ridgePos, 3 * ridgeTris[k]));
    if (s > sD + 0.12 && s < sM - 0.12 && Math.abs(th) < deg(36)) a.push(ridgeTris[k], ridgeTris[k + 1], ridgeTris[k + 2]);
    return a;
  }, []);
  // (what stands out of the gum)
  const crownOf = (id: string) => {
    const g = meshOf(id), ys = Array.from({ length: g.pos.length / 3 }, (_, k) => g.pos[3 * k + 1]), lim = mix(Math.max(...ys), Math.min(...ys), 0.3), t: number[] = [];
    for (let k = 0; k < g.tris.length; k += 3) if ([0, 1, 2].every((x) => ys[g.tris[k + x]] > lim)) t.push(g.tris[k], g.tris[k + 1], g.tris[k + 2]);
    return { pos: g.pos, tris: t };
  };
  const targetsFor = (prev: VisualState, next: VisualState): Target[] => {
    const out: Target[] = [];
    const add = (key: string, what: string, at3: VisualState, geo: Pick<Target, 'shape' | 'samples' | 'probe'>, ownP: string[], hide: string[]) => out.push({ key, what, kind: 'action', at: at3, own: ownP, hide, ...geo });
    for (const [k] of VISUAL_ORDER) {
      if ((next[k] ?? 0) <= (prev[k] ?? 0) || k === 'solid' || k === 'healed') continue;
      const mid = midState(prev, next, k);
      if (k === 'xray') {
        add('implant', 'the planned implant in the ridge', next, surfaceTarget(fixtureArr), ['implant'], ['implant']);
        add('measures', 'the distances to the nerve and to the neighbours', next, curveTarget(measures.flatMap((x) => [0, 0.5, 1].map((t) => V(x.a).lerp(V(x.b), t)))), [mesId, disId, ianId, 'implant'], ['measures']);
      }
      if (k === 'needle' && needle.path) {
        const n = needle.path;
        const ps = Array.from({ length: 10 }, (_, j) => n.barrel.clone().lerp(n.entry, j / 9));
        for (let j = 1; j <= 8; j++) ps.push(n.entry.clone().lerp(n.tip, (j / 8) * mid.needle));
        add('needle', 'syringe and needle: nerve block', { ...mid, needle: 0.2 }, curveTarget(ps), [], ['needle']);
        add('needle2', 'syringe and needle: cheek side', { ...mid, needle: 0.8 }, curveTarget(Array.from({ length: 12 }, (_, j) => buccalAt.entry.clone().lerp(buccalAt.barrel, 1.6 * (1 - j / 11)))), [], ['needle']);
      }
      if (k === 'numb') {
        const f = [4, 5, 7].map((n) => q * 10 + n);
        add('numb', `the teeth going numb (${f.join(', ')})`, mid, surfaceTarget(mergeArrays(f.map((n) => crownOf(byFdi.get(n)!)))), f.map((n) => byFdi.get(n)!), f.map((n) => `tooth:${n}`));
      }
      if (k === 'incision') add('incision', 'the cut along the ridge with its releases', next, curveTarget(incisionPts), ['tissue'], ['incision', 'tissue']);
      if (k === 'flap') add('flap', 'the raised flap and the bare ridge', next, surfaceTarget(mergeArrays([{ pos: ridgePos, tris: bare }, { pos: flapAt(1), tris: outerFlap }])), ['window', 'tissue'], ['window', 'tissue']);
      if (k === 'drill' || k === 'widen') {
        const w = { ...next, [k]: k === 'drill' ? 0.42 : 0.8 };
        const tl = bedAt(DRILLS, w).tool!;
        const base = -tl.tip * LENGTH;
        add('drill', k === 'drill' ? 'the pilot drill going into the ridge' : 'the last drill widening the bed', w, curveTarget(Array.from({ length: 12 }, (_, j) => im.top.clone().addScaledVector(im.dir, mix(Math.max(0.03, base), base + 2.3, j / 11)))), ['drill'], ['drill']);
        const r = DRILLS[DRILLS.length - 1], rm = rims[DRILLS.length - 1];
        if (k === 'widen') add('hole', 'the finished bed', next, curveTarget(Array.from({ length: K / 2 }, (_, j) => im.top.clone().addScaledVector(U, r * Math.cos((j / K) * 4 * Math.PI)).addScaledVector(W, r * Math.sin((j / K) * 4 * Math.PI)).addScaledVector(im.dir, rm[2 * j] + 0.01))), ['window'], ['window', 'bed']);
      }
      if (k === 'fixture') {
        const w = { ...next, fixture: 0.45 };
        add('implant', 'the implant being screwed in (the part still above the bone)', w, surfaceTarget(cyl(RADIUS, 0.05, 0.75)), ['implant'], ['implant']);
      }
      if (k === 'cap') add('cap', 'the healing cap on the implant', next, surfaceTarget(capArr), ['cap'], ['cap']);
      if (k === 'sutures') add('sutures', 'the closed cut round the cap', next, curveTarget(incisionPts.slice(n0 - 3, n1 + 3).filter((p) => dist(ridgeB, p) > 0 && polar(p).s !== capS && Math.abs(polar(p).s - capS) > 0.33)), ['tissue'], ['sutures', 'tissue', 'incision']);
      if (k === 'crown') add('crown', 'the crown on the implant', next, surfaceTarget(crown), ['crown'], ['crown']);
    }
    out.push({ key: 'orient', what: `orientation: ${mesN} and ${disN}`, kind: 'orientation', at: next, own: [mesId, disId], hide: [`tooth:${mesN}`, `tooth:${disN}`], ...surfaceTarget(mergeArrays([meshOf(mesId), meshOf(disId)])) });
    return out;
  };
  const vis = planViews(m, d, {
    targetsFor: (i, a, b) => ((stepNow = i), targetsFor(a, b)),
    partsAt: (vs, i) => ((stepNow = i), partsAt(vs)),
    solidIds: ['mandible', ...lowerTeeth],
    // from the cheek side: a look through the bone then shows how far the nerve is (not for the nerve block)
    dirOk: (v) => (stepNow === 1 ? v.z > 0.5 && v.y > 0.15 && v.x * (side === 'left' ? 1 : -1) > -0.45 : v.dot(B) > 0.25),
    store,
  });

  if (process.env.KIT_DEBUG)
    console.log({ gap: [sD, sM], crestY: cols.filter((i) => i % 12 === 0).map((i) => at(sOf(i), 0, boneR[i][NB]).y.toFixed(2)).join(' '), top: r3(im.top), dir: r3(im.dir), im: { nerve: mm(im.nerve), tooth: im.tooth.map(mm), plate: mm(im.plate) }, turnB: turn[1].slice(i0, i1 + 1).filter((_, i) => i % 5 === 0).map((x) => ((x * 180) / Math.PI).toFixed(0)).join(' '), turnL: turn[0].slice(i0, i1 + 1).filter((_, i) => i % 5 === 0).map((x) => ((x * 180) / Math.PI).toFixed(0)).join(' '), restBlocked: restBlocked.size, drop: drop.length, gumDrop: gumDrop.size, measures });

  const nv = pos.length / 3;
  const frameOf = (k: number) => frames[sideOf[k]][Math.max(0, colOf[k])];
  const fill = (n: number, f: (k: number) => number[]) => {
    const a = new Float32Array(nv * n);
    for (let k = 0; k < nv; k++) a.set(f(k), n * k);
    return a;
  };
  const kit: Omit<SurgeryKit, 'version' | 'id' | 'bin' | 'checks' | 'stats'> = {
    replaces: [toothId, 'mandible', 'gingiva', ...lowerTeeth],
    solid: ['mandible', 'gingiva', ...lowerTeeth],
    tooth: { id: toothId },
    bone: { source: 'mandible', sourceTris: mi.count / 3, drop: store('u32', drop), patchPos: store('f32', ridgePos), patchRemoveAt: store('f32', new Array(ridgePos.length / 3).fill(2)), patchIdx: store('u32', ridgeTris), patchNrm: store('f32', ridgeN) },
    gingiva: { source: 'gingiva', sourceTris: gumCut.sourceTris, drop: store('u32', gumCut.drop) },
    tissue: {
      pos: store('f32', pos),
      tris: store('u32', tris),
      flap: store('f32', flapA),
      bend: store('f32', bendA),
      raw: store('f32', rawA),
      owner: store('f32', new Float32Array(nv)),
      peel: store('f32', new Float32Array(3)),
      turn: store('f32', turnA),
      fade: store('f32', fadeA),
      hingeP: store('f32', fill(3, (k) => frameOf(k).h.toArray())),
      hingeA: store('f32', fill(3, (k) => frameOf(k).a.toArray())),
      hingeD: store('f32', fill(4, (k) => [...frameOf(k).d.toArray(), frameOf(k).S])),
    },
    flap: { hinge: [r3(frames[1][i0].h), r3(frames[1][i1].h)] },
    incision: incisionPts.map(r3),
    crown: null,
    roots: null,
    whole: null,
    implant: {
      top: r3(im.top),
      dir: r3(im.dir),
      u: r3(U),
      length: LENGTH,
      radius: RADIUS,
      drills: DRILLS,
      rims,
      crown: { pos: store('f32', crown.pos), tris: store('u32', crown.tris) },
      out: r3(T.clone().addScaledVector(B, -0.35).normalize()),
      elevator,
      retractor,
    },
    measures,
    measuresFrom: 'drill',
    trim: { id: ianId, sourceTris: ia.tris.length / 3, drop: store('u32', lostT) },
    needle: null,
    needles: needle.path ? [{ ...needle.path, label: 'Nerve block' }, { ...buccalAt, label: 'Cheek side' }].map((n) => ({ label: n.label, entry: r3(n.entry), tip: r3(n.tip), barrel: r3(n.barrel) })) : undefined,
    numb: numbedBy(m, side, q).filter((id) => id !== toothId),
    sutures,
    views: vis.views,
  };
  const all: KitCheck[] = [...checks, ...vis.checks];
  return { kit, checks: all, stats: { nerveMm: +mm(TIP.distanceTo(toNerve)), plateMm: +mm(im.plate), tiltDeg: +((im.dir.angleTo(UP) * 180) / Math.PI).toFixed(0) } };
}

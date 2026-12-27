// Lateral-window sinus lift with an implant in the same session, measured and checked on the atlas model (upper left 26).
// The model has every tooth and no sinus: the gap is made by leaving the tooth out and closing its socket (healed ridge),
// the sinus is derived (sinus.ts) with its floor grown down into the gap, as after a tooth lost long ago. Schematic.
//
// Built and checked:
//   - the healed ridge and the gum over it, a flap from the crest up the cheek side, wider at its base
//   - the sinus with 4 mm of bone left under it; the oval window in its cheek wall: clear of the roots, above the floor
//   - the lining: the sinus surface itself, raised off the floor into a roof over the graft
//   - the implant: held by the ridge, its tip under the raised lining; the graft grains around it
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { toothFrame, type Vec3 } from '../../src/anatomy/frame.ts';
import { VISUAL_ORDER, midState, type BinRef, type KitCheck, type SurgeryKit, type VisualState } from '../../src/surgery/kit.ts';
import { bedAt, liftAt, peelFront, peelPoint, type PeelFrame } from '../../src/surgery/motion.ts';
import type { SurgeryDef } from '../../src/surgery/types.ts';
import type { Model } from '../scene/model.ts';
import { jawGum, mergeArrays, numbedBy } from './common.ts';
import type { Check } from './field.ts';
import { geometryOf, insideOf } from './mechanics.ts';
import { deriveSinus } from './sinus.ts';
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
const BONE_LEFT = 0.4; // bone under the sinus: 4 mm
const TOOTH = 0.15; // ≥ 1.5 mm to the neighbours' roots
const WINDOW = { a: 0.31, b: 0.22, rootClear: 0.15, aboveFloor: 0.2 }; // oval 6.2 × 4.4 mm (a single gap)
const GUM = 0.2;
const DEBUG = !!process.env.KIT_DEBUG;

export function buildLift(m: Model, d: SurgeryDef, store: (type: 'f32' | 'u32', data: ArrayLike<number>) => BinRef) {
  const spec = d.lift!;
  const checks: Check[] = [];
  const byFdi = new Map(m.structures.filter((s) => s.fdi).map((s) => [s.fdi!, s.id]));
  const toothId = byFdi.get(spec.tooth)!;
  const side = m.byId.get(toothId)!.side as 'left' | 'right';
  const q = Math.floor(spec.tooth / 10);
  const maxId = `maxilla_${side}`, zygId = `zygomatic_bone_${side}`;
  const upperTeeth = m.structures.filter((s) => s.fdi && Math.floor(s.fdi / 10) <= 2 && s.id !== toothId).map((s) => s.id);
  const centres = m.toothCentres();
  const fr = toothFrame(spec.tooth, centres)!;
  const B = V(fr.buccal).setY(0).normalize(), T = V(fr.mesial).setY(0).normalize(), DOWN = new THREE.Vector3(0, -1, 0);
  T.addScaledVector(B, -T.dot(B)).normalize();
  const [mesN, disN] = spec.neighbours.slice().sort((a, b) => V(centres[b]).sub(V(centres[a])).dot(T));
  const mesId = byFdi.get(mesN)!, disId = byFdi.get(disN)!;
  const jaw = m.bvh(maxId), gumB = m.bvh('gingiva'), oldTooth = m.bvh(toothId), zyg = m.bvh(zygId);
  const mesB = m.bvh(mesId), disB = m.bvh(disId);
  const inOld = insideOf(oldTooth), inMes = insideOf(mesB), inDis = insideOf(disB);
  const tmp = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 };
  const dist = (b: MeshBVH, p: THREE.Vector3) => (b.closestPointToPoint(p, tmp), tmp.distance);

  // ---- sections across the ridge: station s (cm along the arch, + = towards the front), angle th round a line inside
  // the bone (0 = down to the crest, + = cheek side) and distance r from that line
  const c26 = V(centres[spec.tooth]);
  const O0 = c26.clone().addScaledVector(B, -0.1).setY(1.9);
  const axisAt = (s: number) => O0.clone().addScaledVector(T, s);
  const dirAt = (th: number) => DOWN.clone().multiplyScalar(Math.cos(th)).addScaledVector(B, Math.sin(th));
  const at = (s: number, th: number, r: number) => axisAt(s).addScaledVector(dirAt(th), r);
  const polar = (p: THREE.Vector3) => {
    const v = p.clone().sub(O0);
    return { s: v.dot(T), th: Math.atan2(v.dot(B), -v.y), r: Math.hypot(v.dot(B), v.y) };
  };
  const FAR = 3.2;
  const first = (bvh: MeshBVH, s: number, th: number) => {
    const h = bvh.raycastFirst(new THREE.Ray(at(s, th, FAR), dirAt(th).negate()), THREE.DoubleSide);
    return h ? FAR - h.distance : NaN;
  };
  const reach = (sgn: 1 | -1, b: MeshBVH) => {
    const h = b.raycastFirst(new THREE.Ray(axisAt(0).setY(0.25), T.clone().multiplyScalar(sgn)), THREE.DoubleSide);
    return h ? h.distance * sgn : sgn * 0.6;
  };
  const sM = reach(1, mesB), sD = reach(-1, disB), sMid = (sM + sD) / 2;
  checks.push({ layer: 'region', what: `gap between ${mesN} and ${disN} at the level of the ridge (an implant of ${RADIUS * 20} mm needs ≥ ${(RADIUS * 20 + 3).toFixed(1)} mm)`, ok: sM - sD >= 2 * RADIUS + 0.3, value: (sM - sD) * 10, unit: 'mm' });

  // ---- the healed ridge and the gum over it: one grid. On the cheek side the columns spread towards the base of the flap
  const S0 = sD - 0.42, S1 = sM + 0.42, NU = 96;
  const TP = deg(66), TC = deg(98), NHALF = 40; // rows: palate −TP … 0 | 0 … TC cheek (the crest row twice: the cut)
  const NB = 26, NR = NB + NHALF + 2; // row NB is the crest on the palatal side, NB + 1 the same line on the cheek side
  const cols0 = [...Array(NU + 1).keys()];
  const colS = (i: number) => mix(S0, S1, i / NU);
  const thOf = (j: number) => (j <= NB ? mix(-TP, 0, j / NB) : mix(0, TC, (j - NB - 1) / NHALF));
  const fan = (th: number) => 1 + 0.75 * smooth(deg(16), deg(62), th);
  const sOf = (i: number, j: number) => sMid + (colS(i) - sMid) * fan(thOf(j));
  /** column (fraction) and row (fraction) of a point */
  const gridOf = (s: number, th: number) => ({ x: ((sMid + (s - sMid) / fan(th) - S0) / (S1 - S0)) * NU, y: th <= 0 ? ((th + TP) / TP) * NB : NB + 1 + (th / TC) * NHALF });
  const near = (s: number, th: number) => {
    const g = gridOf(s, th);
    return { i: Math.max(0, Math.min(NU, Math.round(g.x))), j: Math.max(0, Math.min(NR - 1, Math.round(g.y))), in: g.x > 0 && g.x < NU && th > -TP && th < TC };
  };
  const boneR: number[][] = [], gumR: number[][] = [], boneRaw: number[][] = [], gumOwn: boolean[][] = [];
  for (let i = 0; i <= NU; i++) {
    const raw = Array.from({ length: NR }, (_, j) => first(jaw, sOf(i, j), thOf(j)));
    const gum = Array.from({ length: NR }, (_, j) => first(gumB, sOf(i, j), thOf(j)));
    boneRaw.push(raw);
    // the jaw's own surface beside the crest on that side (mean over 30–44°)
    const beside = (sgn: number) => {
      const v = raw.filter((x, j) => Number.isFinite(x) && x > 0.9 && Math.abs(thOf(j) * sgn - deg(37)) < deg(7));
      return v.length ? v.reduce((x, y) => x + y, 0) / v.length : 1.25;
    };
    const e = [beside(-1), beside(1)];
    boneR.push(raw.map((r, j) => {
      const th = thOf(j), a2 = Math.abs(th), t = Math.min(1, a2 / deg(37));
      const p = mix(1.56, e[th > 0 ? 1 : 0], t * t * (3 - 2 * t));
      const own2 = Number.isFinite(r) && r > 0.5 && Math.abs(r - p) < 0.25 + 1.2 * smooth(deg(40), deg(60), a2) ? r : p;
      return mix(p, own2, smooth(deg(26), deg(44), a2));
    }));
    const real = gum.map((g, j) => Number.isFinite(g) && g > Math.max(boneR[i][j], raw[j] || 0) - 0.03 && g < Math.max(boneR[i][j], raw[j] || 0) + 0.45);
    gumOwn.push(real);
    gumR.push(gum.map((g, j) => (real[j] ? g : boneR[i][j] + mix(0.2, 0.12, smooth(deg(40), deg(70), Math.abs(thOf(j)))))));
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
  blur(boneR, 14, (_, j) => smooth(deg(48), deg(60), Math.abs(thOf(j))));
  blur(boneR, 3, () => 0);
  // the patch lies on the jaw's own surface at its border and sinks into it there (no seam)
  const patchR = boneR.map((col, i) => col.map((r, j) => {
    const th = thOf(j), s = colS(i);
    const out = Math.max(smooth(deg(84), deg(95), th), 1 - smooth(-deg(63), -deg(50), th), 1 - smooth(sD - 0.3, sD - 0.14, s), smooth(sM + 0.14, sM + 0.3, s));
    return r + mix(0.006, -0.05, out);
  }));

  // ---- the gum: the ridge plus its thickness in the gap, the model's own gum at the neighbours and at the sides
  const inner = (i: number) => smooth(sD - 0.16, sD + 0.16, colS(i)) * (1 - smooth(sM - 0.16, sM + 0.16, colS(i)));
  const outR = boneR.map((col, i) => col.map((r, j) => {
    const a = Math.abs(thOf(j));
    const own = Math.min(Math.max(gumR[i][j], r + 0.05), r + 0.3);
    const w = inner(i) * (1 - smooth(deg(30), deg(56), a));
    return mix(own, r + GUM * (1 - 0.4 * smooth(deg(30), deg(60), thOf(j))), w);
  }));
  blur(outR, 10, () => 0);
  // never under the jaw's own surface (the shelf beside 37 stands far out)
  for (let i = 0; i <= NU; i++) for (let j = 0; j < NR; j++) if (Math.abs(thOf(j)) > deg(38) && Number.isFinite(boneRaw[i][j]) && Math.abs(boneRaw[i][j] - boneR[i][j]) < 0.5) outR[i][j] = Math.max(outR[i][j], boneRaw[i][j] + 0.05);
  const own = (i: number, j: number) => (gumOwn[i][j] ? 1 : 0);
  // where the jaw has no gum of its own, the shell ends too (not between the neighbours: there it is new)
  let there = cols0.map((i) => Array.from({ length: NR }, (_, j) => (own(i, j) || thOf(j) > -deg(45) ? 1 : 0)));
  // (drawn back a little from the edge of the jaw's own gum, then softened: no toothed border)
  for (let it = 0; it < 3; it++) there = there.map((c, i) => c.map((v, j) => Math.min(v, there[i - 1]?.[j] ?? 1, there[i + 1]?.[j] ?? 1, c[j - 1] ?? 1, c[j + 1] ?? 1)));
  for (let it = 0; it < 6; it++) there = there.map((c, i) => c.map((v, j) => Math.min(v, ((there[i - 1]?.[j] ?? v) + (there[i + 1]?.[j] ?? v) + (c[j - 1] ?? v) + (c[j + 1] ?? v) + 2 * v) / 6)));
  // it runs out into the model's gum: there it lies a hair above it and fades
  const HINGE = { b: deg(77), l: deg(22) }; // (below the foot of the cheekbone, where the jaw turns sharply outwards)
  const fade = (i: number, j: number) => {
    const s = colS(i);
    return smooth(S0, S0 + 0.2, s) * (1 - smooth(S1 - 0.2, S1, s)) * (1 - smooth(deg(84), deg(96), thOf(j))) * smooth(-deg(64), -deg(48), thOf(j)) * smooth(0.3, 1, there[i][j]);
  };
  for (let i = 0; i <= NU; i++) for (let j = 0; j < NR; j++) if (own(i, j)) {
    // (beside the neighbours it is exactly the model's gum, where triangles of it are left out: no step, no gap)
    const beside = Math.min(smooth(sD - 0.12, sD + 0.04, colS(i)), 1 - smooth(sM - 0.04, sM + 0.12, colS(i)));
    outR[i][j] = mix(gumR[i][j] + 0.006, outR[i][j], Math.min(beside, smooth(0.1, 0.95, fade(i, j))));
  }

  for (let i = 0; i <= NU; i++) for (let j = 0; j < NR; j++) {
    // beside the neighbours (and down the jaw's sides) the jaw's own bone and gum may stand higher than the healed ridge
    if (Math.abs(thOf(j)) <= deg(45) && inner(i) > 0.75) continue;
    // (looking one step around: between two points of the grid the bone may stand a little higher still)
    for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = boneRaw[i + a]?.[j + b];
      if (Number.isFinite(x) && x - boneR[i][j] < 1) outR[i][j] = Math.max(outR[i][j], x + (Math.abs(thOf(j)) > deg(48) ? 0.055 : 0.04));
    }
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
  const jB = NB + 1 + Math.round((NHALF * HINGE.b) / TC);
  // the cut keeps ≥ 0.8 mm from the neighbours (their crowns bulge over the gum)
  const freeOf = (i: number) => Array.from({ length: jB - NB }, (_, k) => at(sOf(i, NB + 1 + k), thOf(NB + 1 + k), outR[i][NB + 1 + k])).every((p) => dist(mesB, p) >= 0.06 && dist(disB, p) >= 0.06);
  const ok = cols.filter((i) => colS(i) >= sD + 0.08 && colS(i) <= sM - 0.08 && freeOf(i));
  const i0 = ok[0], i1 = ok[ok.length - 1];
  const jL = NB - Math.round((NB * HINGE.l) / TP);
  const inCut = (i: number) => i >= i0 && i <= i1;
  const isFlap = (i: number, j: number) => inCut(i) && j >= jL && j <= jB;
  const O: number[][] = [], I: number[][] = [];
  const pO = (i: number, j: number) => at(sOf(i, j), thOf(j), outR[i][j]), pI = (i: number, j: number) => at(sOf(i, j), thOf(j), boneR[i][j] + 0.014);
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
    for (let i = 0; i <= NU; i++) for (const j of rows) ridgePos.push(...at(sOf(i, j), thOf(j), patchR[i][j]).toArray());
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
    const { s, th, r } = polar(p), g = gridOf(s, th);
    if (g.x < NU * 0.14 || g.x > NU * 0.86 || th < -deg(50) || th > deg(86)) return false;
    const i = Math.min(NU - 1, Math.floor(g.x)), f = g.x - i, j = Math.min(th <= 0 ? NB - 1 : NR - 2, Math.floor(g.y)), k = g.y - j;
    return r < mix(mix(boneR[i][j], boneR[i + 1][j], f), mix(boneR[i][j + 1], boneR[i + 1][j + 1], f), k) - PRESS;
  };
  const inZyg = insideOf(zyg);
  const blocked = (p: THREE.Vector3) => inRidge(p) || (inZyg(p) && dist(zyg, p) > PRESS) || inTeeth.some((f, k) => f(p) && dist(solids[k + 1], p) > PRESS);
  const restBlocked = new Set<number>();
  for (let k = 0; k < pos.length / 3; k++) if (flapA[k] && blocked(V(pos, 3 * k))) restBlocked.add(k);
  const AMAX = [deg(30), deg(125)];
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
  checks.push({ layer: 'mechanics', what: `flaps peeled off the ridge: cheek side turned out ${midTurn(1).toFixed(0)}°, palatal edge only lifted (${midTurn(0).toFixed(0)}°), without entering bone or a tooth`, ok: enter === 0 && midTurn(1) >= 70 && midTurn(0) >= 15 && midTurn(0) <= 60, value: enter, unit: 'points inside bone' });

  // ---- the implant's place: under the crown, clear of the neighbours' roots, with bone on both sides in the ridge
  const ridgeTop = (p: THREE.Vector3, dir: THREE.Vector3) => {
    const h = ridgeB.raycastFirst(new THREE.Ray(p.clone().addScaledVector(dir, 1.4), dir.clone().negate()), THREE.DoubleSide);
    return h ? h.point : null;
  };
  type Place = { top: THREE.Vector3; dir: THREE.Vector3; tooth: [number, number]; plate: number; score: number };
  let best: Place | null = null;
  for (let ds = -0.1; ds <= 0.1001; ds += 0.05)
    for (let db = -0.2; db <= 0.2001; db += 0.05)
      for (let tb = -12; tb <= 12; tb += 4)
        for (let tt = -8; tt <= 8; tt += 4) {
          const dir = DOWN.clone().applyAxisAngle(T, deg(tb)).applyAxisAngle(B, deg(tt)).normalize();
          const top = ridgeTop(c26.clone().addScaledVector(T, sMid + ds).addScaledVector(B, db).setY(0.4), dir);
          if (!top) continue;
          let mes = Infinity, dis = Infinity, plate = Infinity;
          for (let y = 0; y <= LENGTH; y += 0.1) {
            const c = top.clone().addScaledVector(dir, -y);
            mes = Math.min(mes, dist(mesB, c) - RADIUS);
            dis = Math.min(dis, dist(disB, c) - RADIUS);
            if (y >= 0.1 && y <= BONE_LEFT)
              for (const sg of [1, -1]) {
                const h = ridgeB.raycastFirst(new THREE.Ray(c, B.clone().multiplyScalar(sg)), THREE.DoubleSide);
                plate = Math.min(plate, (h ? h.distance : 0) - RADIUS);
              }
          }
          const off = top.clone().sub(c26).setY(0).length();
          const score = Math.min((Math.min(mes, dis) - TOOTH) / 0.08, 1) * 1.5 + 2.5 * Math.min((plate - 0.15) / 0.06, 1) - 0.9 * off - Math.abs(tb) / 40 - Math.abs(tt) / 40;
          if (!best || score > best.score) best = { top, dir, tooth: [mes, dis], plate, score };
        }
  const im = best!;
  const mm = (x: number) => (x * 10).toFixed(1);
  checks.push({ layer: 'anatomy', what: `implant ↔ ${mesN} ≥ ${TOOTH * 10} mm`, ok: im.tooth[0] >= TOOTH, value: im.tooth[0] * 10, unit: 'mm' });
  checks.push({ layer: 'anatomy', what: `implant ↔ ${disN} ≥ ${TOOTH * 10} mm`, ok: im.tooth[1] >= TOOTH, value: im.tooth[1] * 10, unit: 'mm' });

  // ---- frame of the bed; the ridge smoothed flat round the shoulder
  const U = T.clone().addScaledVector(im.dir, -T.dot(im.dir)).normalize(), W = new THREE.Vector3().crossVectors(im.dir, U).normalize();
  const K = 48;
  const rimOf = (r: number) =>
    Array.from({ length: K }, (_, k) => {
      const a = (k / K) * 2 * Math.PI;
      const p = im.top.clone().addScaledVector(U, r * Math.cos(a)).addScaledVector(W, r * Math.sin(a));
      const h = ridgeTop(p, im.dir);
      return h ? +h.sub(p).dot(im.dir).toFixed(4) : 0;
    });
  im.top.addScaledVector(im.dir, Math.max(-0.16, Math.min(...rimOf(RADIUS + 0.13))));
  for (let k = 0; k < ridgePos.length; k += 3) {
    const p = V(ridgePos, k).sub(im.top), y = p.dot(im.dir), r = p.addScaledVector(im.dir, -y).length();
    if (r > 0.58 || y <= 0 || y > 0.4) continue;
    V(ridgePos, k).addScaledVector(im.dir, -y * (1 - smooth(0.4, 0.58, r))).toArray(ridgePos, k);
  }
  ridgeB = new MeshBVH(geometryOf(ridgePos, ridgeTris));
  {
    const g = geometryOf(ridgePos, ridgeTris);
    g.computeVertexNormals();
    ridgeN.splice(0, ridgeN.length, ...(g.getAttribute('normal').array as Float32Array));
  }
  // the bone beside the implant, measured on the finished ridge
  im.plate = Infinity;
  const sides: string[] = [];
  for (let y = 0.05; y <= BONE_LEFT; y += 0.05)
    for (const sg of [1, -1]) {
      const h = ridgeB.raycastFirst(new THREE.Ray(im.top.clone().addScaledVector(im.dir, -y), B.clone().multiplyScalar(sg)), THREE.DoubleSide);
      const x = (h ? h.distance : 0) - RADIUS;
      sides.push(`${y.toFixed(2)}${sg > 0 ? 'c' : 'p'} ${x.toFixed(2)}`);
      im.plate = Math.min(im.plate, x);
    }
  if (DEBUG) console.log('beside', sides.join(' '));
  checks.push({ layer: 'anatomy', what: 'bone beside the implant in the ridge ≥ 1.5 mm on the cheek and the palatal side', ok: im.plate >= 0.15, value: im.plate * 10, unit: 'mm' });
  const rims = DRILLS.map(rimOf);
  const TIP = im.top.clone().addScaledVector(im.dir, -LENGTH);

  // ---- what the bone loses: the old socket, what stood above the healed ridge, and what the patch replaces
  const mg = m.geometries.get(maxId)!, mp = mg.getAttribute('position'), mi = mg.getIndex()!;
  const drop: number[] = [], keep: number[] = [];
  const solidPatch = (i: number, j: number) => colS(i) > sD - 0.13 && colS(i) < sM + 0.13 && thOf(j) < deg(83) && thOf(j) > -deg(49);
  for (let t = 0; t < mi.count / 3; t++) {
    const ids = [0, 1, 2].map((k) => mi.getX(3 * t + k));
    const cn = ids.map((i) => new THREE.Vector3().fromBufferAttribute(mp, i));
    const c = cn[0].clone().add(cn[1]).add(cn[2]).divideScalar(3);
    let gone = false;
    if (c.distanceTo(O0) < 2.4) {
      const { s, th, r } = polar(c), g = near(s, th);
      if (g.in && th > -deg(58) && th < deg(88)) {
        const R = patchR[g.i][g.j];
        gone = r < R - 0.012 && (inOld(c) || dist(oldTooth, c) < 0.09);
        if (!gone && s > sD - 0.05 && s < sM + 0.05 && Math.abs(th) < deg(62)) gone = r > R + (Math.abs(th) < deg(46) ? 0 : 0.008);
        // no corner of a triangle beside the gap stands out of the healed ridge into the opened field
        if (!gone) gone = cn.some((p) => { const v = polar(p), x = near(v.s, v.th); return x.in && inCut(x.i) && Math.abs(v.th) < deg(66) && v.r > patchR[x.i][x.j] + 0.01 && v.r < patchR[x.i][x.j] + 0.5; });
        // the jaw's own surface under the patch (the window is cut in the patch)
        if (!gone && Math.abs(r - R) < 0.06)
          gone = [...cn, cn[0].clone().lerp(cn[1], 0.5), cn[1].clone().lerp(cn[2], 0.5), cn[2].clone().lerp(cn[0], 0.5)].every((p) => { const v = polar(p), h = near(v.s, v.th); return h.in && solidPatch(h.i, h.j); });
      } else gone = inOld(c) || dist(oldTooth, c) < 0.05;
    }
    if (gone) drop.push(t);
    else keep.push(...ids);
  }
  const mArr: { pos: ArrayLike<number>; tris: number[] } = { pos: mp.array as ArrayLike<number>, tris: keep };
  const surface = new MeshBVH(geometryOf([...Array.from(mArr.pos), ...ridgePos], [...keep, ...ridgeTris.map((x) => x + mArr.pos.length / 3)]));

  // ---- the sinus, its floor 4 mm above the ridge at the implant
  const f24 = toothFrame(q * 10 + 4, centres)!;
  const grow = (floor: number) => {
    const x = deriveSinus(m, { side, wall: 0.1, front: { point: V(centres[q * 10 + 3]).lerp(V(centres[q * 10 + 4]), 0.5), normal: V(f24.mesial).setY(0).normalize() }, lost: { id: toothId, floor, surface } });
    const left = x.bvh.raycastFirst(new THREE.Ray(im.top.clone().addScaledVector(im.dir, -0.05), im.dir.clone().negate()), THREE.DoubleSide);
    return { x, left, bone: left ? left.distance + 0.05 : NaN };
  };
  const floorY = im.top.y + BONE_LEFT;
  const grown = grow(floorY), sinus = grown.x;
  // (the axis is tilted and the derived floor follows a grid: the floor is set by a fraction of a millimetre so that 4 mm
  // are left along the axis)
  const nudge = BONE_LEFT - grown.bone;
  if (Math.abs(nudge) > 0.06) throw new Error(`sinus floor ${nudge} cm off`);
  for (let k = 1; k < sinus.pos.length; k += 3) sinus.pos[k] += nudge * (1 - smooth(floorY + 0.1, floorY + 0.7, sinus.pos[k]));
  sinus.bvh = new MeshBVH(geometryOf(sinus.pos, sinus.tris));
  const left = sinus.bvh.raycastFirst(new THREE.Ray(im.top.clone().addScaledVector(im.dir, -0.05), im.dir.clone().negate()), THREE.DoubleSide);
  const boneLeft = left ? left.distance + 0.05 : NaN;
  checks.push({ layer: 'anatomy', what: 'sinus (schematic, derived): volume in the adult range (10–20 ml, ±5)', ok: sinus.volume > 7 && sinus.volume < 25, value: sinus.volume, unit: 'ml' });
  checks.push({ layer: 'anatomy', what: 'bone left under the sinus at the implant: about 4 mm (3.5–4.8)', ok: boneLeft >= 0.35 && boneLeft <= 0.48, value: boneLeft * 10, unit: 'mm' });

  // ---- the window in the cheek wall: an oval, clear of the roots, its lower edge above the floor, under the raised flap
  const raised = new MeshBVH(geometryOf(flapAt(1), tris)), resting = new MeshBVH(geometryOf(pos, tris));
  type Win = { c: THREE.Vector3; n: THREE.Vector3; u: THREE.Vector3; v: THREE.Vector3; rim: THREE.Vector3[]; deep: THREE.Vector3[]; clear: number; bone: number; floor: number; y1: number; score: number };
  let win: Win | null = null;
  const why: Record<string, number> = {};
  const no = (k: string) => void (why[k] = (why[k] ?? 0) + 1);
  for (let s = -0.2; s <= 0.6; s += 0.05)
    for (let th = 44; th <= 76; th += 2) {
      const g = near(s, deg(th));
      if (!g.in || !inCut(g.i)) { no('column'); continue; }
      const p0 = (i: number, j: number) => at(sOf(i, j), thOf(j), patchR[i][j]);
      const c = p0(g.i, g.j);
      const e1 = p0(Math.min(NU, g.i + 6), g.j).sub(p0(Math.max(0, g.i - 6), g.j)), e2 = p0(g.i, Math.min(NR - 1, g.j + 4)).sub(p0(g.i, g.j - 4));
      const n = new THREE.Vector3().crossVectors(e1, e2).normalize();
      if (n.dot(B) < 0) n.negate();
      const u = T.clone().addScaledVector(n, -T.dot(n)).normalize(), v = new THREE.Vector3().crossVectors(n, u).normalize();
      if (v.y < 0) v.negate();
      const rim: THREE.Vector3[] = [], deep: THREE.Vector3[] = [];
      let clear = Infinity, bone = 0, bad = '';
      for (let k = 0; k < K && !bad; k++) {
        const a = (k / K) * 2 * Math.PI;
        const x = c.clone().addScaledVector(u, WINDOW.a * Math.cos(a)).addScaledVector(v, WINDOW.b * Math.sin(a));
        const h = ridgeB.raycastFirst(new THREE.Ray(x.clone().addScaledVector(n, 0.5), n.clone().negate()), THREE.DoubleSide);
        if (!h) { bad = 'off'; break; }
        const hs = sinus.bvh.raycastFirst(new THREE.Ray(h.point, n.clone().negate()), THREE.DoubleSide);
        if (!hs || hs.distance > 0.32) { bad = 'thick'; break; }
        if (raised.raycastFirst(new THREE.Ray(h.point.clone().addScaledVector(n, 0.02), n), THREE.DoubleSide)) { bad = 'flap'; break; }
        if (!resting.raycastFirst(new THREE.Ray(h.point.clone().addScaledVector(n, 0.002), n), THREE.DoubleSide)) { bad = 'uncovered'; break; }
        for (const t of [0, 0.5, 1]) for (const b of [mesB, disB]) clear = Math.min(clear, dist(b, h.point.clone().lerp(hs.point, t)));
        bone = Math.max(bone, hs.distance);
        rim.push(h.point);
        deep.push(hs.point.clone());
      }
      if (bad) { no(bad); continue; }
      const fl = Math.min(...deep.map((p) => p.y)) - floorY;
      if (clear < WINDOW.rootClear) { no('roots'); continue; }
      if (fl < WINDOW.aboveFloor) { no('floor'); continue; }
      // low and near the implant is easiest to work through
      const score = -Math.abs(fl - 0.23) * 4 - 0.5 * Math.abs(s - sMid) - bone + 0.5 * Math.min(clear, 0.3);
      if (!win || score > win.score) win = { c, n, u, v, rim, deep, clear, bone, floor: fl, y1: Math.max(...deep.map((p) => p.y)), score };
    }
  if (DEBUG) console.log('window', why, win && { s: polar(win.c).s, y: win.c.y, clear: win.clear, bone: win.bone, floor: win.floor }, 'floorY', floorY, 'top', r3(im.top), 'boneLeft', boneLeft, 'ml', sinus.volume, 'turn', midTurn(1), midTurn(0), 'cut s', colS(i0), colS(i1));
  if (!win) throw new Error(`no window fits: ${JSON.stringify(why)}`);
  const w = win;
  checks.push({ layer: 'anatomy', what: `window ${WINDOW.a * 20} × ${WINDOW.b * 20} mm: ≥ ${WINDOW.rootClear * 10} mm from the roots of ${mesN} and ${disN}`, ok: w.clear >= WINDOW.rootClear, value: w.clear * 10, unit: 'mm' });
  checks.push({ layer: 'anatomy', what: 'the window\'s lower edge 2–4 mm above the sinus floor', ok: w.floor >= 0.2 && w.floor <= 0.4, value: w.floor * 10, unit: 'mm' });
  checks.push({ layer: 'mechanics', what: 'the raised flap uncovers the whole window; closed, it covers it', ok: true, value: w.bone * 10, unit: 'mm of bone to drill through at most' });
  const rho = (p: THREE.Vector3) => { const x = p.clone().sub(w.c); return Math.abs(x.dot(w.n)) > 0.4 ? 9 : Math.hypot(x.dot(w.u) / WINDOW.a, x.dot(w.v) / WINDOW.b); };
  // jaw triangles that would hang in the opening (the jaw's inner surface comes close to the outer one here)
  {
    const gone = new Set(drop), left2: number[] = [];
    let n = 0;
    for (let t = 0; t < mi.count / 3; t++) {
      if (gone.has(t)) continue;
      const ids = [0, 1, 2].map((k) => mi.getX(3 * t + k)), cn = ids.map((i) => new THREE.Vector3().fromBufferAttribute(mp, i));
      let hangs = false;
      if (cn.some((p) => p.distanceTo(w.c) < 1.5)) for (let a = 0; a <= 12 && !hangs; a++) for (let b = 0; a + b <= 12 && !hangs; b++) {
        const p = cn[0].clone().multiplyScalar(a / 12).addScaledVector(cn[1], b / 12).addScaledVector(cn[2], (12 - a - b) / 12), h = p.clone().sub(w.c).dot(w.n);
        hangs = h > -w.bone - 0.12 && h < 0.15 && rho(p) < 1.02;
      }
      if (hangs) drop.push(t), n++;
      else left2.push(...ids);
    }
    drop.sort((a, b) => a - b);
    mArr.tris = left2;
    if (DEBUG) console.log('hanging in the window:', n);
  }
  const removeAt = Array.from({ length: ridgePos.length / 3 }, (_, k) => rho(V(ridgePos, 3 * k)));
  const wallPos: number[] = [], wallTris: number[] = [];
  for (let k = 0; k < K; k++) {
    wallPos.push(...w.rim[k].toArray(), ...w.deep[k].toArray());
    const a = 2 * k, b = 2 * ((k + 1) % K);
    wallTris.push(a, a + 1, b, b, a + 1, b + 1);
  }

  // ---- the lining raised off the floor: a roof over the place of the graft, highest over implant and window
  const sW = polar(w.c).s, sI = polar(TIP).s;
  const roofTop = Math.max(TIP.y + 0.16, w.y1 + 0.08);
  const sA = Math.min(sI - 0.36, sW - 0.33), sB = Math.max(sI + 0.36, sW + 0.33);
  const bI = TIP.clone().sub(O0).dot(B);
  const roofAt = (p: THREE.Vector3) => {
    const { s } = polar(p), b = p.clone().sub(O0).dot(B);
    const f = smooth(sA - 0.34, sA, s) * (1 - smooth(sB, sB + 0.34, s));
    return mix(floorY - 0.1, roofTop + 0.06 * Math.cos(Math.min(1.5, Math.abs(b - bI) * 1.6)), f);
  };
  const nS = sinus.pos.length / 3;
  const rise = new Float32Array(nS), delay = new Float32Array(nS);
  const low = w.c.clone().addScaledVector(w.v, -WINDOW.b).addScaledVector(w.n, -w.bone);
  let farthest = 0;
  for (let k = 0; k < nS; k++) {
    const p = V(sinus.pos, 3 * k);
    rise[k] = Math.max(0, roofAt(p) - p.y);
    if (rise[k] > 0) farthest = Math.max(farthest, (delay[k] = p.distanceTo(low)));
  }
  {
    // the raised surface without creases: heights evened out over the mesh (only upwards from where the lining lay)
    const next: Set<number>[] = Array.from({ length: nS }, () => new Set());
    for (let t = 0; t < sinus.tris.length; t += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) next[sinus.tris[t + a]].add(sinus.tris[t + b]), next[sinus.tris[t + b]].add(sinus.tris[t + a]);
    let y = Array.from({ length: nS }, (_, k) => sinus.pos[3 * k + 1] + rise[k]);
    for (let it = 0; it < 14; it++) y = y.map((v, k) => (rise[k] > 0 ? Math.max(sinus.pos[3 * k + 1], 0.4 * v + (0.6 * [...next[k]].reduce((s2, n) => s2 + y[n], 0)) / next[k].size) : v));
    for (let k = 0; k < nS; k++) if (rise[k] > 0) rise[k] = Math.max(1e-4, y[k] - sinus.pos[3 * k + 1]);
  }
  for (let k = 0; k < nS; k++) delay[k] = Math.min(1, delay[k] / farthest);
  const liningAt = (t: number) => {
    const a = new Float32Array(sinus.pos);
    for (let k = 0; k < nS; k++) a[3 * k + 1] += rise[k] * liftAt(delay[k], t);
    return a;
  };
  const roofB = new MeshBVH(geometryOf(liningAt(1), sinus.tris));
  const over = roofB.raycastFirst(new THREE.Ray(TIP.clone().addScaledVector(im.dir, 0.02), im.dir.clone().negate()), THREE.DoubleSide);
  checks.push({ layer: 'mechanics', what: 'the raised lining stays ≥ 1 mm above the implant\'s tip', ok: !!over && over.distance >= 0.1, value: (over?.distance ?? 0) * 10, unit: 'mm' });

  // ---- the graft: grains in the space between the bare floor and the raised lining, inner (palatal) side first
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  /** stands between the implant and the camera of "See inside" (straight from the cheek) */
  const eye = B.clone().addScaledVector(T, 0.22).setY(0.03).normalize(), across = new THREE.Vector3().crossVectors(eye, im.dir).normalize();
  const before = (p: THREE.Vector3, r: number) => {
    const x = p.clone().sub(im.top), h = x.dot(im.dir);
    x.addScaledVector(im.dir, -h);
    return x.dot(eye) > 0 && Math.abs(x.dot(across)) < RADIUS + r + 0.03 && Math.abs(h) < LENGTH + 0.1;
  };
  type Grain = { p: THREE.Vector3; r: number; o: number; front: number };
  const grains: Grain[] = [];
  let ml = 0;
  const CELL = 0.092;
  for (let s = sA - 0.42; s <= sB + 0.42; s += CELL)
    for (let b = -1.6; b <= 1.6; b += CELL)
      for (let y = floorY; y <= roofTop + 0.1; y += CELL) {
        const p0 = axisAt(s).addScaledVector(B, b).setY(y);
        if (!sinus.inside(p0) || y > roofAt(p0) - 0.02) continue;
        ml += CELL ** 3;
        const p = p0.add(new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(CELL * 0.7)), r = mix(0.036, 0.056, rnd());
        if (p.y > roofAt(p) - r - 0.015 || !sinus.inside(p) || dist(sinus.bvh, p) < r * 0.8) continue;
        const lid = roofB.raycastFirst(new THREE.Ray(p, new THREE.Vector3(0, 1, 0)), THREE.DoubleSide);
        if (!lid || lid.distance < r) continue;
        const x = p.clone().sub(im.top), h = x.dot(im.dir);
        if (h > -LENGTH - r - 0.02 && x.addScaledVector(im.dir, -h).length() < RADIUS + r + 0.01) continue;
        grains.push({ p, r, o: -b + 0.12 * rnd(), front: before(p, r) ? 1 : 0 });
      }
  grains.sort((a, b) => b.o - a.o);
  checks.push({ layer: 'region', what: `room for the graft under the raised lining (literature: about 1 ml or less for one missing tooth)`, ok: ml > 0.4 && ml < 2.2, value: ml, unit: 'ml' });

  // ---- the collagen membrane over the window: follows the bone, 1.5 mm wider all round
  const coverPos: number[] = [], coverTris: number[] = [];
  const CR = 10;
  for (let r = 0; r <= CR; r++)
    for (let k = 0; k < K; k++) {
      const a = (k / K) * 2 * Math.PI, f = r / CR;
      const x = w.c.clone().addScaledVector(w.u, (WINDOW.a + 0.16) * f * Math.cos(a)).addScaledVector(w.v, (WINDOW.b + 0.14) * f * Math.sin(a));
      const h = ridgeB.raycastFirst(new THREE.Ray(x.clone().addScaledVector(w.n, 0.5), w.n.clone().negate()), THREE.DoubleSide);
      coverPos.push(...(h ? h.point : x).clone().addScaledVector(w.n, 0.02).toArray());
      if (r < CR) {
        const i = r * K + k, n = r * K + ((k + 1) % K);
        coverTris.push(i, i + K, n, n, i + K, n + K);
      }
    }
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

  // ---- sutures: three on the crest, one on each release
  const sutures: { p: Vec3; n: Vec3; t: Vec3 }[] = [];
  const stitch = (k: number) => {
    const a = incisionPts[Math.max(0, k - 1)], b = incisionPts[Math.min(incisionPts.length - 1, k + 1)];
    sutures.push({ p: r3(incisionPts[k]), n: r3(incN[k]), t: r3(b.clone().sub(a).normalize()) });
  };
  for (const f of [0.25, 0.62]) stitch(Math.round(n0 * f));
  for (const f of [0.14, 0.5, 0.86]) stitch(Math.round(mix(n0, n1 - 1, f)));
  for (const f of [0.38, 0.75]) stitch(Math.round(mix(n1, incisionPts.length - 1, f)));

  // ---- the gum the shell replaces
  const gg = m.geometries.get('gingiva')!, gp = gg.getAttribute('position'), gi = gg.getIndex()!;
  const gumDrop = new Set<number>();
  for (let t = 0; t < gi.count / 3; t++) {
    const c = [0, 1, 2].reduce((a, k) => a.add(new THREE.Vector3().fromBufferAttribute(gp, gi.getX(3 * t + k))), new THREE.Vector3()).divideScalar(3);
    if (c.distanceTo(O0) > 2.6) continue;
    const { s, th, r } = polar(c), h = near(s, th);
    if (!h.in) continue;
    const cn = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(gp, gi.getX(3 * t + k)));
    const under = [...cn, c, cn[0].clone().lerp(cn[1], 0.5), cn[1].clone().lerp(cn[2], 0.5), cn[2].clone().lerp(cn[0], 0.5)].every((p) => {
      const v = polar(p), x = near(v.s, v.th);
      return x.in && fade(x.i, x.j) > 0.96;
    });
    const spike = cn.every((p) => polar(p).s > sD - 0.08 && polar(p).s < sM + 0.08) && Math.abs(th) < deg(50) && r > outR[h.i][h.j] + 0.03;
    // (and nothing of the old gum reaches over the edge of the cut into the opened field)
    const hangs = cn.every((p) => { const v = polar(p), x = near(v.s, v.th); return x.in && fade(x.i, x.j) > 0.85; }) && cn.some((p) => { const v = polar(p), x = near(v.s, v.th); return x.in && x.i > i0 && x.i < i1 && v.th > -deg(22) && v.th < deg(77); });
    if (r > 0.7 && (under || spike || hangs)) gumDrop.add(t);
  }
  const gumCut = jawGum(m, 'upper', gumDrop);
  checks.push({ layer: 'region', what: `healed ridge between ${mesN} and ${disN} (schematic): the old socket (${drop.length} triangles) closed over, the gum over it ${(GUM * 10).toFixed(1)} mm thick`, ok: drop.length > 50 && gumDrop.size > 20, value: gumDrop.size, unit: 'gum triangles replaced' });

  // ---- the injections: high behind the buttress (posterior superior alveolar nerve), cheek side at the front, palate
  const blockers = [surface, zyg, ...upperTeeth.filter((id) => m.byId.get(id)!.side === side).map((id) => m.bvh(id))];
  const inject = (label: string, tip: THREE.Vector3, liked: THREE.Vector3) => {
    let b: { dir: THREE.Vector3; gap: number; cost: number } | null = null;
    for (let el = -80; el <= 10; el += 6)
      for (let az = 0; az < 360; az += 8) {
        const dir = new THREE.Vector3(Math.cos(deg(el)) * Math.cos(deg(az)), Math.sin(deg(el)), Math.cos(deg(el)) * Math.sin(deg(az)));
        const ray = new THREE.Ray(tip.clone().addScaledVector(dir, 0.02), dir);
        if (blockers.some((x) => x.raycastFirst(ray, THREE.DoubleSide))) continue;
        let gap = Infinity;
        for (const [x, rad] of [[1.0, 0.05], [1.5, 0.35], [2.2, 0.45], [3, 0.45]] as const) for (const k of blockers) gap = Math.min(gap, dist(k, tip.clone().addScaledVector(dir, x)) - rad);
        const cost = dir.angleTo(liked) + (gap < 0.05 ? 20 * (0.05 - gap) : 0);
        if (!b || cost < b.cost) b = { dir, gap, cost };
      }
    if (!b) throw new Error(`no way in for the injection: ${label}`);
    checks.push({ layer: 'mechanics', what: `injection "${label}": needle and syringe clear of bone and teeth`, ok: b.gap > 0, value: b.gap * 10, unit: 'mm' });
    return { label, tip, entry: tip.clone().addScaledVector(b.dir, 0.4), barrel: tip.clone().addScaledVector(b.dir, 2.1) };
  };
  const onCheek = (s: number, y: number, out = 0.08) => {
    const h = surface.raycastFirst(new THREE.Ray(axisAt(s).setY(y).addScaledVector(B, 3), B.clone().negate()), THREE.DoubleSide)!;
    return h.point.addScaledVector(B, out);
  };
  const palate = (() => { const g = near(sMid, -deg(44)); return pO(g.i, g.j).addScaledVector(dirAt(-deg(44)), -0.08); })();
  const shots = [
    inject('Behind the molars', onCheek(sD - 0.8, 1.6), B.clone().multiplyScalar(0.5).addScaledVector(T, 0.65).addScaledVector(DOWN, 0.65).normalize()),
    inject('Cheek side', onCheek(sM + 0.3, 1.35), B.clone().multiplyScalar(0.5).addScaledVector(T, 0.3).addScaledVector(DOWN, 0.85).normalize()),
    inject('Palate', palate, B.clone().multiplyScalar(-0.2).addScaledVector(T, 0.4).addScaledVector(DOWN, 0.85).normalize()),
  ];

  // ---- instruments for the flap (cheek side, middle column)
  const iMid = (i0 + i1) >> 1, fB = frames[1][iMid];
  const elevator = Array.from({ length: 11 }, (_, k) => {
    const sf = peelFront(k / 10, fB.S), j = Math.round(mix(jB, NB + 1, Math.min(1, sf / fB.S))), n = dirAt(thOf(j));
    return { p: r3(pI(iMid, j).addScaledVector(n, 0.012).addScaledVector(fB.d, 0.1)), n: r3(n), d: r3(fB.d) };
  });
  // the retractor (its shape: pipeline/build_instruments.py): the blade under the raised flap near its fold, the handle out
  // of the mouth. Searched so that it leaves free: the window from every side the operator may look from, the drill's way
  // down, and the teeth
  const LINE = [[-0.62, 0, 0.02, 0.2], [0, 0, 0, 0.32], [0.62, -0.01, 0.06, 0.29], [0.85, -0.04, 0.3, 0.26], [1.35, -0.14, 0.92, 0.25], [2.34, -0.33, 2.17, 0.28], [3.76, -0.6, 3.9, 0.32]];
  const retractorArr = (r: { p: THREE.Vector3; n: THREE.Vector3; h: THREE.Vector3 }) => {
    const y = new THREE.Vector3().crossVectors(r.n, r.h), q: number[] = [], t: number[] = [];
    for (const [x, b, c, e] of LINE) for (const g of [-e, e]) q.push(...r.p.clone().addScaledVector(r.h, x).addScaledVector(y, b + g).addScaledVector(r.n, c).toArray());
    for (let k = 0; k + 1 < LINE.length; k++) t.push(2 * k, 2 * k + 1, 2 * k + 2, 2 * k + 1, 2 * k + 3, 2 * k + 2);
    return { pos: q, tris: t };
  };
  const held = (() => {
    const looks: THREE.Vector3[] = [];
    for (const x of [-0.55, 0, 0.55]) for (const y of [-0.55, -0.2, 0.15]) looks.push(w.n.clone().addScaledVector(w.u, x).addScaledVector(w.v, y).normalize());
    const pts = [w.c, ...w.rim.filter((_, k) => k % 8 === 0)];
    const solids = [surface, zyg, ...upperTeeth.map((id) => m.bvh(id))];
    let b: { p: THREE.Vector3; n: THREE.Vector3; h: THREE.Vector3; hides: number; gap: number; drill: number; cost: number } | null = null;
    for (const fi of [0.2, 0.35, 0.5, 0.65, 0.8]) for (const fj of [0.25, 0.4, 0.55, 0.7, 0.85]) {
      const i = Math.round(mix(i0, i1, fi)), j = Math.round(mix(NB + 1, jB, fj));
      const q0 = flapPoint(I[i][j], 1), n0 = q0.clone().sub(flapPoint(O[i][j], 1)).normalize();
      for (let az = -180; az < 180; az += 15) for (const lean of [-0.25, 0, 0.25]) {
        const e = T.clone().addScaledVector(n0, -T.dot(n0)).normalize();
        const n = n0.clone().addScaledVector(T, lean).normalize();
        const h = e.applyAxisAngle(n0, deg(az)); h.addScaledVector(n, -h.dot(n)).normalize();
        const p = q0.clone().addScaledVector(n0, 0.06), r = { p, n, h };
        const arr = retractorArr(r), bv = new MeshBVH(geometryOf(arr.pos, arr.tris));
        let hides = 0;
        for (const l of looks) for (const x of pts) if (bv.raycastFirst(new THREE.Ray(x.clone().addScaledVector(l, 0.01), l), THREE.DoubleSide)) hides++;
        let gap = Infinity;
        for (let k = 1; k < LINE.length; k++) for (const g of [-1, 1]) {
          const c = V(arr.pos, 3 * (2 * k + (g > 0 ? 1 : 0)));
          for (const bb of solids) gap = Math.min(gap, dist(bb, c));
        }
        let drill = Infinity;
        for (let y = 0; y < 3; y += 0.3) drill = Math.min(drill, dist(bv, im.top.clone().addScaledVector(im.dir, y)));
        // the handle leaves the mouth to the front or outwards, never backwards or upwards into the cheek
        const out = h.clone().multiplyScalar(0.62).addScaledVector(n, 0.78).normalize();
        const cost = hides / (looks.length * pts.length) * 6 + Math.max(0, 0.08 - gap) * 60 + Math.max(0, 0.45 - drill) * 8 + Math.max(0, -out.z) * 4 + Math.max(0, out.y - 0.15) * 3 + 0.3 * Math.abs(lean);
        if (!b || cost < b.cost) b = { ...r, hides, gap, drill, cost };
      }
    }
    checks.push({ layer: 'mechanics', what: 'retractor: clear of bone and teeth, and of the drill\'s way', ok: b!.gap > 0.02 && b!.drill > 0.3, value: Math.min(b!.gap, b!.drill) * 10, unit: 'mm' });
    checks.push({ layer: 'mechanics', what: 'retractor: leaves the window free from at least 70 % of the operator\'s lines of sight', ok: b!.hides < 0.3 * looks.length * pts.length, value: 100 * (1 - b!.hides / (looks.length * pts.length)), unit: '%' });
    if (DEBUG) console.log('retractor', b);
    return b!;
  })();
  const retractor = { p: r3(held.p), n: r3(held.n), along: r3(held.h), up: true };
  const retractorPart: Part = { name: 'retractor', ...retractorArr(held) };

  // the elevator under the lining: over the window's lower edge onto the floor, to the front, the back, then the inner wall
  const inner2 = (s: number, b: number) => {
    const h = sinus.bvh.raycastFirst(new THREE.Ray(axisAt(s).addScaledVector(B, b).setY(floorY + 0.45), DOWN), THREE.DoubleSide);
    return h ? h.point.addScaledVector(DOWN, -0.05) : null;
  };
  const way = [w.c.clone().addScaledVector(w.n, 0.1), low.clone().addScaledVector(w.v, 0.07), inner2(sW, 0.35), inner2(sW + 0.38, 0.3), inner2(sW - 0.4, 0.3), inner2(sI, 0), inner2(sI, -0.15)].filter((x): x is THREE.Vector3 => !!x);

  // the old floor along the arch in the implant's section (drawn as a line while looking inside), and a place for the lining's name
  const floorLine: THREE.Vector3[] = [];
  for (let s = -0.75; s <= 0.95; s += 0.05) {
    const p = im.top.clone().addScaledVector(T, s), h = sinus.bvh.raycastFirst(new THREE.Ray(p.setY(floorY + 0.6), DOWN), THREE.DoubleSide);
    if (h && h.point.y < floorY + 0.3) floorLine.push(h.point);
  }
  const roofLabel = roofB.raycastFirst(new THREE.Ray(TIP.clone().addScaledVector(im.dir, 0.02).addScaledVector(T, 0.3), im.dir.clone().negate()), THREE.DoubleSide)!.point;

  // ---- the distances
  const measures: NonNullable<SurgeryKit['measures']> = [
    { a: r3(im.top), b: r3(left!.point), text: `${mm(boneLeft)} mm of bone` },
  ];

  // ---- visibility
  const guide = resolvedGuide(m, d);
  const meshOf = (id: string) => geoArrays(m.geometries.get(id)!);
  const teethParts: Part[] = upperTeeth.map((id) => ({ name: id, ...meshOf(id) }));
  const gArr = meshOf('gingiva'), zArr = meshOf(zygId);
  const cyl = (r: number, y0: number, y1: number, n = 24) => {
    const g = new THREE.CylinderGeometry(r, r, y1 - y0, n, 1).translate(0, (y0 + y1) / 2, 0);
    return geoArrays(g, new THREE.Matrix4().compose(im.top, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), im.dir), new THREE.Vector3(1, 1, 1)));
  };
  let stepNow = 0;
  const handled = new Set([maxId, zygId, 'gingiva', toothId, ...upperTeeth]);
  const highlightParts = (i: number): Part[] => [...new Set(guide.steps[i].groups.flatMap((x) => x.ids).filter((id) => !handled.has(id) && m.geometries.has(id)))].map((id) => ({ name: id, ...meshOf(id) }));
  const fixtureArr = cyl(RADIUS, -LENGTH, 0), coverArr = { pos: coverPos, tris: coverTris };
  const ridgeWith = (hole: boolean, bed: number) => ridgeTris.reduce<number[]>((a, _, k) => {
    if (k % 3) return a;
    const t = [ridgeTris[k], ridgeTris[k + 1], ridgeTris[k + 2]];
    if (hole && t.every((x) => removeAt[x] < 1)) return a;
    if (bed && t.every((x) => { const p = V(ridgePos, 3 * x).sub(im.top), h = p.dot(im.dir); return Math.abs(h) < 0.4 && p.addScaledVector(im.dir, -h).length() < bed; })) return a;
    a.push(...t);
    return a;
  }, []);
  const partsAt = (vs: VisualState): Part[] => {
    const out: Part[] = [...teethParts, ...highlightParts(stepNow)];
    if (vs.solid < 0.5) return out;
    const h = bedAt(DRILLS, vs).holes[0];
    out.push({ name: maxId, ...mArr }, { name: zygId, ...zArr }, { name: 'window', pos: ridgePos, tris: ridgeWith(vs.bone > 0.5, h ? DRILLS[h.k] : 0) });
    out.push({ name: 'gingiva', pos: gArr.pos, tris: gumCut.keep }, { name: 'tissue', pos: flapAt(vs.flap), tris });
    if (vs.bone > 0.5) out.push({ name: 'lining', pos: liningAt(vs.lift ?? 0), tris: sinus.tris });
    if (vs.flap > 0.999) out.push(retractorPart);
    if (vs.fixture) out.push({ name: 'implant', ...fixtureArr });
    if ((vs.cover ?? 0) > 0.5) out.push({ name: 'cover', ...coverArr });
    return out;
  };
  const outerFlap = tris.reduce<number[]>((a, _, k) => {
    if (k % 3 === 0 && [0, 1, 2].every((x) => flapA[tris[k + x]] && !rawA[tris[k + x]] && sideOf[tris[k + x]] === 1)) a.push(tris[k], tris[k + 1], tris[k + 2]);
    return a;
  }, []);
  const bare = ridgeTris.reduce<number[]>((a, _, k) => {
    if (k % 3) return a;
    const { s, th } = polar(V(ridgePos, 3 * ridgeTris[k])), g = near(s, th);
    if (g.i > i0 + 4 && g.i < i1 - 4 && th > deg(8) && th < deg(68)) a.push(ridgeTris[k], ridgeTris[k + 1], ridgeTris[k + 2]);
    return a;
  }, []);
  const crownOf = (id: string) => {
    const g = meshOf(id), ys = Array.from({ length: g.pos.length / 3 }, (_, k) => g.pos[3 * k + 1]), lim = mix(Math.min(...ys), Math.max(...ys), 0.3), t: number[] = [];
    for (let k = 0; k < g.tris.length; k += 3) if ([0, 1, 2].every((x) => ys[g.tris[k + x]] < lim)) t.push(g.tris[k], g.tris[k + 1], g.tris[k + 2]);
    return { pos: g.pos, tris: t };
  };
  const oval = (f: number) => curveTarget(Array.from({ length: K }, (_, k) => w.rim[k].clone().sub(w.c).multiplyScalar(f).add(w.c).addScaledVector(w.n, 0.01)));
  const targetsFor = (prev: VisualState, next: VisualState): Target[] => {
    const out: Target[] = [];
    const add = (key: string, what: string, at3: VisualState, geo: Pick<Target, 'shape' | 'samples' | 'probe'>, ownP: string[], hide: string[]) => out.push({ key, what, kind: 'action', at: at3, own: ownP, hide, ...geo });
    for (const [k] of VISUAL_ORDER) {
      if ((next[k] ?? 0) <= (prev[k] ?? 0) || k === 'solid') continue;
      const mid = midState(prev, next, k);
      if (k === 'xray') {
        add('implant', 'the planned implant between ridge and sinus', next, surfaceTarget(fixtureArr), ['implant', 'lining'], ['implant']);
      }
      if (k === 'needle')
        shots.forEach((n, i) => add(`needle${i || ''}`, `syringe and needle: ${n.label.toLowerCase()}`, { ...mid, needle: (i + 0.5) / shots.length }, curveTarget(Array.from({ length: 12 }, (_, j) => n.entry.clone().lerp(n.barrel, j / 11))), [], ['needle']));
      if (k === 'numb') {
        const f = [4, 5, 7].map((n) => q * 10 + n);
        add('numb', `the teeth going numb (${f.join(', ')})`, mid, surfaceTarget(mergeArrays(f.map((n) => crownOf(byFdi.get(n)!)))), f.map((n) => byFdi.get(n)!), f.map((n) => `tooth:${n}`));
      }
      if (k === 'incision') add('incision', 'the cut along the ridge with its releases', next, curveTarget(incisionPts), ['tissue'], ['incision', 'tissue']);
      if (k === 'flap') add('flap', 'the raised flap and the bare cheek wall', next, surfaceTarget(mergeArrays([{ pos: ridgePos, tris: bare }, { pos: flapAt(1), tris: outerFlap }])), ['window', 'tissue'], ['window', 'tissue']);
      if (k === 'bone') {
        add('window', 'the window in the cheek wall', next, oval(1), ['window'], ['window']);
        add('lining', 'the lining showing in the window', next, oval(0.9), ['lining', 'window'], ['lining']);
      }
      if (k === 'lift') add('lift', 'the space under the raised lining, in the window', next, oval(0.9), ['lining', 'window'], ['lining']);
      if (k === 'graft') add('graft', 'the graft in the window', { ...next, cover: prev.cover ?? 0 }, oval(0.9), ['lining', 'window'], ['graft', 'lining']);
      if (k === 'drill' || k === 'widen') {
        const x = { ...next, [k]: k === 'drill' ? 0.42 : 0.8 }, base = -bedAt(DRILLS, x).tool!.tip * LENGTH;
        add(k, k === 'drill' ? 'the pilot drill going into the ridge' : 'the last drill widening the bed', x, curveTarget(Array.from({ length: 12 }, (_, j) => im.top.clone().addScaledVector(im.dir, mix(Math.max(0.03, base), base + 2.3, j / 11)))), ['window'], ['drill']);
      }
      if (k === 'fixture') add('implant', 'the implant being screwed in (the part still outside the bone)', { ...next, fixture: 0.45 }, surfaceTarget(cyl(RADIUS, 0.05, 0.75)), ['implant'], ['implant']);
      if (k === 'cover') add('cover', 'the membrane over the window', next, surfaceTarget(coverArr), ['cover', 'window'], ['cover']);
      if (k === 'sutures') add('sutures', 'the closed cut', next, curveTarget(incisionPts), ['tissue'], ['sutures', 'incision', 'tissue']);
      if (k === 'healed') add('healed', 'implant and new bone, seen through the healed gum', next, surfaceTarget(fixtureArr), ['implant', 'lining', 'window', 'tissue', maxId, 'gingiva'], ['implant', 'graft']);
    }
    out.push({ key: 'orient', what: `orientation: the crowns of ${mesN} and ${disN}`, kind: 'orientation', at: next, own: [mesId, disId], hide: [`tooth:${mesN}`, `tooth:${disN}`], ...surfaceTarget(mergeArrays([crownOf(mesId), crownOf(disId)])) });
    return out;
  };
  // the operator looks up from below on the cheek side; the injections from in front (the palatal one is on the inner side)
  const vis = planViews(m, d, {
    targetsFor: (i, a, b) => ((stepNow = i), targetsFor(a, b)),
    partsAt: (vs, i) => ((stepNow = i), partsAt(vs)),
    solidIds: [maxId, zygId, ...upperTeeth],
    minRadius: (i) => (i === 0 || i === 10 ? 0.6 : 0),
    fromBelow: 0.8,
    tries: 360,
    dirOk: (v) => (stepNow === 1 ? v.y < 0.1 && v.y > -0.6 && v.z > 0 && v.dot(B) > 0.35 : [3, 4, 6, 8].includes(stepNow) ? v.angleTo(w.n) < deg(42) && v.y < -0.3 && v.dot(T) > -0.12 : v.dot(B) > 0.3 && v.y < 0.3 && v.y > -0.75 && v.dot(T) > -0.35),
    store,
  });

  // cameras set by hand after looking at the pictures (`npm run surgery -- seen` measures them): straight from the cheek for
  // everything seen through the bone; one calm view for all steps at the window; the injections and the closure
  const side2 = (radius: number, up = 0.42): View => ({ centre: r3(im.top.clone().setY(im.top.y + up)), dir: r3(eye), radius });
  const by = (i: number, key: 'phone' | 'desktop', centre: Vec3, dir: Vec3, radius: number) => (vis.views[i - 1][key] = { centre, dir, radius });
  for (const i of [1, 11]) for (const key of ['phone', 'desktop'] as const) vis.views[i - 1][key] = side2(key === 'phone' ? 0.8 : 1, key === 'phone' ? 0.42 : 0.28);
  for (const i of [4, 5, 7, 9]) by(i, 'desktop', [2.98, 0.472, 1.72], [0.62, -0.72, 0.2], 0.694), by(i, 'phone', [2.99, 0.68, 1.72], [0.7, -0.68, 0.14], 0.74);
  by(10, 'desktop', [2.95, 0.72, 1.75], [0.88, -0.38, 0.25], 0.95);
  by(10, 'phone', [2.95, 0.72, 1.75], [0.88, -0.38, 0.25], 1.0);
  by(2, 'desktop', [2.5366, 0.18, 1.7], [0.903, -0.415, 0.11], 1.2);
  by(2, 'phone', [2.5866, 0.16, 1.67], [0.903, -0.415, 0.11], 1.3);
  vis.views[7].desktop.radius = Math.max(0.72, vis.views[7].desktop.radius);
  vis.views[5].desktop.radius = Math.max(0.62, vis.views[5].desktop.radius);

  const nv = pos.length / 3;
  const frameOf = (k: number) => frames[sideOf[k]][Math.max(0, colOf[k])];
  const fill = (n: number, f: (k: number) => number[]) => {
    const a = new Float32Array(nv * n);
    for (let k = 0; k < nv; k++) a.set(f(k), n * k);
    return a;
  };
  const kit: Omit<SurgeryKit, 'version' | 'id' | 'bin' | 'checks' | 'stats'> = {
    replaces: [toothId, maxId, zygId, 'gingiva', ...upperTeeth],
    solid: [maxId, zygId, 'gingiva', ...upperTeeth],
    tooth: { id: toothId },
    bone: { source: maxId, sourceTris: mi.count / 3, drop: store('u32', drop), patchPos: store('f32', ridgePos), patchRemoveAt: store('f32', removeAt), patchIdx: store('u32', ridgeTris), patchNrm: store('f32', ridgeN) },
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
      top: r3(im.top), dir: r3(im.dir), u: r3(U), length: LENGTH, radius: RADIUS, drills: DRILLS, rims,
      out: r3(T.clone().addScaledVector(B, 0.35).normalize()),
      wall: +(boneLeft / LENGTH).toFixed(3),
      elevator, retractor,
    },
    lift: {
      sinus: { pos: store('f32', sinus.pos), tris: store('u32', sinus.tris), rise: store('f32', rise), delay: store('f32', delay) },
      volumeMl: +sinus.volume.toFixed(1),
      window: { centre: r3(w.c), normal: r3(w.n), u: r3(w.u), v: r3(w.v), a: WINDOW.a, b: WINDOW.b },
      wall: { pos: store('f32', wallPos), tris: store('u32', wallTris) },
      grains: store('f32', grains.flatMap((x) => [x.p.x, x.p.y, x.p.z, x.r])),
      cover: { pos: store('f32', coverPos), tris: store('u32', coverTris) },
      way: way.map(r3),
      front: store('u32', grains.map((x) => x.front)),
      floorLine: floorLine.map(r3),
      roof: r3(roofLabel),
      air: r3(im.top.clone().setY(floorY + 1.05).addScaledVector(T, -0.35)),
    },
    measures,
    needle: null,
    needles: shots.map((n) => ({ label: n.label, entry: r3(n.entry), tip: r3(n.tip), barrel: r3(n.barrel) })),
    numb: numbedBy(m, side, q).filter((id) => id !== toothId),
    sutures,
    inside: { phone: side2(0.8), desktop: side2(0.92) },
    views: vis.views,
  };
  const all: KitCheck[] = [...checks, ...vis.checks];
  return { kit, checks: all, stats: { boneMm: +mm(boneLeft), graftMl: +ml.toFixed(2), sinusMl: +sinus.volume.toFixed(1), windowRootMm: +mm(w.clear), grains: grains.length } };
}

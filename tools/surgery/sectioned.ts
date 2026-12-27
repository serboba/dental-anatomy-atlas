// A lower molar taken out in two halves, measured and checked on the atlas model: no flap, no bone removal. The gum is
// released round the neck, the tooth is cut from cheek to tongue down to where its roots part, the halves are split
// apart with an elevator and lifted out one after the other, each along its own root.
//
// Mechanics, proven rather than drawn:
//   - where the roots part is MEASURED (the roof of the furcation along the tooth, cheek to tongue); the cut runs through it
//   - the bur stops short of the tongue side (what is left breaks when the elevator turns) and just at the furcation's roof
//   - the ways out are SEARCHED: straight lines within 40° of the long axis, with up to 20° of turning along the root's
//     curve; the half may press its socket's wall by at most 0.5 mm and a neighbour by no more than 0.1 mm beyond rest
//   - the same search for the whole tooth, to compare: what dividing it saves the bone
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { toothFrame, type Vec3 } from '../../src/anatomy/frame.ts';
import { VISUAL_ORDER, midState, type BinRef, type KitMotion, type SurgeryKit, type VisualState } from '../../src/surgery/kit.ts';
import { kerfPass, poseAt, sectionedPose } from '../../src/surgery/motion.ts';
import type { SurgeryDef } from '../../src/surgery/types.ts';
import type { Model } from '../scene/model.ts';
import type { Check } from './field.ts';
import { lowerGum, mergeArrays, numbedBy } from './common.ts';
import { geometryOf, insideOf, obstacle, planNeedle } from './mechanics.ts';
import { BINS, bladeWay, dropInside, gumMargin, recutBone, type ToothShape } from './socket.ts';
import { curveTarget, geoArrays, planViews, resolvedGuide, surfaceTarget, type Part, type Target } from './views.ts';

const r3 = (v: THREE.Vector3): Vec3 => [+v.x.toFixed(4), +v.y.toFixed(4), +v.z.toFixed(4)];
const V = (a: readonly number[] | ArrayLike<number>, i = 0) => new THREE.Vector3(a[i], a[i + 1], a[i + 2]);
const DEBUG = !!process.env.KIT_DEBUG;
const SOCKET_MAX = 0.05, NEIGHBOUR_MAX = 0.01;
/** half the width of the cut (cm): 0.9 mm for a slim fissure bur */
const KERF = 0.045;
/** the ligament space round the roots (cm) */
const GAP = 0.03;

export function buildSectioned(m: Model, d: SurgeryDef, store: (type: 'f32' | 'u32', data: ArrayLike<number>) => BinRef) {
  const spec = d.sectioned!;
  const checks: Check[] = [];
  const byFdi = new Map(m.structures.filter((s) => s.fdi).map((s) => [s.fdi!, s.id]));
  const toothId = byFdi.get(spec.tooth)!;
  const side = m.byId.get(toothId)!.side!;
  const q = Math.floor(spec.tooth / 10);
  const lowerTeeth = m.structures.filter((s) => s.fdi && Math.floor(s.fdi / 10) >= 3 && s.id !== toothId).map((s) => s.id);
  const nbIds = spec.neighbours.map((n) => byFdi.get(n)!);

  const tg = m.geometries.get(toothId)!;
  tg.computeBoundingBox();
  const pivot = tg.boundingBox!.getCenter(new THREE.Vector3());
  const ax = m.longAxis(toothId);
  const fr = toothFrame(spec.tooth, m.toothCentres())!;
  const buccal = V(fr.buccal).projectOnPlane(ax).normalize();
  const mesial = new THREE.Vector3().crossVectors(ax, buccal).normalize();
  if (mesial.dot(V(fr.mesial)) < 0) mesial.negate();

  // ---- the tooth's nested surfaces: outside, enamel–dentin junction, pulp
  const shellsOf = (g: THREE.BufferGeometry) => {
    const p = g.getAttribute('position'), ix = g.getIndex()!;
    const pts = Array.from({ length: p.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(p, i));
    const par = pts.map((_, i) => i);
    const find = (x: number): number => (par[x] === x ? x : (par[x] = find(par[x])));
    for (let t = 0; t < ix.count; t += 3) {
      par[find(ix.getX(t))] = find(ix.getX(t + 1));
      par[find(ix.getX(t + 1))] = find(ix.getX(t + 2));
    }
    const by = new Map<number, number[]>();
    for (let t = 0; t < ix.count; t += 3) {
      const r = find(ix.getX(t));
      if (!by.has(r)) by.set(r, []);
      by.get(r)!.push(ix.getX(t), ix.getX(t + 1), ix.getX(t + 2));
    }
    const vol = (s: number[]) => s.reduce((v, _, i) => (i % 3 ? v : v + pts[s[i]].dot(new THREE.Vector3().crossVectors(pts[s[i + 1]], pts[s[i + 2]])) / 6), 0);
    return { pts, pos: p.array as ArrayLike<number>, shells: [...by.values()].map((s) => ({ s, v: vol(s) })).sort((a, b) => Math.abs(b.v) - Math.abs(a.v)) };
  };
  const own = shellsOf(tg);
  const outer = own.shells[0].s, pos = own.pos;
  const pts = [...new Set(outer)].map((i) => own.pts[i]);
  const outerGeo = geometryOf(pos, outer), bvh = new MeshBVH(outerGeo), inTooth = insideOf(bvh);
  const box = new THREE.Box3().setFromPoints(pts);
  const hOf = (p: THREE.Vector3) => p.clone().sub(pivot).dot(ax);
  const bOf = (p: THREE.Vector3) => p.clone().sub(pivot).dot(buccal);
  const at = (h: number, mm = 0, bb = 0) => pivot.clone().addScaledVector(ax, h).addScaledVector(mesial, mm).addScaledVector(buccal, bb);
  const hMin = Math.min(...pts.map(hOf)), hMax = Math.max(...pts.map(hOf));
  const shape: ToothShape = { pts, pivot, ax, buccal, mesial, bvh, inside: inTooth, box };
  const tmp = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 };

  // ---- the gum margin round the neck
  const { loop, polar, have, ang } = gumMargin(shape, m.bvh('gingiva'), true);
  const marginH = Math.min(...loop.map(hOf));
  const eye = ax.clone().multiplyScalar(0.62).addScaledVector(buccal, 0.6).addScaledVector(mesial, 0.5).normalize(); // step 3 is watched from the cheek side
  const blade = bladeWay(loop, shape, [bvh, ...nbIds.map((id) => m.bvh(id))], 64, eye);
  checks.push({ layer: 'mechanics', what: `the scalpel goes round the neck of ${spec.tooth} without passing through a crown`, ok: blade.hits === 0 && blade.worst > -0.03, value: blade.hits, unit: `of ${blade.places} places through a crown` });
  if (DEBUG) console.log('blade', blade.dirs.map((d) => d.dot(eye).toFixed(1)).join(' '), blade.hits, blade.worst.toFixed(3));
  checks.push({ layer: 'region', what: `gum margin found all round the neck of ${spec.tooth} (the release cut runs in the sulcus, no flap)`, ok: have >= BINS * 0.6, value: (100 * have) / BINS, unit: '% of directions touch the gum' });

  // ---- where the roots part: across the tooth, cheek to tongue, the highest point with a gap between two roots
  const roof: { b: number; x: number; h: number }[] = [];
  for (let b = -0.42; b <= 0.42; b += 0.04) {
    for (let h = marginH; h > hMin + 0.15; h -= 0.02) {
      const row: boolean[] = [];
      for (let x = -0.75; x <= 0.75; x += 0.03) row.push(inTooth(at(h, x, b)));
      const i = row.indexOf(true), j = row.lastIndexOf(true);
      if (i < 0) continue;
      const gaps = row.map((v, k) => (!v && k > i && k < j ? k : -1)).filter((k) => k >= 0);
      if (gaps.length < 2 || gaps.length > 14 || j - i - gaps.length < 5) continue;
      roof.push({ b, x: -0.75 + (0.03 * (gaps[0] + gaps[gaps.length - 1])) / 2, h: h + 0.02 });
      break;
    }
  }
  const cheek0 = polar[BINS / 2]!.h;
  const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;
  // (towards cheek and tongue the roots stand apart higher up: the outside grooves, not the roof between them)
  const mid = roof.filter((r) => Math.abs(r.b) <= 0.28), mb = mean(mid.map((r) => r.b)), mx = mean(mid.map((r) => r.x)), mh = mean(mid.map((r) => r.h));
  const fit = (f: (r: (typeof mid)[number]) => number, m0: number) => mid.reduce((s, r) => s + (r.b - mb) * (f(r) - m0), 0) / mid.reduce((s, r) => s + (r.b - mb) ** 2, 0);
  const slope = fit((r) => r.x, mx), rise = fit((r) => r.h, mh);
  /** height of the roof between the roots, b cm from the middle towards the cheek: it slopes */
  const roofAt = (b: number) => mh + rise * (b - mb), roofH = roofAt(0);
  if (DEBUG) console.log('furcation', roof.map((r) => `${r.b.toFixed(2)}:${r.x.toFixed(2)}@${r.h.toFixed(2)}`).join(' '), 'slope', slope.toFixed(2), 'rise', rise.toFixed(2));
  checks.push({ layer: 'anatomy', what: `the roots of ${spec.tooth} part ${((cheek0 - roofH) * 10).toFixed(1)} mm below the gum margin on the cheek side (${((hMax - roofH) * 10).toFixed(0)} mm below the biting surface)`, ok: roof.length >= 6 && roofH < cheek0, value: (cheek0 - roofH) * 10, unit: 'mm' });
  // the cut's plane: through that line, along the tooth
  const acrossT = buccal.clone().addScaledVector(mesial, slope).normalize(); // tongue → cheek, along the line
  const cutP = at(roofH, mx - slope * mb, 0);
  const nPl = new THREE.Vector3().crossVectors(ax, acrossT).normalize();
  if (nPl.dot(mesial) < 0) nPl.negate();
  // … tilted and moved (≤ 14°, ≤ 1 mm) to run in the middle between the two roots all the way down
  {
    const rootPts = pts.filter((p) => hOf(p) < roofAt(bOf(p)) - 0.05);
    let best = { v: -1, n: nPl.clone(), p: cutP.clone() };
    for (let t = -14; t <= 14; t += 2) for (let o = -0.1; o <= 0.1001; o += 0.02) {
      const n = nPl.clone().applyAxisAngle(acrossT, THREE.MathUtils.degToRad(t)), p0 = cutP.clone().addScaledVector(nPl, o);
      const v = Math.min(...rootPts.map((p) => Math.abs(p.clone().sub(p0).dot(n)))) - 0.0004 * Math.abs(t);
      if (v > best.v) best = { v, n, p: p0 };
    }
    nPl.copy(best.n);
    cutP.copy(best.p);
    if (DEBUG) console.log('plane: clear of the roots by', (best.v * 10).toFixed(2), 'mm; margin', polar.map((x) => x!.h.toFixed(2)).join(' '));
  }
  const upC = ax.clone().projectOnPlane(nPl).normalize(); // up, in the plane of the cut
  const sOf = (p: THREE.Vector3) => p.clone().sub(cutP).dot(nPl);

  // ---- the halves (mesial +, distal −)
  type Half = { name: 'mesial' | 'distal'; sign: number; pts: THREE.Vector3[]; tris: number[]; c: THREE.Vector3 };
  const half = (sign: number): Half => {
    const hp = pts.filter((p) => sOf(p) * sign > KERF);
    // the points of its cut face
    for (let h = roofH; h < hMax; h += 0.07) for (let b = -0.6; b <= 0.6; b += 0.07) {
      const p = cutP.clone().addScaledVector(upC, h - roofH).addScaledVector(acrossT, b).addScaledVector(nPl, sign * KERF);
      if (inTooth(p)) hp.push(p);
    }
    const tris: number[] = [];
    for (let t = 0; t < outer.length; t += 3) if (sOf(own.pts[outer[t]].clone().add(own.pts[outer[t + 1]]).add(own.pts[outer[t + 2]]).divideScalar(3)) * sign > 0) tris.push(outer[t], outer[t + 1], outer[t + 2]);
    return { name: sign > 0 ? 'mesial' : 'distal', sign, pts: hp, tris, c: hp.reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(hp.length) };
  };
  const halves = [half(1), half(-1)];
  const first = halves.find((h) => h.name === spec.first)!, second = halves.find((h) => h !== first)!;
  // (the plane crosses no root: every edge of the tooth that it cuts lies above the furcation's roof)
  let low = Infinity;
  for (let t = 0; t < outer.length; t += 3) for (let k = 0; k < 3; k++) {
    const a = own.pts[outer[t + k]], b = own.pts[outer[t + ((k + 1) % 3)]], x = sOf(a), y = sOf(b);
    if (x < 0 !== y < 0) {
      const p = a.clone().lerp(b, x / (x - y));
      low = Math.min(low, hOf(p) - roofAt(bOf(p)));
    }
  }
  checks.push({ layer: 'mechanics', what: 'the cut leaves both roots whole (it crosses the tooth only above the place where they part)', ok: low > -0.12, value: -low * 10, unit: 'mm below the roof' });

  // ---- how deep a moved piece presses into bone, neighbours, the other half
  const mandBvh = m.bvh('mandible'), inMand = insideOf(mandBvh);
  const nbs = nbIds.map((id) => {
    const s = shellsOf(m.geometries.get(id)!), b2 = new MeshBVH(geometryOf(s.pos, s.shells[0].s));
    return { id, bvh: b2, inside: insideOf(b2), box: new THREE.Box3().setFromPoints(s.shells[0].s.map((i) => s.pts[i])) };
  });
  const depth = (b2: MeshBVH, inside: (p: THREE.Vector3) => boolean, p: THREE.Vector3) => (inside(p) ? b2.closestPointToPoint(p, tmp)!.distance : 0);
  const mandBox = m.geometries.get('mandible')!.boundingBox ?? new THREE.Box3().setFromBufferAttribute(m.geometries.get('mandible')!.getAttribute('position') as THREE.BufferAttribute);
  const gumTop = Math.max(...loop.map(hOf));
  const press = (hp: { p: THREE.Vector3; nb: number[] }[], M: THREE.Matrix4, other: Half | null, cap = Infinity) => {
    let bone = 0, nb = 0;
    const p = new THREE.Vector3();
    for (const x of hp) {
      p.copy(x.p).applyMatrix4(M);
      if (hOf(p) < gumTop + 0.3 && mandBox.containsPoint(p)) bone = Math.max(bone, depth(mandBvh, inMand, p));
      for (let k = 0; k < nbs.length; k++) if (nbs[k].box.containsPoint(p)) nb = Math.max(nb, depth(nbs[k].bvh, nbs[k].inside, p) - x.nb[k]);
      if (other && sOf(p) * other.sign > KERF && box.containsPoint(p) && inTooth(p)) nb = Math.max(nb, Math.min(bvh.closestPointToPoint(p, tmp)!.distance, sOf(p) * other.sign - KERF));
      if (bone / SOCKET_MAX > cap || nb / NEIGHBOUR_MAX > Math.max(1, cap)) break;
    }
    return { bone, nb };
  };
  // (the model's teeth overlap a little where they touch: judged against the deepest place at rest, as in extraction.ts)
  const restIn = nbs.map((n) => Math.max(0, ...pts.map((p) => (n.box.containsPoint(p) ? depth(n.bvh, n.inside, p) : 0))));
  const withRest = (hp: THREE.Vector3[]) => hp.map((p) => ({ p, nb: restIn }));
  const L = gumTop - hMin + 0.35;
  const lingualAx = acrossT.clone();
  type Way = { mo: KitMotion; bone: number; nb: number; deg: number; turn: number };
  const search = (hp0: THREE.Vector3[], c: THREE.Vector3, other: Half | null, turns: number[], tilts: number[]): Way => {
    const hp = withRest(hp0), coarse = hp.filter((_, i) => i % 4 === 0);
    let best: Way | null = null, bs = Infinity;
    const cand: { mo: KitMotion; deg: number; turn: number }[] = [];
    for (const turn of turns) for (const deg of tilts) for (let k = 0; k < (deg ? 12 : 1); k++) {
      const a = (k / 12) * 2 * Math.PI, t = buccal.clone().multiplyScalar(Math.cos(a)).addScaledVector(mesial, Math.sin(a));
      const dir = ax.clone().multiplyScalar(Math.cos(THREE.MathUtils.degToRad(deg))).addScaledVector(t, Math.sin(THREE.MathUtils.degToRad(deg)));
      cand.push({ mo: { offsets: [[0, 0, 0], r3(dir.multiplyScalar(L))], axis: r3(lingualAx), degrees: turn, pivot: r3(c) }, deg, turn });
    }
    const run = (x: { mo: KitMotion }, set: typeof hp, n: number, cap: number) => {
      let bone = 0, nb = 0;
      for (let k = 1; k <= n; k++) {
        const r = press(set, poseAt(x.mo, x.mo.pivot, k / n), other, cap);
        bone = Math.max(bone, r.bone);
        nb = Math.max(nb, r.nb);
        if (bone / SOCKET_MAX > cap || nb / NEIGHBOUR_MAX > Math.max(1, cap)) break;
      }
      return { bone, nb, s: Math.max(bone / SOCKET_MAX, nb > NEIGHBOUR_MAX ? 1 + nb / NEIGHBOUR_MAX : 0) };
    };
    // a coarse look at all ways, then the best ones exactly
    const order = cand.map((x) => ({ x, s: run(x, coarse, 14, 4).s + 0.002 * (x.deg + Math.abs(x.turn)) })).sort((a, b) => a.s - b.s);
    for (const { x } of order.slice(0, 8)) {
      const r = run(x, hp, 50, Math.min(bs, 6));
      if (r.s < bs) {
        bs = r.s;
        best = { ...x, bone: r.bone, nb: r.nb };
      }
    }
    return best!;
  };
  const w1 = search(first.pts, first.c, second, [0, 8, -8, 16, -16], [0, 5, 10, 15, 22, 30]);
  const w2 = search(second.pts, second.c, null, [0, 8, -8, 16, -16], [0, 5, 10, 15, 22, 30]);
  const ww = search(pts, pivot, null, [0, 5, -5], [0, 5, 10, 15, 22]);
  const say = (w: Way) => `${(w.bone * 10).toFixed(2)} mm`;
  if (DEBUG) for (const [k, w] of [['first', w1], ['second', w2], ['whole', ww]] as const) console.log('way', k, 'tilt', w.deg, 'turn', w.turn, 'bone', say(w), 'nb', (w.nb * 10).toFixed(2));
  for (const [h, w, o] of [[first, w1, 'first'], [second, w2, 'second']] as const)
    checks.push({ layer: 'mechanics', what: `the ${h.name} half comes out (${o}): ${w.deg}° from the long axis, turned ${Math.abs(w.turn)}° along its root — socket wall pressed ≤ 0.5 mm, neighbours ≤ 0.1 mm more than at rest`, ok: w.bone <= SOCKET_MAX && w.nb <= NEIGHBOUR_MAX, value: w.bone * 10, unit: 'mm socket compression' });
  checks.push({ layer: 'mechanics', what: `to compare: the whole tooth's best way out presses the socket ${say(ww)}, the halves ${say(w1)} and ${say(w2)}`, ok: Math.max(w1.bone, w2.bone) < ww.bone, value: (ww.bone - Math.max(w1.bone, w2.bone)) * 10, unit: 'mm less with halves' });

  // ---- the cut: the bur held in the plane of the cut, leaning a little to the cheek; three strokes, each deeper
  const lean = Math.min(0.35, Math.max(0.1, Math.atan(-rise))); // its floor runs along the roof between the roots
  const from = upC.clone().multiplyScalar(Math.cos(lean)).addScaledVector(acrossT, Math.sin(lean)).projectOnPlane(nPl).normalize(); // from the tip to the handle
  const into = new THREE.Vector3().crossVectors(from, nPl).normalize(); // towards the tongue
  if (into.dot(acrossT) > 0) into.negate();
  // the tooth's outline in that plane
  const sect: { x: number; z: number }[] = [];
  for (let t = 0; t < outer.length; t += 3) for (let k = 0; k < 3; k++) {
    const a = own.pts[outer[t + k]], b = own.pts[outer[t + ((k + 1) % 3)]], x = sOf(a), y = sOf(b);
    if (x < 0 === y < 0) continue;
    const p = a.clone().lerp(b, x / (x - y)).sub(cutP);
    sect.push({ x: p.dot(into), z: p.dot(from) });
  }
  const x1 = Math.max(...sect.map((s) => s.x)), zTop = Math.max(...sect.map((s) => s.z));
  const roofIn = mid.map((r) => at(r.h, r.x, r.b).sub(cutP));
  // the deepest stroke: its floor just reaches the roof of the furcation where it is highest (seen along the bur)
  const zEnd = Math.max(...roofIn.map((p) => p.dot(from))) + 0.01;
  // each stroke starts in the open on the cheek side, or — below the gum margin — inside the tooth, which leaves gum and bone alone
  const cheekH = Math.max(...[-2, -1, 0, 1, 2].map((k) => polar[(BINS / 2 + k + BINS) % BINS]!.h));
  const strokes = [0.27, 0.64, 1].map((f) => {
    const z = zTop - (zTop - zEnd) * f, near = sect.filter((s) => s.x < 0 && Math.abs(s.z - z) < 0.12), edge = near.length ? Math.min(...near.map((s) => s.x)) : -0.4;
    const h = hOf(cutP.clone().addScaledVector(into, edge).addScaledVector(from, z));
    // towards the tongue: as far as the tooth goes at this depth, less 2 mm
    let end = 0;
    while (end < x1 && inTooth(cutP.clone().addScaledVector(into, end).addScaledVector(from, z + 0.02))) end += 0.01;
    return { z: +z.toFixed(4), x: +(h < cheekH + 0.08 ? edge + 0.13 : edge - 0.1).toFixed(4), end: +(end - 0.2).toFixed(4), wall: end };
  });
  const xEnd = strokes[0].end;
  const kerf = { point: r3(cutP), normal: r3(nPl), across: r3(into), from: r3(from), x0: strokes.map((s) => s.x), x1: strokes.map((s) => s.end), z: strokes.map((s) => s.z), top: +zTop.toFixed(4), half: KERF };
  const x0 = strokes[0].x;
  const burTip = (x: number, z: number) => cutP.clone().addScaledVector(into, x).addScaledVector(from, z);
  // the bur's way: never into bone or a neighbour
  let burBone = 0, burGum = 0, burNb = Infinity, worst = '';
  const inGum = insideOf(m.bvh('gingiva'));
  for (let k = 0; k <= 90; k++) {
    const p = kerfPass(kerf, k / 90);
    if (p.lift > 0.01) continue;
    for (let y = 0; y <= 1.4; y += 0.08) {
      const w = burTip(p.x, p.z + y);
      for (const n of nbs) burNb = Math.min(burNb, n.inside(w) ? 0 : n.bvh.closestPointToPoint(w, tmp)!.distance);
      if (inTooth(w)) continue; // (the model's bone reaches a little into the tooth between its roots)
      const db = depth(mandBvh, inMand, w);
      if (db > burBone) worst = `t ${(k / 90).toFixed(2)} x ${p.x.toFixed(2)} z ${p.z.toFixed(2)} y ${y.toFixed(2)}`;
      burBone = Math.max(burBone, db);
      if (hOf(w) < gumTop + 0.05 && inGum(w)) burGum = Math.max(burGum, m.bvh('gingiva').closestPointToPoint(w, tmp)!.distance);
    }
  }
  checks.push({ layer: 'mechanics', what: 'the bur stays clear of the neighbouring teeth while it cuts', ok: burNb > 0.15, value: burNb * 10, unit: 'mm' });
  checks.push({ layer: 'mechanics', what: 'the bur works inside the tooth: not into bone or gum, and no deeper than where the roots part', ok: burBone <= 0.03 && burGum <= 0.03, value: Math.max(burBone, burGum) * 10, unit: 'mm into bone or gum' });
  checks.push({ layer: 'mechanics', what: 'tooth left uncut on the tongue side (it breaks when the elevator turns)', ok: strokes.every((s) => s.end > 0.1 && s.wall - s.end >= 0.15), value: 2, unit: 'mm' });
  if (DEBUG) console.log('bur: bone', burBone.toFixed(3), 'gum', burGum.toFixed(3), worst);
  if (DEBUG) console.log('kerf', JSON.stringify(kerf), 'x1', x1.toFixed(2), 'cheek margin', cheekH.toFixed(2), 'roof', roofH.toFixed(2));

  // ---- the cut faces: the section through enamel, dentin and pulp on both sides of the cut
  const faceX = new THREE.Vector3().crossVectors(nPl, upC);
  const faces = halves.map((h) => {
    const P: number[] = [], T: number[] = [], K: number[] = [];
    const loops = own.shells.slice(0, 3).map(({ s }) => {
      // chain the pieces of the section into closed lines
      const segs: [string, string][] = [], where = new Map<string, THREE.Vector2>();
      const cut2 = (i: number, j: number) => {
        const a = Math.min(i, j), b = Math.max(i, j), key = `${a}_${b}`;
        if (!where.has(key)) {
          const x = sOf(own.pts[a]) - h.sign * KERF, y = sOf(own.pts[b]) - h.sign * KERF, p = own.pts[a].clone().lerp(own.pts[b], x / (x - y)).sub(cutP);
          where.set(key, new THREE.Vector2(p.dot(faceX), p.dot(upC)));
        }
        return key;
      };
      for (let t = 0; t < s.length; t += 3) {
        const c = [0, 1, 2].filter((k) => sOf(own.pts[s[t + k]]) - h.sign * KERF < 0 !== sOf(own.pts[s[t + ((k + 1) % 3)]]) - h.sign * KERF < 0).map((k) => cut2(s[t + k], s[t + ((k + 1) % 3)]));
        if (c.length === 2) segs.push([c[0], c[1]]);
      }
      const next = new Map<string, string[]>();
      for (const [a, b] of segs) {
        next.set(a, [...(next.get(a) ?? []), b]);
        next.set(b, [...(next.get(b) ?? []), a]);
      }
      const seen = new Set<string>(), out: THREE.Vector2[][] = [];
      for (const k0 of next.keys()) {
        if (seen.has(k0)) continue;
        const l: THREE.Vector2[] = [];
        let k: string | undefined = k0;
        while (k && !seen.has(k)) {
          seen.add(k);
          l.push(where.get(k)!);
          k = next.get(k)!.find((x) => !seen.has(x));
        }
        if (l.length > 5 && Math.abs(THREE.ShapeUtils.area(l)) > 0.002) out.push(l);
      }
      return out.sort((a, b) => Math.abs(THREE.ShapeUtils.area(b)) - Math.abs(THREE.ShapeUtils.area(a)));
    });
    // stacked by a hair towards the cut: enamel, dentin on it, pulp on that
    loops.forEach((ls, layer) => {
      for (const l of ls) {
        const base = P.length / 3;
        const ring = THREE.ShapeUtils.area(l) < 0 ? [...l].reverse() : l;
        for (const v of ring) {
          P.push(...cutP.clone().addScaledVector(faceX, v.x).addScaledVector(upC, v.y).addScaledVector(nPl, h.sign * (KERF - 0.002 * layer)).toArray());
          K.push(layer);
        }
        for (const t of THREE.ShapeUtils.triangulateShape(ring, [])) T.push(...t.map((i) => base + i));
      }
    });
    if (DEBUG) console.log('face', h.name, loops.map((l) => l.map((x) => Math.abs(THREE.ShapeUtils.area(x)).toFixed(3))));
    return { pos: P, tris: T, layer: K, ok: loops[0].length === 1 && loops[1].length >= 1 && loops[2].length >= 1 };
  });
  checks.push({ layer: 'region', what: 'cut faces made on both halves (enamel, dentin and the pulp chamber)', ok: faces.every((f) => f.ok), value: faces[0].tris.length / 3, unit: 'triangles' });

  // ---- after the split each half can be rocked by itself, cheek and tongue, against the other
  const lux = { axis: r3(mesial), degrees: 0, pivots: halves.map((h) => r3(h.c.clone().addScaledVector(ax, hMin + (hMax - hMin) / 3 - hOf(h.c)))) as [Vec3, Vec3] };
  const rocked = (pv: Vec3, a: number) => new THREE.Matrix4().makeTranslation(...pv).multiply(new THREE.Matrix4().makeRotationAxis(mesial, THREE.MathUtils.degToRad(a))).multiply(new THREE.Matrix4().makeTranslation(-pv[0], -pv[1], -pv[2]));
  const hr = halves.map((h) => withRest(h.pts));
  for (const deg of [7, 6, 5, 4, 3, 2, 1]) {
    if (halves.every((_, i) => [deg, -deg].every((a) => { const r = press(hr[i], rocked(lux.pivots[i], a), null); return r.bone <= SOCKET_MAX && r.nb <= NEIGHBOUR_MAX; }))) {
      lux.degrees = deg;
      break;
    }
  }
  checks.push({ layer: 'mechanics', what: `the halves move by themselves: rocked ±${lux.degrees}° against each other (socket pressed ≤ 0.5 mm)`, ok: lux.degrees >= 2, value: lux.degrees, unit: '°' });

  // ---- the forceps on each half: beaks on its cheek and tongue side just above the gum, across the tooth
  const grips = halves.map((h) => {
    const hg = marginH + 0.12, mid0 = h.pts.filter((p) => Math.abs(hOf(p) - hg) < 0.1), s0 = mean(mid0.map((p) => p.clone().sub(pivot).dot(mesial)));
    const c = at(hg, s0 + 0.07 * h.sign, 0), B = bvh.raycastFirst(new THREE.Ray(c.clone().addScaledVector(buccal, 1.5), buccal.clone().negate()), THREE.DoubleSide)!.point, Li = bvh.raycastFirst(new THREE.Ray(c.clone().addScaledVector(buccal, -1.5), buccal.clone()), THREE.DoubleSide)!.point;
    return { buccal: r3(B), lingual: r3(Li), dir: r3(ax) };
  }) as [{ buccal: Vec3; lingual: Vec3; dir: Vec3 }, { buccal: Vec3; lingual: Vec3; dir: Vec3 }];

  // ---- checked at the end: both halves held side by side, roots towards the viewer
  const inspect = (() => {
    const tilt = ax.clone().negate().applyAxisAngle(mesial, THREE.MathUtils.degToRad(60)).dot(buccal) > 0 ? 60 : -60;
    // (the mesial half's cut face looks backwards: turned to the cheek side; the distal half the other way round)
    const open = mesial.clone().negate().applyAxisAngle(ax, THREE.MathUtils.degToRad(65)).dot(buccal) > 0 ? 65 : -65;
    const pivots = halves.map((h) => { const b = new THREE.Box3().setFromPoints(h.pts); return r3(b.getCenter(new THREE.Vector3())); }) as [Vec3, Vec3];
    const o = { axis: r3(mesial), degrees: tilt, open, lift: 0, gap: 0, pivots, mesial: r3(mesial), up: r3(ax) };
    // side by side with 1.5 mm between them, 3 mm above the neighbours' crowns
    const probe = { crown: null, roots: null, sectioned: { first: spec.first, lux, inspect: o } };
    const ends = halves.map((h) => { const M = sectionedPose(probe, h.name, { inspect: 1 }); return h.pts.map((p) => p.clone().applyMatrix4(M)); });
    const along = (p: THREE.Vector3) => p.clone().sub(pivot).dot(mesial);
    o.gap = +Math.max(0.05, (0.15 - (Math.min(...ends[0].map(along)) - Math.max(...ends[1].map(along)))) / 2).toFixed(4);
    const top = Math.max(...nbIds.flatMap((id) => { const g = geoArrays(m.geometries.get(id)!); return Array.from({ length: g.pos.length / 3 }, (_, i) => hOf(V(g.pos, 3 * i))); }));
    o.lift = +(top + 0.3 - Math.min(...ends.flat().map(hOf))).toFixed(4);
    return o;
  })();

  // ---- the socket: bone and gum without what runs through the tooth, and its wall (the roots' own shape, 0.3 mm wider)
  const bone = recutBone(m.geometries.get('mandible')!, shape, marginH);
  const gum = lowerGum(m, new Set(dropInside(m.geometries.get('gingiva')!, shape).drop));
  const socket = (() => {
    const s = 0.032, bb = new THREE.Box3().setFromPoints(pts.filter((p) => hOf(p) < gumTop + 0.1)).expandByScalar(0.1), sz = bb.getSize(new THREE.Vector3());
    const N = [sz.x, sz.y, sz.z].map((x) => Math.ceil(x / s) + 1), id = (i: number, j: number, k: number) => i + N[0] * (j + N[1] * k);
    const f = new Float32Array(N[0] * N[1] * N[2]), p = new THREE.Vector3();
    for (let k = 0; k < N[2]; k++) for (let j = 0; j < N[1]; j++) for (let i = 0; i < N[0]; i++) {
      p.set(bb.min.x + i * s, bb.min.y + j * s, bb.min.z + k * s);
      const dd = bvh.closestPointToPoint(p, tmp)!.distance;
      f[id(i, j, k)] = (dd < 0.2 && inTooth(p) ? -dd : dd < 0.2 ? dd : dd * (inTooth(p) ? -1 : 1)) - GAP;
    }
    // surface nets: one point per cell the surface passes through
    const cell = new Map<number, number>(), P: THREE.Vector3[] = [], quads: number[][] = [];
    const E = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]];
    for (let k = 0; k < N[2] - 1; k++) for (let j = 0; j < N[1] - 1; j++) for (let i = 0; i < N[0] - 1; i++) {
      const v = Array.from({ length: 8 }, (_, c) => f[id(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))]);
      if (v.every((x) => x < 0) || v.every((x) => x >= 0)) continue;
      const g = new THREE.Vector3();
      let n = 0;
      for (const [a, b] of E) if (v[a] < 0 !== v[b] < 0) {
        const t = v[a] / (v[a] - v[b]);
        g.add(new THREE.Vector3((a & 1) + ((b & 1) - (a & 1)) * t, ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t, (a >> 2) + ((b >> 2) - (a >> 2)) * t));
        n++;
      }
      cell.set(id(i, j, k), P.length);
      P.push(g.divideScalar(n).add(new THREE.Vector3(i, j, k)).multiplyScalar(s).add(bb.min));
    }
    const o = [1, N[0], N[0] * N[1]];
    for (let k = 1; k < N[2] - 1; k++) for (let j = 1; j < N[1] - 1; j++) for (let i = 1; i < N[0] - 1; i++) for (let a = 0; a < 3; a++) {
      const x = id(i, j, k), y = x + o[a];
      if (f[x] < 0 === f[y] < 0) continue;
      const u = o[(a + 1) % 3], w = o[(a + 2) % 3], c = [x - u - w, x - w, x, x - u].map((z) => cell.get(z));
      if (c.some((z) => z === undefined)) continue;
      quads.push(f[x] < 0 ? (c as number[]).reverse() : (c as number[])); // front faces look into the socket
    }
    const near: Set<number>[] = P.map(() => new Set());
    for (const c of quads) c.forEach((v, i) => near[v].add(c[(i + 1) % 4]).add(c[(i + 3) % 4]));
    for (let it = 0; it < 4; it++) {
      const q2 = P.map((v, i) => { const a = new THREE.Vector3(); for (const n of near[i]) a.add(P[n]); return v.clone().lerp(a.divideScalar(Math.max(1, near[i].size)), 0.5); });
      q2.forEach((v, i) => P[i].copy(v));
    }
    // below the gum margin only (the gum's own edge takes over there, src/atlas/socket.ts)
    const under = (v: THREE.Vector3) => hOf(v) < (polar[((Math.floor(((ang(v) + Math.PI) / (2 * Math.PI)) * BINS) % BINS) + BINS) % BINS]?.h ?? marginH) - 0.12;
    // (and never through the gum to its outside: on the tongue side the gum over the roots is thin)
    const polarOf = (v: THREE.Vector3) => polar[((Math.floor(((ang(v) + Math.PI) / (2 * Math.PI)) * BINS) % BINS) + BINS) % BINS]!;
    const gB = m.bvh('gingiva'), gIn = insideOf(gB);
    let poke = 0;
    const pokes = P.map((v) => {
      const o = v.clone().sub(pivot).projectOnPlane(ax).length() > polarOf(v).r - 0.02 && hOf(v) > polarOf(v).h - 0.6 && !gIn(v) && !inMand(v) && gB.closestPointToPoint(v, tmp)!.distance < 0.06;
      if (o) poke++;
      return o;
    });
    const use = quads.filter((c) => c.every((i) => under(P[i])) && !c.some((i) => pokes[i]));
    if (DEBUG) console.log('socket wall: points outside the gum', poke, 'of', P.length);
    const nrm = P.map(() => new THREE.Vector3());
    for (const c of use) {
      const n = new THREE.Vector3().crossVectors(P[c[2]].clone().sub(P[c[0]]), P[c[3]].clone().sub(P[c[1]]));
      for (const i of c) nrm[i].add(n);
    }
    const map = new Map<number, number>(), pos2: number[] = [], nor: number[] = [], tris: number[] = [], tone: number[] = [];
    const put = (i: number) => {
      if (!map.has(i)) {
        map.set(i, map.size);
        const n = nrm[i].normalize();
        pos2.push(...r3(P[i]));
        nor.push(...r3(n));
        // the crest of the bone between the roots: under the furcation, facing up
        const t = P[i].clone().sub(cutP), nearCut = Math.max(0, 1 - Math.abs(t.dot(nPl)) / 0.22);
        tone.push(+(nearCut * Math.max(0, n.dot(ax))).toFixed(3));
      }
      return map.get(i)!;
    };
    for (const c of use) tris.push(put(c[0]), put(c[1]), put(c[2]), put(c[0]), put(c[2]), put(c[3]));
    return { pos: pos2, nrm: nor, tris, tone };
  })();
  const crest = Math.max(...socket.tone.map((t, i) => (t > 0.5 ? hOf(V(socket.pos, 3 * i)) : -9)));
  checks.push({ layer: 'region', what: `socket made: one hole for each root with the bone between them standing (its crest ${((cheek0 - crest) * 10).toFixed(1)} mm below the gum margin on the cheek side)`, ok: socket.tris.length > 3000 && crest > hMin + 0.2, value: socket.tris.length / 3, unit: 'triangles' });

  // ---- injections: the nerve block, then the cheek-side gum (buccal nerve)
  const needle = planNeedle(m, side, [obstacle('mandible', mandBvh), ...lowerTeeth.map((id) => obstacle(id, m.bvh(id))), obstacle(toothId, bvh)], pivot);
  checks.push(...needle.checks);
  const neck = loop.slice(0, -1).reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(loop.length - 1);
  const buccalAt = (() => {
    const c = at(marginH - 0.45, -0.45, 0), g = m.bvh('gingiva').raycastFirst(new THREE.Ray(c.clone().addScaledVector(buccal, 2), buccal.clone().negate()), THREE.DoubleSide);
    const tip = (g ? g.point.clone() : c.clone().addScaledVector(buccal, 0.6)).addScaledVector(buccal, -0.06);
    const dir = buccal.clone().multiplyScalar(0.55).addScaledVector(ax, 0.6).addScaledVector(mesial, 0.6).normalize();
    return { entry: tip.clone().addScaledVector(dir, 0.3), tip, barrel: tip.clone().addScaledVector(dir, 2) };
  })();

  // ---- gauze
  // from 35 to 37, over the whole opening
  const reach2 = [1, -1].map((sg) => Math.min(...[-0.2, 0, 0.2].flatMap((b) => [0.15, 0.35].map((h) => {
    const o = neck.clone().addScaledVector(buccal, b).addScaledVector(ax, h);
    return Math.min(...nbs.map((n) => n.bvh.raycastFirst(new THREE.Ray(o, mesial.clone().multiplyScalar(sg)), THREE.DoubleSide)?.distance ?? Infinity));
  }))));
  const gLen = Math.min(0.8, (reach2[0] + reach2[1]) / 2 + 0.03);
  if (DEBUG) console.log('gauze room', reach2.map((x) => x.toFixed(2)));
  const gauze = { centre: r3(neck.clone().addScaledVector(mesial, (reach2[0] - reach2[1]) / 2).addScaledVector(ax, 0.27)), axes: [r3(mesial.clone().multiplyScalar(gLen)), r3(buccal.clone().multiplyScalar(0.7)), r3(ax.clone().multiplyScalar(0.32))] as [Vec3, Vec3, Vec3] };
  const gauzeGeo = new THREE.SphereGeometry(1, 20, 12);
  gauzeGeo.applyMatrix4(new THREE.Matrix4().makeBasis(V(gauze.axes[0]), V(gauze.axes[2]), V(gauze.axes[1])).setPosition(V(gauze.centre)));

  // ---- measured: from the biting surface down to the fork of the roots (how deep the cut goes)
  const fork = cutP.clone(), biting = bvh.raycastFirst(new THREE.Ray(fork.clone().addScaledVector(upC, 3), upC.clone().negate()), THREE.DoubleSide)!.point;
  const measures = [{ a: r3(biting), b: r3(fork), text: `${(biting.distanceTo(fork) * 10).toFixed(0)} mm to the fork` }];

  const motions = { crown: w1.mo, roots: w2.mo };
  const sectioned = {
    first: spec.first,
    outer: store('u32', outer),
    faces: faces.map((f) => ({ pos: store('f32', f.pos), tris: store('u32', f.tris), layer: store('f32', f.layer) })) as [never, never],
    kerf,
    lux,
    grips,
    inspect,
    socket: { pos: store('f32', socket.pos), nrm: store('f32', socket.nrm), tris: store('u32', socket.tris), tone: store('f32', socket.tone) },
    margin: +marginH.toFixed(4),
  };

  // ---- visibility
  const guide = resolvedGuide(m, d);
  const meshOf = (id: string) => geoArrays(m.geometries.get(id)!);
  const poseOf = (h: Half, vs: VisualState) => sectionedPose({ ...motions, sectioned }, h.name, vs);
  const halfAt = (h: Half, vs: VisualState): Part => {
    const M = poseOf(h, vs), p = new Float32Array(pos.length);
    for (const i of new Set(h.tris)) own.pts[i].clone().applyMatrix4(M).toArray(p, 3 * i);
    return { name: h.name, pos: p, tris: h.tris };
  };
  const shown = (h: Half, vs: VisualState) => (vs.away ?? 0) < 0.5 && ((vs.inspect ?? 0) > 0.3 || (h === first ? vs.crownOut : vs.rootsOut) < 0.9);
  const teethParts: Part[] = lowerTeeth.map((id) => ({ name: id, ...meshOf(id) }));
  const gArr = meshOf('gingiva'), mArr = meshOf('mandible'), gz = geoArrays(gauzeGeo);
  const handled = new Set(['mandible', 'gingiva', toothId, ...lowerTeeth]);
  const highlightParts = (i: number): Part[] => [...new Set(guide.steps[i].groups.flatMap((g) => g.ids).filter((id) => !handled.has(id) && m.geometries.has(id)))].map((id) => ({ name: id, ...meshOf(id) }));
  let stepNow = 0;
  // instruments as simple solid strips, so that the cameras look past them
  const strip = (name: string, line: THREE.Vector3[], w: number, dirs: THREE.Vector3[]): Part => {
    const p: number[] = [], t: number[] = [];
    for (const d2 of dirs) for (let k = 0; k + 1 < line.length; k++) {
      const b = p.length / 3;
      for (const [q2, e] of [[line[k], -w], [line[k], w], [line[k + 1], -w], [line[k + 1], w]] as const) p.push(...q2.clone().addScaledVector(d2, e).toArray());
      t.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
    return { name, pos: p, tris: t };
  };
  const leverUp = from.clone().addScaledVector(into, -0.3).normalize();
  const leverPart = (() => {
    const y = leverUp, p0 = burTip(0.02, zEnd + 0.42);
    return strip('lever', [0.9, 1.5, 3, 6, 9].map((k) => p0.clone().addScaledVector(y, k)), 0.17, [nPl, new THREE.Vector3().crossVectors(y, nPl).normalize()]);
  })();
  const forcepsPart = (h: Half, M: THREE.Matrix4): Part => {
    const g = grips[halves.indexOf(h)], b = V(g.buccal), l = V(g.lingual), a = b.clone().sub(l).projectOnPlane(ax).normalize(), o = new THREE.Vector3().crossVectors(a, ax);
    if (o.z < 0) o.negate();
    const c = b.add(l).multiplyScalar(0.5), x = strip('forceps', [[0.7, 0.3], [2.1, 1.2], [2.3, 4], [2, 7]].map(([u, v]) => c.clone().addScaledVector(ax, u).addScaledVector(o, v)), 0.45, [a]);
    return { ...x, pos: geoArrays(geometryOf(x.pos, x.tris), M).pos };
  };
  const partsAt = (vs: VisualState): Part[] => {
    const o: Part[] = [...teethParts, ...highlightParts(stepNow)];
    for (const h of halves) if (shown(h, vs)) o.push(halfAt(h, vs));
    if (vs.solid < 0.5) return o;
    o.push({ name: 'mandible', pos: mArr.pos, tris: bone.keep }, { name: 'boneEdge', pos: bone.pieces, tris: Array.from({ length: bone.pieces.length / 3 }, (_, i) => i) }, { name: 'socket', pos: socket.pos, tris: socket.tris }, { name: 'gingiva', pos: gArr.pos, tris: gum.keep });
    if ((vs.gauze ?? 0) > 0) o.push({ name: 'gauze', ...gz });
    if ((vs.luxate ?? 0) > 0 && (vs.luxate ?? 0) < 1) o.push(leverPart);
    for (const h of halves) { const out = h === first ? vs.crownOut : vs.rootsOut; if (out > 0 && out < 0.97) o.push(forcepsPart(h, poseOf(h, vs))); }
    return o;
  };
  const crownOf = (id: string) => {
    const g = meshOf(id), ys = Array.from({ length: g.pos.length / 3 }, (_, k) => g.pos[3 * k + 1]), top = Math.max(...ys), lim = top - 0.3 * (top - Math.min(...ys)), t: number[] = [];
    for (let k = 0; k < g.tris.length; k += 3) if ([0, 1, 2].every((x) => ys[g.tris[k + x]] > lim)) t.push(g.tris[k], g.tris[k + 1], g.tris[k + 2]);
    return { pos: g.pos, tris: t };
  };
  const rootsOnly = (vs: VisualState) => mergeArrays(halves.map((h) => { const x = halfAt(h, vs); return { pos: x.pos, tris: h.tris.filter((_, k) => [0, 1, 2].every((j) => hOf(own.pts[h.tris[k - (k % 3) + j]]) < hMin + (hMax - hMin) * 0.4)) }; }));
  const aboveGum = (h: Half) => h.tris.filter((_, k) => [0, 1, 2].every((j) => hOf(own.pts[h.tris[k - (k % 3) + j]]) > gumTop - 0.05));
  const targetsFor = (prev: VisualState, next: VisualState): Target[] => {
    const o: Target[] = [];
    const add = (key: string, what: string, at3: VisualState, geo: Pick<Target, 'shape' | 'samples' | 'probe'>, ownP: string[], hide: string[]) => o.push({ key, what, kind: 'action', at: at3, own: ownP, hide, ...geo });
    for (const [k] of VISUAL_ORDER) {
      if ((next[k] ?? 0) <= (prev[k] ?? 0) || k === 'solid') continue;
      const mid = midState(prev, next, k);
      if (k === 'needle' && needle.path) {
        const n = needle.path, ps = Array.from({ length: 10 }, (_, j) => n.barrel.clone().lerp(n.entry, j / 9));
        for (let j = 1; j <= 8; j++) ps.push(n.entry.clone().lerp(n.tip, j / 8));
        add('needle', 'syringe and needle: nerve block', { ...mid, needle: 0.2 }, curveTarget(ps), [], ['needle']);
        add('needle2', 'syringe and needle: cheek side', { ...mid, needle: 0.8 }, curveTarget(Array.from({ length: 12 }, (_, j) => buccalAt.entry.clone().lerp(buccalAt.barrel, 1.6 * (1 - j / 11)))), [], ['needle']);
      }
      if (k === 'numb') {
        const f = [4, 5, 6, 7].map((n) => q * 10 + n);
        add('numb', `the teeth going numb (${f.join(', ')})`, mid, surfaceTarget(mergeArrays(f.map((n) => crownOf(byFdi.get(n)!)))), [...f.map((n) => byFdi.get(n)!), 'mesial', 'distal'], [...f.map((n) => `tooth:${n}`), 'crown', 'roots']);
      }
      if (k === 'incision') {
        // (the two ends run between the teeth, behind the crowns from every side: not asked for)
        const cheek = loop.slice(0, Math.floor(loop.length / 2) + 1).filter((p) => { const r = p.clone().sub(pivot).projectOnPlane(ax); return Math.abs(Math.atan2(r.dot(mesial), r.dot(buccal))) < THREE.MathUtils.degToRad(70); });
        add('incision', 'the release cut on the cheek side (without its two ends between the teeth)', mid, curveTarget(cheek), [], ['incision']);
      }
      if (k === 'cut') {
        // the line of the cut over the crown, cheek side to tongue side
        const line = Array.from({ length: 15 }, (_, j) => { const x = x0 + 0.02 + ((xEnd - x0 - 0.02) * j) / 14, h = bvh.raycastFirst(new THREE.Ray(burTip(x, zTop + 0.5), from.clone().negate()), THREE.DoubleSide); return h ? h.point.addScaledVector(from, 0.02) : null; }).filter((p): p is THREE.Vector3 => !!p);
        add('cut', 'the cut across the crown', next, curveTarget(line), ['mesial', 'distal'], ['bur']);
      }
      if (k === 'luxate') add('halves', 'the two halves moving against each other', mid, surfaceTarget(mergeArrays(halves.map((h) => ({ pos: halfAt(h, mid).pos, tris: aboveGum(h) })))), ['mesial', 'distal'], ['crown', 'roots', 'lever']);
      if (k === 'crownOut' || k === 'rootsOut') {
        const h = k === 'crownOut' ? first : second, s70 = { ...mid, [k]: 0.62 } as VisualState, x = halfAt(h, s70);
        add('half', `the ${h.name} half coming out`, s70, surfaceTarget({ pos: x.pos, tris: x.tris }), [h.name], [h === first ? 'crown' : 'roots', 'forceps']);
      }
      if (k === 'inspect') add('faces', 'both cut faces (enamel, dentin, pulp)', next, surfaceTarget(mergeArrays(faces.map((f, i) => ({ pos: geoArrays(geometryOf(f.pos, f.tris), poseOf(halves[i], next)).pos, tris: f.tris })))), ['mesial', 'distal'], ['crown', 'roots']);
      if (k === 'inspect') add('root', 'both root tips (complete?)', next, surfaceTarget(rootsOnly(next)), ['mesial', 'distal'], ['crown', 'roots']);
      if (k === 'away') {
        // seen from above: the floor of the two holes and the bone between them
        const t = socket.tris.filter((_, j) => { const i = j - (j % 3); return [0, 1, 2].some((c) => V(socket.nrm, 3 * socket.tris[i + c]).dot(ax) > 0.25) && [0, 1, 2].some((c) => hOf(V(socket.pos, 3 * socket.tris[i + c])) > marginH - 0.75); });
        add('socket', 'the empty socket (the bone between the roots)', next, surfaceTarget({ pos: socket.pos, tris: t }), ['socket'], ['socket']);
        o[o.length - 1].oneSided = true;
      }
      if (k === 'gauze') add('gauze', 'gauze on the socket', next, surfaceTarget(gz), ['gauze'], ['gauze']);
    }
    if (!o.length) add('tooth', `the tooth (${spec.tooth})`, next, surfaceTarget({ pos, tris: outer }), ['mesial', 'distal'], ['crown', 'roots']);
    o.push({ key: 'orient', what: `orientation: ${spec.neighbours.join(' and ')}`, kind: 'orientation', at: next, own: nbIds, hide: spec.neighbours.map((n) => `tooth:${n}`), ...surfaceTarget(mergeArrays(nbIds.map(meshOf))) });
    return o;
  };
  const vis = planViews(m, d, {
    targetsFor: (i, prev, next) => ((stepNow = i), targetsFor(prev, next)),
    partsAt: (vs, i) => ((stepNow = i), partsAt(vs)),
    solidIds: ['mandible', ...lowerTeeth, toothId],
    // (step 3: never look along the scalpel's handle, it would cover the tooth)
    dirOk: (v) => (stepNow !== 2 || (v.dot(eye) > 0.9 && blade.dirs.every((d) => v.dot(d) < 0.88))) && (stepNow === 1 ? v.y > 0.15 && v.z > 0.4 : v.dot(acrossT) > (stepNow === 8 ? -0.1 : stepNow === 3 ? 0.55 : 0.1) && (stepNow === 0 || v.dot(mesial) > -0.12) && (stepNow === 0 || v.y > (stepNow === 3 || stepNow === 4 ? 0.45 : 0.35)) && !((stepNow === 3 || stepNow === 4) && v.dot(leverUp) > 0.9)), // (from the cheek side and above)
    minRadius: (i) => (i === 0 ? 1.05 : i === 1 ? 0 : i === 2 ? 1.05 : i === 3 || i === 4 ? 0.85 : i === 8 ? 0.95 : 1.15),
    store,
  });

  const kit: Omit<SurgeryKit, 'version' | 'id' | 'bin' | 'checks' | 'stats'> = {
    replaces: [toothId],
    solid: ['mandible', 'gingiva', ...lowerTeeth],
    tooth: { id: toothId },
    incision: loop.map(r3),
    blade: blade.dirs.map(r3),
    ...motions,
    whole: null,
    bone: { source: 'mandible', sourceTris: bone.sourceTris, drop: store('u32', bone.drop), patchPos: store('f32', bone.pieces), patchRemoveAt: store('f32', new Array(bone.pieces.length / 3).fill(2)) },
    gingiva: { source: 'gingiva', sourceTris: gum.sourceTris, drop: store('u32', gum.drop) },
    gauze,
    sectioned: sectioned as SurgeryKit['sectioned'],
    measures,
    measuresUntil: 'crownOut',
    needle: null,
    needles: needle.path ? [{ ...needle.path, label: 'Nerve block' }, { ...buccalAt, label: 'Cheek side' }].map((n) => ({ label: n.label, entry: r3(n.entry), tip: r3(n.tip), barrel: r3(n.barrel) })) : undefined,
    numb: numbedBy(m, side, q),
    sutures: [],
    views: vis.views,
  };
  return { kit, checks: [...checks, ...vis.checks], stats: { firstMm: +(w1.bone * 10).toFixed(2), secondMm: +(w2.bone * 10).toFixed(2), wholeMm: +(ww.bone * 10).toFixed(2), rockDeg: lux.degrees } };
}

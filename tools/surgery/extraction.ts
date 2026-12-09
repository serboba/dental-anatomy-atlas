// A simple (closed) extraction, measured and checked on the atlas model: no flap, no bone removal. The tooth is
// numbed (IANB, planned as for any lower tooth), the gum is released along the gum margin all the way round its
// neck (the sulcus, found where the tooth meets the gingiva), the tooth is rocked loose and lifted out.
//
// Mechanics, proven rather than drawn:
//   - the way out is SEARCHED (straight lines within 30° of the root's long axis, the axis first): the tooth may
//     compress its socket wall by at most 0.5 mm anywhere along the way (luxation widens a socket by about that)
//     and may not push into a neighbour (≤ 0.1 mm beyond where it touches it at rest)
//   - the rocking while it is loosened is the largest angle (≤ 8°) that keeps to the same limits
//   - bone removal: none — the check fails if no such way out exists (then it is a surgical extraction)
// Visibility: the same scored, searched cameras as the flap surgery (views.ts).
import * as THREE from 'three';
import { toothFrame, type Vec3 } from '../../src/anatomy/frame.ts';
import { VISUAL_ORDER, midState, type BinRef, type KitCheck, type SurgeryKit, type VisualState } from '../../src/surgery/kit.ts';
import { extractionPose } from '../../src/surgery/motion.ts';
import { walk } from '../../src/surgery/logic.ts';
import type { SurgeryDef } from '../../src/surgery/types.ts';
import type { Model } from '../scene/model.ts';
import type { Check } from './field.ts';
import { insideOf, obstacle, planNeedle } from './mechanics.ts';
import { curveTarget, geoArrays, planViews, resolvedGuide, surfaceTarget, type Part, type Target } from './views.ts';

const r3 = (v: THREE.Vector3): Vec3 => [+v.x.toFixed(4), +v.y.toFixed(4), +v.z.toFixed(4)];
const V = (a: readonly number[] | ArrayLike<number>, i = 0) => new THREE.Vector3(a[i], a[i + 1], a[i + 2]);

/** limits (cm): socket compression while loosening and lifting (luxation widens a socket by about this), and going
 *  deeper into a neighbour than the model's teeth already overlap at rest (the atlas teeth interpenetrate at their
 *  contacts by up to ~0.6 mm — a modelling artefact; real teeth only touch): 0.1 mm. */
const SOCKET_MAX = 0.05;
const NEIGHBOUR_MAX = 0.01;

export function buildExtraction(m: Model, d: SurgeryDef, store: (type: 'f32' | 'u32', data: ArrayLike<number>) => BinRef) {
  const spec = d.extraction!;
  const checks: Check[] = [];
  const byFdi = new Map(m.structures.filter((s) => s.fdi).map((s) => [s.fdi!, s.id]));
  const toothId = byFdi.get(spec.tooth);
  if (!toothId) throw new Error(`no tooth ${spec.tooth}`);
  const side = m.byId.get(toothId)!.side!;
  const q = Math.floor(spec.tooth / 10);
  const lowerTeeth = m.structures.filter((s) => s.fdi && Math.floor(s.fdi / 10) >= 3 && s.id !== toothId).map((s) => s.id);
  const nbIds = spec.neighbours.map((n) => byFdi.get(n)!).filter(Boolean);

  const tg = m.geometries.get(toothId)!;
  tg.computeBoundingBox();
  const pivot = tg.boundingBox!.getCenter(new THREE.Vector3());
  const ax = m.longAxis(toothId); // up: towards the biting surface
  const fr = toothFrame(spec.tooth, m.toothCentres())!;
  const buccal = V(fr.buccal).projectOnPlane(ax).normalize();
  const mesial = new THREE.Vector3().crossVectors(ax, buccal).normalize();
  if (mesial.dot(V(fr.mesial)) < 0) mesial.negate();
  const tp = tg.getAttribute('position');
  const ti = tg.getIndex()!;
  const pts = Array.from({ length: tp.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(tp, i));
  const hOf = (p: THREE.Vector3) => p.clone().sub(pivot).dot(ax);
  const hMin = Math.min(...pts.map(hOf)), hMax = Math.max(...pts.map(hOf));

  // ---- how deep a point is inside a solid (0 outside)
  const mandBvh = m.bvh('mandible');
  const inMand = insideOf(mandBvh);
  const depthIn = (bvh: ReturnType<Model['bvh']>, inside: (p: THREE.Vector3) => boolean, p: THREE.Vector3) => (inside(p) ? bvh.closestPointToPoint(p, {} as never)!.distance : 0);
  const nbs = nbIds.map((id) => {
    const bvh = m.bvh(id);
    const g = m.geometries.get(id)!;
    g.computeBoundingBox();
    const np = g.getAttribute('position');
    return { id, bvh, inside: insideOf(bvh), box: g.boundingBox!.clone().expandByScalar(0.05), verts: Array.from({ length: np.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(np, i)) };
  });
  const toothBvh = m.bvh(toothId);
  const inTooth = insideOf(toothBvh);
  const tBox = tg.boundingBox!.clone();
  // how deep the model's teeth already overlap at rest, per neighbour (both ways)
  const restIn = nbs.map((n) => Math.max(0, ...pts.map((p) => (n.box.containsPoint(p) ? depthIn(n.bvh, n.inside, p) : 0))));
  const restOut = nbs.map((n) => Math.max(0, ...n.verts.map((v) => (tBox.containsPoint(v) ? depthIn(toothBvh, inTooth, v) : 0))));
  /** socket compression and push into a neighbour (beyond the contact at rest) when the tooth is moved by M */
  const interference = (M: THREE.Matrix4) => {
    let bone = 0, nb = 0;
    const box = tBox.clone().applyMatrix4(M);
    pts.forEach((p0) => {
      const p = p0.clone().applyMatrix4(M);
      bone = Math.max(bone, depthIn(mandBvh, inMand, p));
      nbs.forEach((n, k) => {
        if (n.box.containsPoint(p)) nb = Math.max(nb, depthIn(n.bvh, n.inside, p) - restIn[k]);
      });
    });
    const inv = M.clone().invert();
    nbs.forEach((n, k) =>
      n.verts.forEach((v) => {
        if (!box.containsPoint(v)) return;
        const local = v.clone().applyMatrix4(inv);
        if (tBox.containsPoint(local)) nb = Math.max(nb, depthIn(toothBvh, inTooth, local) - restOut[k]);
      }),
    );
    return { bone, nb };
  };
  const rest = interference(new THREE.Matrix4());
  checks.push({ layer: 'anatomy', what: `model: ${spec.tooth} overlaps its neighbours at rest by up to ${(Math.max(...restIn, ...restOut) * 10).toFixed(1)} mm (real teeth only touch — movement is judged against this)`, ok: true, value: Math.max(...restIn, ...restOut) * 10, unit: 'mm' });
  checks.push({ layer: 'anatomy', what: `at rest ${spec.tooth} sits in its socket (bone surface within 0.5 mm of the root)`, ok: rest.bone <= SOCKET_MAX, value: rest.bone * 10, unit: 'mm' });

  // ---- the way out: straight lines within 30° of the long axis (the axis first), long enough to clear the socket
  // long enough for the root tip to clear the gum by 2 mm (the mouth is open: the upper teeth are no obstacle)
  const gumTop = Math.max(...pts.filter((p) => m.bvh('gingiva').closestPointToPoint(p, {} as never, 0, 0.04)).map(hOf));
  const L = gumTop - hMin + 0.2;
  const dirs: THREE.Vector3[] = [ax.clone()];
  for (const deg of [5, 10, 15, 20, 25, 30])
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      const tilt = buccal.clone().multiplyScalar(Math.cos(a)).add(mesial.clone().multiplyScalar(Math.sin(a)));
      dirs.push(ax.clone().applyAxisAngle(new THREE.Vector3().crossVectors(ax, tilt).normalize(), THREE.MathUtils.degToRad(deg)));
    }
  const samples = Math.ceil(L / 0.025);
  let way: { dir: THREE.Vector3; bone: number; nb: number; deg: number } | null = null;
  let best: { dir: THREE.Vector3; bone: number; nb: number; deg: number } | null = null;
  let tried = 0;
  for (const dir of dirs) {
    tried++;
    let bone = 0, nb = 0;
    for (let k = 1; k <= samples && bone <= SOCKET_MAX * 3; k++) {
      const r = interference(new THREE.Matrix4().makeTranslation(dir.x * (L * k) / samples, dir.y * (L * k) / samples, dir.z * (L * k) / samples));
      bone = Math.max(bone, r.bone);
      nb = Math.max(nb, r.nb);
      if (bone > SOCKET_MAX || nb > NEIGHBOUR_MAX) break;
    }
    const x = { dir, bone, nb, deg: THREE.MathUtils.radToDeg(dir.angleTo(ax)) };
    if (process.env.KIT_DEBUG) console.log('way', x.deg.toFixed(0), 'bone', (bone * 10).toFixed(2), 'nb', (nb * 10).toFixed(2));
    if (!best || Math.max(x.bone / SOCKET_MAX, x.nb / NEIGHBOUR_MAX) < Math.max(best.bone / SOCKET_MAX, best.nb / NEIGHBOUR_MAX)) best = x;
    if (bone <= SOCKET_MAX && nb <= NEIGHBOUR_MAX) {
      way = x;
      break;
    }
  }
  const out = way ?? best!;
  const whole = { offsets: [[0, 0, 0], r3(out.dir.clone().multiplyScalar(L))] as Vec3[], axis: r3(mesial), degrees: 0, pivot: r3(pivot) };
  checks.push({
    layer: 'mechanics',
    what: way
      ? `way out found without removing bone: a straight lift ${out.deg.toFixed(0)}° from the root's long axis (${tried} tried, axis first), ${(L * 10).toFixed(0)} mm — socket wall compressed ≤ ${(out.bone * 10).toFixed(1)} mm, no deeper into a neighbour than at rest (+${(Math.max(0, out.nb) * 10).toFixed(2)} mm, limit 0.1)`
      : `no way out within 30° of the long axis without compressing the socket > 0.5 mm or pushing a neighbour (best: ${(out.bone * 10).toFixed(1)} mm socket, ${(out.nb * 10).toFixed(1)} mm neighbour) → a surgical extraction`,
    ok: !!way,
    value: out.bone * 10,
    unit: 'mm socket compression',
  });
  const removesBone = walk(d).states.some((s) => (d.visual!(s).bone ?? 0) > 0);
  checks.push({ layer: 'mechanics', what: `no bone removal in the procedure, and none needed (${way ? 'a way out exists' : 'NO way out exists'})`, ok: !removesBone && !!way });

  // ---- luxation: rocking cheek–tongue about the mesiodistal axis through the apical third
  const lux = { axis: r3(mesial), pivot: r3(pivot.clone().addScaledVector(ax, hMin + (hMax - hMin) / 3)), degrees: 0 };
  for (const deg of [8, 6, 5, 4, 3, 2, 1]) {
    const ok = [deg, -deg].every((a) => {
      const M = new THREE.Matrix4()
        .makeTranslation(...lux.pivot)
        .multiply(new THREE.Matrix4().makeRotationAxis(mesial, THREE.MathUtils.degToRad(a)))
        .multiply(new THREE.Matrix4().makeTranslation(-lux.pivot[0], -lux.pivot[1], -lux.pivot[2]));
      const r = interference(M);
      if (process.env.KIT_DEBUG) console.log('rock', a, 'bone', (r.bone * 10).toFixed(2), 'nb', (r.nb * 10).toFixed(2));
      return r.bone <= SOCKET_MAX && r.nb <= NEIGHBOUR_MAX;
    });
    if (ok) {
      lux.degrees = deg;
      break;
    }
  }
  checks.push({ layer: 'mechanics', what: `loosening: rocked ±${lux.degrees}° cheek–tongue about the apical third (largest of 8…1° compressing the socket ≤ 0.5 mm, no deeper into 34/36 than at rest + 0.1 mm)`, ok: lux.degrees > 0, value: lux.degrees, unit: '°' });
  // turned so that the root tip faces the cheek side (where the operator looks from)
  const inspect = { axis: r3(mesial), degrees: ax.clone().negate().applyAxisAngle(mesial, THREE.MathUtils.degToRad(80)).dot(buccal) > 0 ? 80 : -80 };

  // ---- the gum margin all round the neck: where the tooth surface meets the gingiva, highest point per direction
  const gumBvh = m.bvh('gingiva');
  const BINS = 48;
  const top: (THREE.Vector3 | null)[] = new Array(BINS).fill(null);
  const ang = (p: THREE.Vector3) => {
    const r = p.clone().sub(pivot).projectOnPlane(ax);
    return Math.atan2(r.dot(mesial), r.dot(buccal));
  };
  const tmp = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 };
  for (const p of pts) {
    if (!gumBvh.closestPointToPoint(p, tmp, 0, 0.04)) continue;
    const b = ((Math.floor(((ang(p) + Math.PI) / (2 * Math.PI)) * BINS) % BINS) + BINS) % BINS;
    if (!top[b] || hOf(p) > hOf(top[b]!)) top[b] = p.clone();
  }
  const have = top.filter(Boolean).length;
  // fill gaps from the neighbouring bins (radius and height interpolated), then smooth the height a little
  const polar = top.map((p) => (p ? { r: p.clone().sub(pivot).projectOnPlane(ax).length(), h: hOf(p) } : null));
  for (let b = 0; b < BINS; b++) {
    if (polar[b]) continue;
    let i = 1;
    while (!polar[(b - i + BINS) % BINS] && i < BINS) i++;
    let j = 1;
    while (!polar[(b + j) % BINS] && j < BINS) j++;
    const A = polar[(b - i + BINS) % BINS], B = polar[(b + j) % BINS];
    if (A && B) polar[b] = { r: A.r + ((B.r - A.r) * i) / (i + j), h: A.h + ((B.h - A.h) * i) / (i + j) };
  }
  const loop: THREE.Vector3[] = [];
  // starting distal, round the cheek side first (the blade's way), then the tongue side
  for (let k = 0; k < BINS && polar.every(Boolean); k++) {
    const b = (k + BINS / 4) % BINS;
    const h = (polar[(b + BINS - 1) % BINS]!.h + 2 * polar[b]!.h + polar[(b + 1) % BINS]!.h) / 4;
    const a = ((b + 0.5) / BINS) * 2 * Math.PI - Math.PI;
    const dirR = buccal.clone().multiplyScalar(Math.cos(a)).add(mesial.clone().multiplyScalar(Math.sin(a)));
    // drawn on the gum's edge as seen: straight down onto the gingiva just outside the tooth (the papillae between
    // the teeth stand higher than where the tooth meets the gum)
    const base = pivot.clone().addScaledVector(dirR, polar[b]!.r + 0.025);
    const hit = gumBvh.raycastFirst(new THREE.Ray(base.clone().addScaledVector(ax, hMax + 0.2), ax.clone().negate()), THREE.DoubleSide);
    const hh = hit ? hOf(hit.point) : -Infinity;
    loop.push(hh > h - 0.3 && hh < h + 0.5 ? hit!.point.clone().addScaledVector(ax, 0.01) : pivot.clone().addScaledVector(ax, h).addScaledVector(dirR, polar[b]!.r + 0.012));
  }
  if (loop.length) loop.push(loop[0].clone());
  checks.push({ layer: 'region', what: `gum margin found all round the neck of ${spec.tooth} (the release cut runs in the sulcus, no flap)`, ok: have >= BINS * 0.6 && loop.length > 0, value: (100 * have) / BINS, unit: '% of directions touch the gum' });

  // ---- instruments and gauze
  const at = (deg: number, drop: number, out = 0) => {
    const a = THREE.MathUtils.degToRad(deg);
    const b = Math.round(((a + Math.PI) / (2 * Math.PI)) * BINS - 0.5 + BINS) % BINS;
    const p = loop[(b - BINS / 4 + BINS) % BINS] ?? pivot;
    const dirR = buccal.clone().multiplyScalar(Math.cos(a)).add(mesial.clone().multiplyScalar(Math.sin(a)));
    return p.clone().addScaledVector(ax, -drop).addScaledVector(dirR, out);
  };
  const elevator = { tip: r3(at(40, 0.2)), dir: r3(ax.clone().multiplyScalar(0.75).add(buccal.clone().multiplyScalar(0.6)).add(mesial.clone().multiplyScalar(0.25)).normalize()) };
  const forceps = { buccal: r3(at(0, 0.12, 0.03)), lingual: r3(at(180, 0.12, 0.03)), dir: r3(ax.clone().add(buccal.clone().multiplyScalar(0.45)).normalize()) };
  const neck = loop.length ? loop.slice(0, -1).reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(loop.length - 1) : pivot.clone();
  const gap = nbs.length === 2 ? Math.max(0.3, Math.min(0.5, nbs[0].bvh.closestPointToPoint(neck, tmp)!.distance, nbs[1].bvh.closestPointToPoint(neck, tmp)!.distance)) : 0.4;
  const gauze = {
    centre: r3(neck.clone().addScaledVector(ax, 0.16)),
    axes: [r3(mesial.clone().multiplyScalar(gap * 0.85)), r3(buccal.clone().multiplyScalar(0.42)), r3(ax.clone().multiplyScalar(0.22))] as [Vec3, Vec3, Vec3],
  };
  const gauzeGeo = new THREE.SphereGeometry(1, 20, 12);
  gauzeGeo.applyMatrix4(new THREE.Matrix4().makeBasis(V(gauze.axes[0]), V(gauze.axes[2]), V(gauze.axes[1])).setPosition(V(gauze.centre)));

  // ---- the socket. The model has none: the bone's and the gum's surfaces run straight through the tooth. Their
  // triangles inside the tooth are dropped, and the hole is lined with the root's own surface below the gum margin,
  // turned inside out (a socket has the shape of its root), set 0.4 mm outside it (the ligament space) — hidden by the bone and gum while the tooth is in.
  const dropInside = (id: string) => {
    const g = m.geometries.get(id)!;
    const p = g.getAttribute('position'), ix = g.getIndex()!;
    const drop: number[] = [], keep: number[] = [];
    const box = tBox.clone().expandByScalar(0.02);
    for (let t = 0; t < ix.count / 3; t++) {
      const vs = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(p, ix.getX(3 * t + k)));
      const c = vs[0].clone().add(vs[1]).add(vs[2]).divideScalar(3);
      if (box.containsPoint(c) && inTooth(c)) drop.push(t);
      else keep.push(ix.getX(3 * t), ix.getX(3 * t + 1), ix.getX(3 * t + 2));
    }
    return { drop, keep, sourceTris: ix.count / 3 };
  };
  // the bone is coarse (its triangles are mm across): the ones touching the tooth are dropped and replaced by finer
  // pieces — split where they cross the tooth's surface — keeping only the pieces outside it: a clean socket opening
  const marginH0 = loop.length ? Math.min(...loop.map(hOf)) : hMin + (hMax - hMin) * 0.6;
  const mandCut = (() => {
    const g = m.geometries.get('mandible')!;
    const p = g.getAttribute('position'), ix = g.getIndex()!;
    const drop: number[] = [], keep: number[] = [], pieces: number[] = [];
    const box = tBox.clone().expandByScalar(0.1);
    // the socket: the tooth's volume widened by 0.5 mm (the ligament space; and the bone mesh's slivers along the root)
    const out = (q: THREE.Vector3) => !(box.containsPoint(q) && (inTooth(q) || toothBvh.closestPointToPoint(q, tmp, 0, 0.05) !== null));
    const refine = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, depth: number) => {
      const cen = a.clone().add(b).add(c).divideScalar(3);
      const ins = [a, b, c, cen].map((q) => !out(q));
      const size = Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a));
      const far = !ins.some(Boolean) && (toothBvh.closestPointToPoint(cen, tmp, 0, size)?.distance ?? Infinity) > size;
      if (far) return void pieces.push(...a.toArray(), ...b.toArray(), ...c.toArray());
      if (ins.every(Boolean)) return;
      if (depth === 0 || size < 0.025) {
        if (!ins[3]) pieces.push(...a.toArray(), ...b.toArray(), ...c.toArray());
        return;
      }
      const ab = a.clone().lerp(b, 0.5), bc = b.clone().lerp(c, 0.5), ca = c.clone().lerp(a, 0.5);
      refine(a, ab, ca, depth - 1);
      refine(ab, b, bc, depth - 1);
      refine(ca, bc, c, depth - 1);
      refine(ab, bc, ca, depth - 1);
    };
    for (let t = 0; t < ix.count / 3; t++) {
      const vs = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(p, ix.getX(3 * t + k)));
      const tb = new THREE.Box3().setFromPoints(vs);
      const cen = vs[0].clone().add(vs[1]).add(vs[2]).divideScalar(3);
      const size = Math.max(vs[0].distanceTo(vs[1]), vs[1].distanceTo(vs[2]), vs[2].distanceTo(vs[0]));
      const touches = tb.intersectsBox(box) && ([cen, ...vs].some((q) => !out(q)) || (toothBvh.closestPointToPoint(cen, tmp, 0, size) !== null));
      // deep in the bone (more than 2 mm below the gum margin) nothing is seen: the coarse rule (centre inside) will do
      const deep = Math.max(...vs.map(hOf)) < marginH0 - 0.2;
      if (!touches || (deep && out(cen))) {
        keep.push(ix.getX(3 * t), ix.getX(3 * t + 1), ix.getX(3 * t + 2));
        continue;
      }
      drop.push(t);
      if (!deep) refine(vs[0], vs[1], vs[2], 5);
    }
    return { drop, keep, pieces, sourceTris: ix.count / 3 };
  })();
  const gumCut = dropInside('gingiva');
  // and the upper gum (one mesh with the lower one; the model's mouth is closed: it would hide the field)
  {
    const g = m.geometries.get('gingiva')!;
    const p = g.getAttribute('position'), ix = g.getIndex()!;
    const cen = Object.entries(m.toothCentres()).map(([k, v]) => ({ upper: Math.floor(+k / 10) <= 2, c: V(v) }));
    const dropped = new Set(gumCut.drop);
    gumCut.keep.length = 0;
    for (let t = 0; t < ix.count / 3; t++) {
      if (!dropped.has(t)) {
        const c = new THREE.Vector3();
        for (let k = 0; k < 3; k++) c.add(new THREE.Vector3().fromBufferAttribute(p, ix.getX(3 * t + k)));
        c.divideScalar(3);
        let best = cen[0];
        for (const x of cen) if (x.c.distanceToSquared(c) < best.c.distanceToSquared(c)) best = x;
        if (best.upper) gumCut.drop.push(t);
        else {
          gumCut.keep.push(ix.getX(3 * t), ix.getX(3 * t + 1), ix.getX(3 * t + 2));
          continue;
        }
      }
    }
  }
  const marginH = loop.length ? Math.min(...loop.map(hOf)) : hMin + (hMax - hMin) * 0.6;
  const sockPos: number[] = [], sockTris: number[] = [];
  // the tooth mesh's own winding is consistent: from its signed volume, which way its faces look (out or in)
  let vol = 0;
  for (let t = 0; t < ti.count / 3; t++) {
    const [a, b, c] = [0, 1, 2].map((k) => pts[ti.getX(3 * t + k)]);
    vol += a.dot(new THREE.Vector3().crossVectors(b, c));
  }
  const facesOut = vol > 0;
  // per vertex: its outward normal (area-weighted), to set the lining 0.4 mm outside the root
  const vn = pts.map(() => new THREE.Vector3());
  for (let t = 0; t < ti.count / 3; t++) {
    const ids = [0, 1, 2].map((k) => ti.getX(3 * t + k));
    const n = new THREE.Triangle(pts[ids[0]], pts[ids[1]], pts[ids[2]]).getNormal(new THREE.Vector3()).multiplyScalar(facesOut ? 1 : -1);
    for (const i of ids) vn[i].add(n);
  }
  vn.forEach((n) => n.normalize());
  for (let t = 0; t < ti.count / 3; t++) {
    const ids = [0, 1, 2].map((k) => ti.getX(3 * t + k));
    const c = pts[ids[0]].clone().add(pts[ids[1]]).add(pts[ids[2]]).divideScalar(3);
    // up to the gum margin in that direction (it runs higher between the teeth)
    const b = ((Math.floor(((ang(c) + Math.PI) / (2 * Math.PI)) * BINS) % BINS) + BINS) % BINS;
    if (hOf(c) > (polar[b]?.h ?? marginH) - 0.04) continue;
    // front faces look into the socket: the reverse of the tooth's outward faces
    const order = facesOut ? [0, 2, 1] : [0, 1, 2];
    for (const k of order) {
      const w = pts[ids[k]].clone().addScaledVector(vn[ids[k]], 0.04);
      sockPos.push(w.x, w.y, w.z);
      sockTris.push(sockTris.length);
    }
  }
  checks.push({ layer: 'region', what: `socket made: ${mandCut.drop.length} bone (re-cut finely along the root) and ${gumCut.drop.length} gum triangles that ran through ${spec.tooth} removed, the hole lined with the root's shape (${sockTris.length / 3} triangles below the gum margin)`, ok: sockTris.length >= 90, value: mandCut.pieces.length / 9, unit: 'fine bone pieces at the opening' });

  // ---- the needle (IANB), as for any lower tooth on this side
  const teethObs = lowerTeeth.map((id) => obstacle(id, m.bvh(id)));
  const needle = planNeedle(m, side, [obstacle('mandible', mandBvh), ...teethObs, obstacle(toothId, toothBvh)], pivot);
  checks.push(...needle.checks);
  const numb = m.structures
    .filter((s) => s.side === side && ((s.system === 'teeth' && s.fdi && Math.floor(s.fdi / 10) === q) || /^(inferior_alveolar|lingual|incisive|mental)_nerve/.test(s.id)))
    .map((s) => s.id);

  // ---- visibility
  const guide = resolvedGuide(m, d);
  const meshOf = (id: string) => geoArrays(m.geometries.get(id)!);
  const poseOf = (vs: VisualState) => extractionPose(whole, lux, inspect, vs);
  const toothAt = (vs: VisualState) => geoArrays(tg, poseOf(vs));
  const teethParts: Part[] = lowerTeeth.map((id) => ({ name: id, ...meshOf(id) }));
  const gum = meshOf('gingiva');
  const mand = meshOf('mandible');
  const gz = geoArrays(gauzeGeo);
  const handled = new Set(['mandible', 'gingiva', toothId, ...lowerTeeth]);
  let stepNow = 0;
  const highlightParts = (i: number): Part[] => {
    const ids = new Set(guide.steps[i].groups.flatMap((g) => g.ids).filter((id) => !handled.has(id) && m.geometries.has(id)));
    return [...ids].map((id) => ({ name: id, ...meshOf(id) }));
  };
  const partsAt = (vs: VisualState): Part[] => {
    const out: Part[] = [...teethParts, ...highlightParts(stepNow)];
    if ((vs.away ?? 0) < 0.5) out.push({ name: 'tooth', ...toothAt(vs) });
    if (vs.solid < 0.5) return out;
    out.push({ name: 'mandible', pos: mand.pos, tris: mandCut.keep }, { name: 'boneEdge', pos: mandCut.pieces, tris: Array.from({ length: mandCut.pieces.length / 3 }, (_, i) => i) }, { name: 'socket', pos: sockPos, tris: sockTris }, { name: 'gingiva', pos: gum.pos, tris: gumCut.keep });
    if ((vs.gauze ?? 0) > 0) out.push({ name: 'gauze', ...gz });
    return out;
  };
  // the root tip (apical third), for checking that the root is complete
  const tipTris: number[] = [];
  for (let t = 0; t < ti.count / 3; t++) if ([0, 1, 2].every((k) => hOf(pts[ti.getX(3 * t + k)]) < hMin + (hMax - hMin) * 0.35)) tipTris.push(ti.getX(3 * t), ti.getX(3 * t + 1), ti.getX(3 * t + 2));
  const thin = <T,>(a: T[], n = 40) => a.filter((_, k) => k % Math.max(1, Math.floor(a.length / n)) === 0);
  const targetsFor = (prev: VisualState, next: VisualState): Target[] => {
    const out: Target[] = [];
    const add = (key: string, what: string, at2: VisualState, geo: Pick<Target, 'shape' | 'samples' | 'probe'>, own: string[], hide: string[]) => out.push({ key, what, kind: 'action', at: at2, own, hide, ...geo });
    for (const [k] of VISUAL_ORDER) {
      if ((prev[k] ?? 0) === (next[k] ?? 0) || k === 'solid') continue;
      const mid = midState(prev, next, k);
      if (k === 'needle' && needle.path) {
        const n = needle.path;
        const ps = Array.from({ length: 10 }, (_, j) => n.barrel.clone().lerp(n.entry, j / 9));
        for (let j = 1; j <= 8; j++) ps.push(n.entry.clone().lerp(n.tip, (j / 8) * mid.needle));
        add('needle', 'syringe and needle going in', mid, curveTarget(ps), [], ['needle']);
      }
      if (k === 'numb') {
        const fdis = [1, 2, 3, 4, 5, 6, 7].map((n) => q * 10 + n).filter((fd) => byFdi.has(fd));
        const ids = fdis.map((fd) => byFdi.get(fd)!);
        const arrs = ids.map((id) => (id === toothId ? toothAt(mid) : meshOf(id)));
        const pos = new Float32Array(arrs.reduce((acc, a) => acc + a.pos.length, 0));
        const tris: number[] = [];
        let off = 0;
        for (const a of arrs) {
          pos.set(a.pos, off * 3);
          for (const t of a.tris) tris.push(t + off);
          off += a.pos.length / 3;
        }
        add('numb', `the teeth going numb (${fdis[0]}–${fdis[fdis.length - 1]})`, mid, surfaceTarget({ pos, tris }), [...ids.filter((x) => x !== toothId), 'tooth'], [...fdis.map((fd) => `tooth:${fd}`), 'crown']);
      }
      // half-way, the blade has gone round the cheek side (distal → mesial); the tongue side follows, hidden behind
      // the crown from any one view — what is scored is the cut as far as it has gone
      if (k === 'incision') add('incision', 'the release cut (cheek side, as far as it has gone)', mid, curveTarget(thin(loop.slice(0, Math.floor(loop.length / 2) + 1))), [], ['incision']);
      if (k === 'luxate') add('tooth', `${spec.tooth} being loosened`, mid, surfaceTarget(toothAt(mid)), ['tooth'], ['crown', 'elevator']);
      if (k === 'wholeOut') {
        const s70 = { ...mid, wholeOut: (prev.wholeOut ?? 0) + ((next.wholeOut ?? 0) - (prev.wholeOut ?? 0)) * 0.7 };
        add('tooth', `${spec.tooth} coming out`, s70, surfaceTarget(toothAt(s70)), ['tooth'], ['crown', 'forceps']);
      }
      if (k === 'inspect') add('root', 'the root tip (complete?)', next, surfaceTarget({ pos: toothAt(next).pos, tris: tipTris }), ['tooth'], ['crown', 'forceps']);
      if (k === 'away') {
        add('socket', 'the empty socket (its inside)', next, surfaceTarget({ pos: sockPos, tris: sockTris }), ['socket'], ['socket']);
        out[out.length - 1].oneSided = true;
      }
      if (k === 'gauze') add('gauze', 'gauze on the socket', next, surfaceTarget(gz), ['gauze'], ['gauze']);
    }
    if (!out.length) add('tooth', `the tooth (${spec.tooth})`, next, surfaceTarget(meshOf(toothId), toothId), ['tooth'], ['crown']);
    const ids = nbIds;
    const arrs = ids.map(meshOf);
    const pos = new Float32Array(arrs.reduce((acc, a) => acc + a.pos.length, 0));
    const tris: number[] = [];
    let off = 0;
    for (const a of arrs) {
      pos.set(a.pos, off * 3);
      for (const t of a.tris) tris.push(t + off);
      off += a.pos.length / 3;
    }
    out.push({ key: 'orient', what: `orientation: ${spec.neighbours.join(' and ')}`, kind: 'orientation', at: next, own: ids, hide: spec.neighbours.map((n) => `tooth:${n}`), ...surfaceTarget({ pos, tris }) });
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
    incision: loop.map(r3),
    crown: null,
    roots: null,
    whole,
    // the socket: bone and gum without what ran through the tooth; the lining drawn as the (never removed) bone patch
    bone: { source: 'mandible', sourceTris: mandCut.sourceTris, drop: store('u32', mandCut.drop), patchPos: store('f32', mandCut.pieces), patchRemoveAt: store('f32', new Array(mandCut.pieces.length / 3).fill(2)) },
    gingiva: { source: 'gingiva', sourceTris: gumCut.sourceTris, drop: store('u32', gumCut.drop) },
    extraction: { luxate: lux, inspect, elevator, forceps, gauze, lining: store('f32', sockPos) },
    needle: needle.path ? { entry: r3(needle.path.entry), tip: r3(needle.path.tip), barrel: r3(needle.path.barrel) } : null,
    numb,
    sutures: [],
    views: vis.views,
  };
  const all: KitCheck[] = [...checks, ...vis.checks];
  return { kit, checks: all, stats: { lift: +(out.dir.angleTo(ax) * 57.3).toFixed(1), socketMm: +(out.bone * 10).toFixed(2), rockDeg: lux.degrees, sulcusBins: have } };
}

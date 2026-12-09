// Visibility: in every step, what is being operated on must be clearly seen — on a phone and on a desktop.
//
// Each step names its targets (what it operates on, plus 37 to know where you are), each with a PROBE: the exact
// geometry that is scored, here and in the app (src/atlas/seen.ts):
//   surface (flap, bone window, tooth pieces, teeth) — scored by visible AREA, so an edge-on view fails
//   curve   (needle, incision, cut line, sutures)    — scored by visible points and their length on screen
// From a camera:
//   seen = share of the target clearly visible: in the picture, not under the step card or the top buttons,
//          and not behind anything solid (bone, gum, teeth, the other pieces) in that moment's state
//   size = surface: √(visible area / free screen area); curve: bounding-box diagonal / free-area diagonal
//   score = min(seen / need.seen, size / need.size) ≥ 1 passes (seenNeed in src/surgery/kit.ts)
// Every target is scored in the middle of its own animation (pieces at 70% of their way out). The camera of each
// step is SEARCHED (directions × distances × centres around what the step operates on) for the best worst-target
// score, per screen type, and stored in the kit (`views`); the app shows exactly that camera, and
// `npm run surgery -- seen` measures the same probes exactly in the real renderer.
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { FOV, LAYOUTS, makeCamera, project, viewPose, type Layout, type View } from '../../src/anatomy/camera.ts';
import { parseDir, type Vec3 } from '../../src/anatomy/frame.ts';
import { GUIDE_DIRS, resolveGuides } from '../../src/atlas/guides.ts';
import type { Manifest } from '../../src/atlas/types.ts';
import { VISUAL_ORDER, midState, seenNeed, seenScore, type BinRef, type SeenTarget, type SurgeryKit, type VisualState } from '../../src/surgery/kit.ts';
import { mainSteps, toGuide, walk } from '../../src/surgery/logic.ts';
import { poseAt } from '../../src/surgery/motion.ts';
import type { SurgeryDef } from '../../src/surgery/types.ts';
import { tcount } from '../../src/anatomy/mesh.ts';
import type { Model } from '../scene/model.ts';
import type { Check } from './field.ts';
import type { buildField } from './field.ts';
import type { planMechanics } from './mechanics.ts';

type Field = ReturnType<typeof buildField>;
type Mech = ReturnType<typeof planMechanics>;
const V = (a: ArrayLike<number>, i = 0) => new THREE.Vector3(a[i], a[i + 1], a[i + 2]);

/** Where a tissue vertex is when the flap is raised by F (0…1): the same formula as the renderer's shader. The
 *  vertex turns about the hinge (h0, axis) by its `turn` (rad) × the eased progress; the free edge leads. */
export function flapPoint(p: THREE.Vector3, flap: number, bend: number, F: number, turn: number, h0: THREE.Vector3, axis: THREE.Vector3) {
  if (!flap || F <= 0 || !turn) return p.clone();
  const x = Math.min(1, Math.max(0, (F - (1 - bend) * 0.3) / 0.7));
  return p.clone().sub(h0).applyAxisAngle(axis, turn * x * x * (3 - 2 * x)).add(h0);
}

/** A solid part of a moment: triangles in world space. */
interface Part {
  name: string;
  pos: ArrayLike<number>;
  tris: ArrayLike<number>;
}

/** A sample of a target: a point, and for surfaces its area (cm²) and normal. */
interface Sample {
  p: THREE.Vector3;
  a: number;
  n: THREE.Vector3 | null;
}

interface Target extends Omit<SeenTarget, 'probe'> {
  samples: Sample[];
  /** kit parts that ARE the target (excluded from what can hide it; a surface behind its own front is skipped) */
  own: string[];
  probe: { mesh: string } | { pos: ArrayLike<number>; tris: ArrayLike<number> } | { pts: Vec3[] };
}

export interface Score {
  key: string;
  what: string;
  kind: 'action' | 'orientation';
  shape: 'surface' | 'curve';
  seen: number;
  size: number;
  score: number;
}

/** Area samples of a triangle soup (≤ n, each standing for the area of the triangles it represents). */
function surfaceSamples(pos: ArrayLike<number>, tris: ArrayLike<number>, n = 90): Sample[] {
  const T = tris.length / 3;
  const k = Math.max(1, Math.floor(T / n));
  const out: Sample[] = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let t = 0; t < T; t += k) {
    let area = 0;
    // the area this sample stands for: its own block of k triangles
    for (let u = t; u < Math.min(T, t + k); u++) {
      a.fromArray(pos as number[], 3 * tris[3 * u]);
      b.fromArray(pos as number[], 3 * tris[3 * u + 1]);
      c.fromArray(pos as number[], 3 * tris[3 * u + 2]);
      area += new THREE.Triangle(a, b, c).getArea();
    }
    a.fromArray(pos as number[], 3 * tris[3 * t]);
    b.fromArray(pos as number[], 3 * tris[3 * t + 1]);
    c.fromArray(pos as number[], 3 * tris[3 * t + 2]);
    const tri = new THREE.Triangle(a.clone(), b.clone(), c.clone());
    out.push({ p: tri.getMidpoint(new THREE.Vector3()), a: area, n: tri.getNormal(new THREE.Vector3()) });
  }
  return out;
}

/** `shellTris`: the tissue shell as drawn (outer layer 0…N-1, inner layer N…2N-1, walls along the cut). */
export function checkVisibility(m: Model, d: SurgeryDef, f: Field, mech: Mech, reflect: { turn: ArrayLike<number>; hinge: [THREE.Vector3, THREE.Vector3] }, shellTris: ArrayLike<number>, gumKeep: ArrayLike<number>, store: (type: 'f32' | 'u32', data: ArrayLike<number>) => BinRef) {
  const checks: Check[] = [];
  const manifest = { structures: m.structures, landmarks: m.landmarks } as unknown as Manifest;
  const guide = resolveGuides(manifest, [toGuide(d)])[0];
  const states = walk(d).states;
  const steps = mainSteps(d);
  const centres = m.toothCentres();
  const byFdi = new Map(m.structures.filter((s) => s.fdi).map((s) => [s.fdi!, s.id]));
  const lowerTeeth = m.structures.filter((s) => s.fdi && Math.floor(s.fdi / 10) >= 3 && s.id !== f.toothId).map((s) => s.id);

  const geoArrays = (g: THREE.BufferGeometry, mtx?: THREE.Matrix4) => {
    const p = g.getAttribute('position');
    const pos = new Float32Array(p.count * 3);
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      if (mtx) v.applyMatrix4(mtx);
      v.toArray(pos, 3 * i);
    }
    const ix = g.getIndex();
    return { pos, tris: ix ? Uint32Array.from(ix.array as ArrayLike<number>) : Uint32Array.from({ length: p.count }, (_, i) => i) };
  };
  const meshOf = (id: string) => geoArrays(m.geometries.get(id)!);
  const thin = <T,>(pts: T[], n = 40) => pts.filter((_, k) => k % Math.max(1, Math.floor(pts.length / n)) === 0);
  const piece = (which: 'crown' | 'roots', vs: VisualState) => {
    const mo = which === 'crown' ? mech.crown : mech.roots;
    const s = which === 'crown' ? vs.crownOut : vs.rootsOut;
    return mo ? poseAt(mo, mo.pivot, s) : new THREE.Matrix4();
  };
  // the crown/roots pieces: the tooth's triangles on each side of the section plane
  const pieceArrays = (which: 'crown' | 'roots', vs: VisualState) => {
    const g = which === 'crown' ? mech.crownG : mech.rootsG;
    return geoArrays(g, piece(which, vs));
  };

  // ---- the solid world of a moment (what the renderer draws opaque in that state)
  const mandRest: number[] = [];
  const roiSet = new Set(f.roiTris);
  for (let t = 0; t < tcount(f.mand); t++) if (!roiSet.has(t)) mandRest.push(f.mand.tris[3 * t], f.mand.tris[3 * t + 1], f.mand.tris[3 * t + 2]);
  // the model's own gum outside the operated field (drawn solid in the app)
  const gumPos = m.geometries.get('gingiva')!.getAttribute('position').array as ArrayLike<number>;
  const teethParts: Part[] = lowerTeeth.map((id) => ({ name: id, ...meshOf(id) }));
  // the tissue shell as drawn — both layers and the cut walls (a raised flap is a thick slab)
  const NT = f.inFlapT.length;
  const shellFlap: number[] = [], shellRest: number[] = [], outerFlap: number[] = [];
  for (let t = 0; t < shellTris.length / 3; t++) {
    const tri = [shellTris[3 * t], shellTris[3 * t + 1], shellTris[3 * t + 2]];
    const flap = tri.every((v) => f.inFlapT[v % NT]);
    (flap ? shellFlap : shellRest).push(...tri);
    if (flap && tri.every((v) => v < NT)) outerFlap.push(...tri);
  }
  const h0 = reflect.hinge[0], axis = reflect.hinge[1].clone().sub(h0).normalize();
  const tissueAt = (F: number) => {
    const tp = new Float32Array(2 * NT * 3);
    for (let i = 0; i < 2 * NT; i++) {
      const v = i % NT;
      flapPoint(V(i < NT ? f.outer : f.inner, 3 * v), f.inFlapT[v], f.bend[v], F, reflect.turn[v], h0, axis).toArray(tp, 3 * i);
    }
    return { pos: tp, flapT: shellFlap, restT: shellRest, outerFlapT: outerFlap };
  };
  const windowTris: number[] = [];
  for (let t = 0; t < tcount(f.patch); t++) if (mech.removed[t]) windowTris.push(f.patch.tris[3 * t], f.patch.tris[3 * t + 1], f.patch.tris[3 * t + 2]);
  // the structures a step highlights (its colour groups: nerves …) are drawn solid in the app
  const handled = new Set(['mandible', 'gingiva', f.toothId, ...lowerTeeth]);
  const highlightParts = (i: number): Part[] => {
    const ids = new Set(guide.steps[i].groups.flatMap((g) => g.ids).filter((id) => !handled.has(id) && m.geometries.has(id)));
    return [...ids].map((id) => ({ name: id, ...meshOf(id) }));
  };
  let stepNow = 0;
  const partsAt = (vs: VisualState): Part[] => {
    const hl = highlightParts(stepNow);
    if (vs.solid < 0.5) return [...teethParts, ...hl]; // see-through jaw: only the teeth (and highlights) are solid
    const out: Part[] = [{ name: 'mandible', pos: f.mand.pos, tris: mandRest }, { name: 'gingiva', pos: gumPos, tris: gumKeep }, ...teethParts, ...hl];
    const bone: number[] = [], window: number[] = [];
    for (let t = 0; t < tcount(f.patch); t++) {
      const tri = [f.patch.tris[3 * t], f.patch.tris[3 * t + 1], f.patch.tris[3 * t + 2]];
      if (!mech.removed[t]) bone.push(...tri);
      else if (mech.removeAt[t] >= vs.bone) window.push(...tri);
    }
    out.push({ name: 'bone', pos: f.patch.pos, tris: bone }, { name: 'window', pos: f.patch.pos, tris: window });
    const ts = tissueAt(vs.flap);
    out.push({ name: 'flap', pos: ts.pos, tris: ts.flapT }, { name: 'tissue', pos: ts.pos, tris: ts.restT });
    if (vs.crownOut < 0.999) out.push({ name: 'crown', ...(vs.cut > 0 ? pieceArrays('crown', vs) : meshOf(f.toothId)) });
    if (vs.rootsOut < 0.999 && vs.cut > 0) out.push({ name: 'roots', ...pieceArrays('roots', vs) });
    return out;
  };

  // ---- the targets of a step
  const curve = (pts: THREE.Vector3[]): Pick<Target, 'shape' | 'samples' | 'probe'> => ({
    shape: 'curve',
    samples: pts.map((p) => ({ p, a: 1, n: null })),
    probe: { pts: pts.map((p) => p.toArray().map((x) => +x.toFixed(4)) as Vec3) },
  });
  const surface = (arrs: { pos: ArrayLike<number>; tris: ArrayLike<number> }, meshId?: string): Pick<Target, 'shape' | 'samples' | 'probe'> => ({
    shape: 'surface',
    samples: surfaceSamples(arrs.pos, arrs.tris),
    probe: meshId ? { mesh: meshId } : arrs,
  });
  /** Where the section meets the tooth's surface, on the side the bur reaches (through the bone window). */
  const cutLine = () => {
    const p = m.geometries.get(f.toothId)!.getAttribute('position');
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(mech.section.normal, mech.section.point);
    const win: THREE.Vector3[] = [];
    for (let k = 0; k < windowTris.length; k += 3) win.push(V(f.patch.pos, 3 * windowTris[k]));
    const all: THREE.Vector3[] = [];
    for (let i = 0; i < p.count; i++) {
      const v = new THREE.Vector3().fromBufferAttribute(p, i);
      if (Math.abs(plane.distanceToPoint(v)) < 0.06) all.push(v);
    }
    const reach = all.filter((v) => win.some((w) => w.distanceTo(v) < 0.3));
    return thin(reach.length >= 6 ? reach : all);
  };
  const targetsFor = (prev: VisualState, next: VisualState): Target[] => {
    const out: Target[] = [];
    const add = (key: string, what: string, at: VisualState, geo: Pick<Target, 'shape' | 'samples' | 'probe'>, own: string[], hide: string[]) => out.push({ key, what, kind: 'action', at, own, hide, ...geo });
    for (const [k] of VISUAL_ORDER) {
      if ((prev[k] ?? 0) === (next[k] ?? 0) || k === 'solid') continue;
      const at = midState(prev, next, k);
      if (k === 'needle' && mech.needle) {
        // what is seen: the syringe (barrel → entry point) and the needle as far as it has gone in
        const n = mech.needle;
        const pts = Array.from({ length: 10 }, (_, j) => n.barrel.clone().lerp(n.entry, j / 9));
        for (let j = 1; j <= 8; j++) pts.push(n.entry.clone().lerp(n.tip, (j / 8) * at.needle));
        add('needle', 'syringe and needle going in', at, curve(pts), [], ['needle']);
      }
      if (k === 'numb') {
        // the teeth the step shows going numb: the lower quadrant on the operated side (38 is the impacted tooth)
        const q = Math.floor((f.toothId ? d.field!.tooth : 38) / 10);
        const fdis = [1, 2, 3, 4, 5, 6, 7].map((n) => q * 10 + n).filter((fd) => byFdi.has(fd));
        const ids = fdis.map((fd) => byFdi.get(fd)!);
        const arrs = ids.map(meshOf);
        // one probe for all of them
        const pos = new Float32Array(arrs.reduce((acc, a) => acc + a.pos.length, 0));
        const tris: number[] = [];
        let off = 0;
        for (const a of arrs) {
          pos.set(a.pos, off * 3);
          for (const t of a.tris) tris.push(t + off);
          off += a.pos.length / 3;
        }
        add('numb', `the teeth going numb (${fdis[0]}–${fdis[fdis.length - 1]})`, at, surface({ pos, tris }), ids, fdis.map((fd) => `tooth:${fd}`));
      }
      if (k === 'incision') add('incision', 'the incision being cut', at, curve(thin(f.incisionPoints)), [], ['incision']);
      if (k === 'flap') {
        const ts = tissueAt(at.flap);
        add('flap', 'the flap lifting', at, surface({ pos: ts.pos, tris: ts.outerFlapT }), ['flap'], ['flap']);
      }
      if (k === 'bone') add('window', 'bone being removed over 38', at, surface({ pos: f.patch.pos, tris: windowTris }), ['window'], ['window', 'bur']);
      if (k === 'cut') add('cut', 'the cut line on the tooth (where the bur works)', at, curve(cutLine()), [], ['bur']);
      // a piece is judged as it comes out (70% of its way): at the start it is still in its socket
      const out70 = (key: 'crownOut' | 'rootsOut') => ({ ...at, [key]: prev[key] + (next[key] - prev[key]) * 0.7 });
      if (k === 'crownOut') add('crown', 'the crown coming out', out70('crownOut'), surface(pieceArrays('crown', out70('crownOut'))), ['crown'], ['crown']);
      if (k === 'rootsOut') add('roots', 'the roots coming out', out70('rootsOut'), surface(pieceArrays('roots', out70('rootsOut'))), ['roots'], ['roots']);
      if (k === 'sutures') add('sutures', 'the sutures', at, curve(thin(f.incisionPoints)), [], ['sutures']);
    }
    if (!out.length) {
      // nothing moves (assessing, cleaning the socket): the tooth or its socket is the subject
      if (next.crownOut >= 0.999) add('socket', 'the empty socket', next, surface({ pos: f.patch.pos, tris: windowTris }), ['window'], ['window']);
      else add('tooth', 'the tooth (38)', next, surface(meshOf(f.toothId), f.toothId), ['crown'], ['crown']);
    }
    const id37 = byFdi.get(37)!;
    out.push({ key: 'orient', what: 'orientation: 37', kind: 'orientation', at: next, own: [id37], hide: ['tooth:37'], ...surface(meshOf(id37), id37) });
    return out;
  };

  // per moment (state): one BVH of what could hide a target, and one of the target itself
  const cache = new Map<string, { parts: Part[]; bvh: Map<string, MeshBVH | null> }>();
  const merged = (parts: Part[]) => {
    let nv = 0, nt = 0;
    for (const p of parts) {
      nv += p.pos.length;
      nt += p.tris.length;
    }
    if (!nt) return null;
    const pos = new Float32Array(nv), tris = new Uint32Array(nt);
    let o = 0, k = 0;
    for (const p of parts) {
      pos.set(p.pos as ArrayLike<number>, o);
      for (let i = 0; i < p.tris.length; i++) tris[k++] = p.tris[i] + o / 3;
      o += p.pos.length;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setIndex(new THREE.BufferAttribute(tris, 1));
    return new MeshBVH(g);
  };
  const worldFor = (t: Target) => {
    const sk = stepNow + JSON.stringify(t.at);
    if (!cache.has(sk)) cache.set(sk, { parts: partsAt(t.at as VisualState), bvh: new Map() });
    const w = cache.get(sk)!;
    const ok = t.own.join('+');
    if (!w.bvh.has('not:' + ok)) {
      w.bvh.set('not:' + ok, merged(w.parts.filter((p) => !t.own.includes(p.name))));
      w.bvh.set('own:' + ok, merged(w.parts.filter((p) => t.own.includes(p.name))));
    }
    return { others: w.bvh.get('not:' + ok)!, own: w.bvh.get('own:' + ok)! };
  };

  /** The score of every target from one view in one layout. */
  const measure = (view: View, layout: Layout, targets: Target[]): Score[] => {
    const pose = viewPose(view, layout);
    const cam = makeCamera(pose, layout);
    const eye = new THREE.Vector3(...pose.position);
    const fw = layout.width - layout.covered.left - layout.covered.right, fh = layout.height - layout.covered.top - layout.covered.bottom;
    const fpx = layout.height / 2 / Math.tan(THREE.MathUtils.degToRad(FOV / 2)); // px per unit at distance 1
    return targets.map((t) => {
      const w = worldFor(t);
      let num = 0, den = 0, x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const s of t.samples) {
        const dir = s.p.clone().sub(eye);
        const dist = dir.length();
        dir.normalize();
        const ray = new THREE.Ray(eye, dir);
        // a surface behind its own front is not a separate part of the picture
        if (t.shape === 'surface') {
          const mine = w.own?.raycastFirst(ray, THREE.DoubleSide);
          if (mine && mine.distance < dist - 0.02) continue;
        }
        const a = t.shape === 'surface' ? s.a * Math.abs(s.n!.dot(dir)) * (fpx / dist) ** 2 : 1;
        den += a;
        const pr = project([s.p.x, s.p.y, s.p.z], cam, layout);
        if (!pr.free) continue;
        const hit = w.others?.raycastFirst(ray, THREE.DoubleSide);
        if (hit && hit.distance < dist - 0.02) continue;
        num += a;
        x0 = Math.min(x0, pr.x);
        x1 = Math.max(x1, pr.x);
        y0 = Math.min(y0, pr.y);
        y1 = Math.max(y1, pr.y);
      }
      const seen = den > 0 ? num / den : 0;
      const size = t.shape === 'surface' ? Math.sqrt(num / (fw * fh)) : num > 1 ? Math.hypot(x1 - x0, y1 - y0) / Math.hypot(fw, fh) : 0;
      return { key: t.key, what: t.what, kind: t.kind, shape: t.shape, seen, size, score: seenScore(t.kind, t.shape, seen, size) };
    });
  };

  // ---- the camera search
  const DIRS: THREE.Vector3[] = [];
  for (let k = 0; k < 160; k++) {
    const y = 1 - (k / 159) * 2, r = Math.sqrt(1 - y * y), th = k * 2.399963;
    if (y > -0.3) DIRS.push(new THREE.Vector3(Math.cos(th) * r, y, Math.sin(th) * r));
  }
  const MULT = [0.8, 1.0, 1.3, 1.7, 2.2, 2.9];
  const authored = (i: number) => {
    const gs = guide.steps[i];
    return new THREE.Vector3(...((gs.look ? parseDir(gs.look, centres) : null) ?? GUIDE_DIRS[gs.view])).normalize();
  };

  // a camera cannot stand inside (or within 3 mm of) bone or a tooth
  const solidBvh = ['mandible', ...lowerTeeth, f.toothId].map((id) => ({ id, bvh: m.bvh(id), box: m.geometries.get(id)!.boundingBox!.clone().expandByScalar(0.3) }));
  const insideTests = new Map(solidBvh.map((x) => [x.id, (p: THREE.Vector3) => x.bvh.raycast(new THREE.Ray(p, new THREE.Vector3(0.31, 0.83, 0.47).normalize()), THREE.DoubleSide).length % 2 === 1]));
  const eyeFree = (view: View, layout: Layout) => {
    const e = new THREE.Vector3(...viewPose(view, layout).position);
    return solidBvh.every((x) => !x.box.containsPoint(e) || (!insideTests.get(x.id)!(e) && x.bvh.closestPointToPoint(e, {} as never, 0, 0.3) === null));
  };
  const views: NonNullable<SurgeryKit['views']> = [];
  const prevDir: Record<string, THREE.Vector3 | null> = { phone: null, desktop: null };
  for (let i = 0; i < steps.length; i++) {
    stepNow = i;
    const prev = d.visual!(states[i]);
    const next = d.visual!(states[i + 1]);
    const targets = targetsFor(prev, next);
    // aim at what the step operates on
    const box = new THREE.Box3();
    for (const t of targets) if (t.kind === 'action') for (const s of t.samples) box.expandByPoint(s.p);
    const centre = box.getCenter(new THREE.Vector3());
    const base = Math.max(0.3, box.getSize(new THREE.Vector3()).length() / 2);
    const o37 = new THREE.Box3().setFromPoints(targets.find((t) => t.kind === 'orientation')!.samples.map((s) => s.p)).getCenter(new THREE.Vector3());
    const centresTried = [centre, centre.clone().lerp(o37, 0.25), centre.clone().lerp(o37, 0.45)];
    const want = authored(i);
    const chosen: Partial<Record<'phone' | 'desktop', View>> = {};
    const altOf: Partial<Record<'phone' | 'desktop', View[]>> = {};
    for (const layout of LAYOUTS) {
      const name = layout.name as 'phone' | 'desktop';
      let best: { view: View; value: number; scores: Score[] } | null = null;
      const ranked: { view: View; value: number }[] = [];
      for (const c0 of centresTried)
        for (const dir of DIRS)
          for (let r = 0; r < MULT.length; r++) {
            const view: View = { centre: c0.toArray() as Vec3, dir: dir.toArray() as Vec3, radius: base * MULT[r] };
            if (!eyeFree(view, layout)) continue;
            const scores = measure(view, layout, targets);
            const worst = Math.min(...scores.map((s) => s.score));
            // passing first (preferences never buy a failing score); among passing views prefer the authored
            // direction, no jump from the last step's view, and closer
            const pref = 0.12 * dir.dot(want) + (prevDir[name] ? 0.08 * dir.dot(prevDir[name]!) : 0) - 0.03 * r;
            const value = worst >= 1 ? Math.min(worst, 1.25) + pref : worst - 10 + 0.001 * pref;
            ranked.push({ view, value });
            if (!best || value > best.value) best = { view, value, scores };
          }
      const b = best!;
      // runner-up cameras, clearly different from each other (the exact measurement in the app picks among them)
      ranked.sort((x, y) => y.value - x.value);
      const alts: View[] = [];
      for (const r2 of ranked) {
        if (alts.length >= 6) break;
        const d2 = new THREE.Vector3(...r2.view.dir);
        if ([b.view, ...alts].some((a2) => d2.angleTo(new THREE.Vector3(...a2.dir)) < THREE.MathUtils.degToRad(18) && Math.abs(a2.radius - r2.view.radius) < 0.25 * a2.radius)) continue;
        alts.push({ centre: r2.view.centre.map((x) => +x.toFixed(4)) as Vec3, dir: r2.view.dir.map((x) => +x.toFixed(3)) as Vec3, radius: +r2.view.radius.toFixed(3) });
      }
      altOf[name] = alts;
      chosen[name] = { centre: b.view.centre.map((x) => +x.toFixed(4)) as Vec3, dir: b.view.dir.map((x) => +x.toFixed(3)) as Vec3, radius: +b.view.radius.toFixed(3) };
      prevDir[name] = new THREE.Vector3(...b.view.dir);
      checks.push({ layer: 'visibility', what: `step ${i + 1} "${steps[i].scene.title}" (${name}): camera stands outside bone and teeth (≥ 3 mm)`, ok: eyeFree(chosen[name]!, layout) });
      for (const s of b.scores) {
        const need = seenNeed(s.kind, s.shape);
        checks.push({
          layer: 'visibility',
          what: `step ${i + 1} "${steps[i].scene.title}" (${name}): ${s.what} — seen ${Math.round(s.seen * 100)}%, size ${Math.round(s.size * 100)}%`,
          ok: s.score >= 1,
          value: s.score,
          unit: `score (need ≥ 1: seen ≥ ${need.seen * 100}%, size ≥ ${need.size * 100}% ${s.shape === 'surface' ? '√area' : 'length'})`,
        });
      }
    }
    views.push({
      phone: chosen.phone!,
      desktop: chosen.desktop!,
      alt: { phone: altOf.phone ?? [], desktop: altOf.desktop ?? [] },
      targets: targets.map(({ key, what, kind, shape, at, hide, probe }) => ({
        key,
        what,
        kind,
        shape,
        at,
        hide,
        probe: 'pos' in probe ? { pos: store('f32', probe.pos), tris: store('u32', probe.tris) } : probe,
      })),
    });
  }
  return { checks, views };
}

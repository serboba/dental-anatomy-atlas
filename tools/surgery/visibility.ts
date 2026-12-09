// Visibility: in every step, what is being operated on (and the teeth that orient the viewer) must be on screen,
// outside the step card, and not hidden behind something solid — on desktop and on a phone. Uses the app's own
// camera model (src/anatomy/camera.ts) and the solid geometry of that step's state (bone with its window, the
// teeth, the soft tissue with the flap where it is, the tooth pieces where they are).
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { LAYOUTS, frameBox, makeCamera, project, type Layout } from '../../src/anatomy/camera.ts';
import { parseDir, type Vec3 } from '../../src/anatomy/frame.ts';
import { GUIDE_DIRS, resolveGuides } from '../../src/atlas/guides.ts';
import type { Manifest } from '../../src/atlas/types.ts';
import type { VisualState } from '../../src/surgery/kit.ts';
import { mainSteps, toGuide, walk } from '../../src/surgery/logic.ts';
import { poseAt } from '../../src/surgery/motion.ts';
import type { SurgeryDef } from '../../src/surgery/types.ts';
import { tcount } from '../../src/anatomy/mesh.ts';
import type { Model } from '../scene/model.ts';
import type { Check } from './field.ts';
import type { buildField } from './field.ts';
import type { planMechanics } from './mechanics.ts';
import { geometryOf } from './mechanics.ts';

type Field = ReturnType<typeof buildField>;
type Mech = ReturnType<typeof planMechanics>;
const V = (a: ArrayLike<number>, i = 0) => new THREE.Vector3(a[i], a[i + 1], a[i + 2]);

/** Where the flap's vertices are at flap progress F (the same formula as the shader in SurgeryLayer). */
export function flapPoint(p: THREE.Vector3, flap: number, bend: number, F: number, h0: THREE.Vector3, axis: THREE.Vector3, angleDeg: number, pull: THREE.Vector3) {
  if (!flap || F <= 0) return p.clone();
  const x = Math.min(1, Math.max(0, (F - (1 - bend) * 0.3) / 0.7));
  const amt = x * x * (3 - 2 * x);
  const a = THREE.MathUtils.degToRad(angleDeg) * amt * bend;
  return p.clone().sub(h0).applyAxisAngle(axis, a).add(h0).addScaledVector(pull, amt * bend);
}

export interface StepView {
  step: number;
  title: string;
  layout: string;
  camera: { position: Vec3; target: Vec3 };
  results: { what: string; visible: number; need: number }[];
}

export function checkVisibility(m: Model, d: SurgeryDef, f: Field, mech: Mech, flapCfg: { hinge: [THREE.Vector3, THREE.Vector3]; angle: number; pull: THREE.Vector3 }) {
  const checks: Check[] = [];
  const views: StepView[] = [];
  const manifest = { structures: m.structures, landmarks: m.landmarks } as unknown as Manifest;
  const guide = resolveGuides(manifest, [toGuide(d)])[0];
  const states = walk(d).states.slice(1);
  const steps = mainSteps(d);
  const centres = m.toothCentres();
  const byFdi = new Map(m.structures.filter((s) => s.fdi).map((s) => [s.fdi!, s.id]));
  const lowerTeeth = m.structures.filter((s) => s.fdi && Math.floor(s.fdi / 10) >= 3 && s.id !== f.toothId).map((s) => s.id);
  const h0 = flapCfg.hinge[0], axis = flapCfg.hinge[1].clone().sub(h0).normalize();

  const sampleOf = (id: string, n = 60) => {
    const p = m.geometries.get(id)!.getAttribute('position');
    const step = Math.max(1, Math.floor(p.count / n));
    const out: THREE.Vector3[] = [];
    for (let i = 0; i < p.count; i += step) out.push(new THREE.Vector3().fromBufferAttribute(p, i));
    return out;
  };
  const toothPts = (piece: 'crown' | 'roots' | 'whole', vs: VisualState) => {
    const g = piece === 'crown' ? mech.crownG : piece === 'roots' ? mech.rootsG : m.geometries.get(f.toothId)!;
    const mo = piece === 'crown' ? mech.crown : piece === 'roots' ? mech.roots : null;
    const s = piece === 'crown' ? vs.crownOut : piece === 'roots' ? vs.rootsOut : 0;
    const mtx = mo ? poseAt(mo, mo.pivot, s) : new THREE.Matrix4();
    const p = g.getAttribute('position');
    const ix = g.getIndex();
    const used = ix ? [...new Set(Array.from(ix.array as ArrayLike<number>))] : [...Array(p.count).keys()];
    return used.filter((_, i) => i % 4 === 0).map((i) => new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(mtx));
  };
  const windowPts = () => {
    const out: THREE.Vector3[] = [];
    for (let t = 0; t < tcount(f.patch); t++) if (mech.removed[t] && t % 2 === 0) out.push(V(f.patch.pos, 3 * f.patch.tris[3 * t]));
    return out;
  };
  const flapPts = (F: number) => {
    const out: THREE.Vector3[] = [];
    for (let i = 0; i < f.inFlapT.length; i += 3) if (f.inFlapT[i]) out.push(flapPoint(V(f.outer, 3 * i), 1, f.bend[i], F, h0, axis, flapCfg.angle, flapCfg.pull));
    return out;
  };

  /** What must be visible in a step: what it operates on (from what changes), and orientation (the teeth). */
  const targetsFor = (i: number, vs: VisualState, prev: VisualState): { what: string; pts: THREE.Vector3[]; need: number }[] => {
    const t: { what: string; pts: THREE.Vector3[]; need: number }[] = [];
    const changed = (k: keyof VisualState) => (vs[k] ?? 0) !== (prev[k] ?? 0);
    if (changed('needle') && mech.needle) {
      const n = mech.needle;
      t.push({ what: 'needle path', pts: Array.from({ length: 12 }, (_, k) => n.entry.clone().lerp(n.tip, k / 11)), need: 0.5 });
    }
    if (changed('numb')) t.push({ what: 'the teeth that go numb (left lower)', pts: [36, 37, 35].flatMap((fd) => (byFdi.has(fd) ? sampleOf(byFdi.get(fd)!, 30) : [])), need: 0.3 });
    if (changed('incision')) t.push({ what: 'incision', pts: f.incisionPoints.filter((_, k) => k % 3 === 0), need: 0.5 });
    if (changed('flap')) t.push({ what: 'raised flap and the bone it exposes', pts: [...windowPts(), ...flapPts(vs.flap).filter((_, k) => k % 3 === 0)], need: 0.35 });
    if (changed('bone')) t.push({ what: 'bone window', pts: windowPts(), need: 0.4 });
    if (changed('cut')) {
      // an impacted crown is seen through the bone window: the part of it within 2 mm of the window
      const win = windowPts();
      const exposed = toothPts('whole', vs).filter((p) => win.some((w) => w.distanceTo(p) < 0.2));
      t.push({ what: 'crown through the bone window (where the bur cuts)', pts: exposed.length ? exposed : toothPts('crown', vs), need: 0.4 });
    }
    if (changed('crownOut')) t.push({ what: 'crown leaving (half way out)', pts: toothPts('crown', { ...vs, crownOut: 0.5 }), need: 0.25 });
    if (changed('rootsOut')) t.push({ what: 'roots leaving (half way out)', pts: toothPts('roots', { ...vs, rootsOut: 0.5 }), need: 0.2 });
    if (changed('sutures')) t.push({ what: 'sutures', pts: f.incisionPoints.filter((_, k) => k % 3 === 0), need: 0.5 });
    if (!t.length) t.push({ what: 'the tooth (38)', pts: sampleOf(f.toothId, 80), need: 0.15 });
    // orientation: the neighbouring teeth must be on screen
    t.push({ what: 'orientation: 37 on screen', pts: sampleOf(byFdi.get(37)!, 40), need: 0.15 });
    void i;
    return t;
  };

  /** Opaque things in a state (solid view only; see-through context does not hide anything). */
  const occludersFor = (vs: VisualState): MeshBVH[] => {
    if (vs.solid < 0.5) return [];
    const out: MeshBVH[] = [];
    const roi = new Set(f.roiTris.map((t) => f.mand.tmap[t]));
    void roi;
    const mandRest: number[] = [];
    const roiSet = new Set(f.roiTris);
    for (let t = 0; t < tcount(f.mand); t++) if (!roiSet.has(t)) mandRest.push(f.mand.tris[3 * t], f.mand.tris[3 * t + 1], f.mand.tris[3 * t + 2]);
    out.push(new MeshBVH(geometryOf(f.mand.pos, mandRest)));
    out.push(new MeshBVH(geometryOf(f.patch.pos, f.patch.tris.filter((_, k) => !(vs.bone >= 0.999 && mech.removed[Math.floor(k / 3)])))));
    for (const id of lowerTeeth) out.push(m.bvh(id));
    // tissue (outer layer), with the flap where it is
    const tp: number[] = [];
    for (let i = 0; i < f.inFlapT.length; i++) {
      const p = flapPoint(V(f.outer, 3 * i), f.inFlapT[i], f.bend[i], vs.flap, h0, axis, flapCfg.angle, flapCfg.pull);
      tp.push(p.x, p.y, p.z);
    }
    out.push(new MeshBVH(geometryOf(tp, f.tissue.tris)));
    // the tooth pieces still in place
    if (vs.crownOut < 0.999) out.push(new MeshBVH(geometryOf(mech.crownG.getAttribute('position').array as ArrayLike<number>, Array.from(mech.crownG.getIndex()!.array as ArrayLike<number>))));
    if (vs.rootsOut < 0.999) out.push(new MeshBVH(geometryOf(mech.rootsG.getAttribute('position').array as ArrayLike<number>, Array.from(mech.rootsG.getIndex()!.array as ArrayLike<number>))));
    return out;
  };

  /** The box the app frames for a step (its frameOn groups, or all groups) — the same rule as CameraRig. */
  const boxFor = (i: number) => {
    const gs = guide.steps[i];
    const groups = gs.frameOn ? gs.frameOn.map((k) => gs.groups[k]) : gs.groups;
    const box = new THREE.Box3();
    for (const g of groups) {
      for (const id of g.ids) {
        const geo = m.geometries.get(id);
        if (geo) box.union(geo.boundingBox!);
      }
      for (const id of g.landmarks) {
        const lm = m.landmarks.find((l) => l.id === id);
        if (lm) box.expandByPoint(new THREE.Vector3(...lm.position));
      }
    }
    return box;
  };
  /** The step's camera in a layout — the same rule as the app's CameraRig. */
  const cameraFor = (i: number, layout: Layout) => {
    const gs = guide.steps[i];
    if (gs.camera) return gs.camera;
    const box = boxFor(i);
    const dir = (gs.look ? parseDir(gs.look, centres) : null) ?? GUIDE_DIRS[gs.view];
    return frameBox(box.min.toArray() as Vec3, box.max.toArray() as Vec3, dir, gs.radius ?? 4, layout);
  };

  /** Score targets from one camera: visible fraction (in the free area, unhidden) and on-screen size (px). */
  const score = (pose: { position: Vec3; target: Vec3 }, layout: Layout, targets: { what: string; pts: THREE.Vector3[]; need: number }[], occ: MeshBVH[]) => {
    const cam = makeCamera(pose, layout);
    const camPos = new THREE.Vector3(...pose.position);
    return targets.map((tg) => {
      let ok = 0;
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const p of tg.pts) {
        const pr = project([p.x, p.y, p.z], cam, layout);
        if (!pr.free) continue;
        const dir = p.clone().sub(camPos);
        const dist = dir.length();
        const ray = new THREE.Ray(camPos, dir.normalize());
        if (
          occ.some((b) => {
            const h = b.raycastFirst(ray, THREE.DoubleSide);
            return h && h.distance < dist - 0.04;
          })
        )
          continue;
        ok++;
        x0 = Math.min(x0, pr.x);
        x1 = Math.max(x1, pr.x);
        y0 = Math.min(y0, pr.y);
        y1 = Math.max(y1, pr.y);
      }
      const size = ok ? Math.max(x1 - x0, y1 - y0) : 0;
      return { what: tg.what, visible: tg.pts.length ? ok / tg.pts.length : 1, need: tg.need, size };
    });
  };
  // legible: what is operated on spans at least this many pixels (the orientation teeth a little less)
  const MIN_PX = (layout: Layout, what: string) => (what.startsWith('orientation') ? 40 : layout.name === 'phone' ? 70 : 90);
  const passes = (r: { what: string; visible: number; need: number; size: number }, layout: Layout) => r.visible >= r.need && r.size >= MIN_PX(layout, r.what);

  /** Best camera for a step: directions on a sphere × distances around the step's framing box, maximising the
   *  worst target over both layouts. */
  const suggest = (targets: { what: string; pts: THREE.Vector3[]; need: number }[], occ: MeshBVH[], box: THREE.Box3) => {
    let best: { look: Vec3; radius: number; worst: number } | null = null;
    for (let k = 0; k < 64; k++) {
      const y = 1 - (k / 63) * 2, r = Math.sqrt(1 - y * y), th = k * 2.399963;
      const dir: Vec3 = [Math.cos(th) * r, y, Math.sin(th) * r];
      if (dir[1] < -0.3) continue;
      for (const radius of [1.4, 1.8, 2.4, 3.2]) {
        let worst = Infinity;
        for (const layout of LAYOUTS) {
          const pose = frameBox(box.min.toArray() as Vec3, box.max.toArray() as Vec3, dir, radius, layout);
          for (const r2 of score(pose, layout, targets, occ)) worst = Math.min(worst, Math.min(r2.visible / r2.need, r2.size / MIN_PX(layout, r2.what)));
        }
        if (!best || worst > best.worst) best = { look: dir.map((x) => +x.toFixed(2)) as Vec3, radius, worst };
      }
    }
    return best;
  };

  let prev: VisualState = d.visual!(walk(d).states[0]);
  states.forEach((s, i) => {
    const vs = d.visual!(s);
    const occ = occludersFor(vs);
    const targets = targetsFor(i, vs, prev);
    let failed = false;
    for (const layout of LAYOUTS) {
      const pose = cameraFor(i, layout);
      const results = score(pose, layout, targets, occ);
      views.push({ step: i + 1, title: steps[i].scene.title, layout: layout.name, camera: pose, results });
      for (const r of results) {
        const ok = passes(r, layout);
        failed ||= !ok;
        checks.push({ layer: 'visibility', what: `step ${i + 1} "${steps[i].scene.title}" (${layout.name}): ${r.what} — ${Math.round(r.size)} px on screen`, ok, value: r.visible * 100, unit: `% visible (need ${Math.round(r.need * 100)}%, ≥ ${MIN_PX(layout, r.what)} px)` });
      }
    }
    if (failed) {
      // suggestions keep the step's framing (what the app centres on) and vary direction and distance
      const sg = suggest(targets, occ, boxFor(i));
      if (sg) checks.push({ layer: 'visibility', what: `step ${i + 1}: suggested camera — look: "${sg.look.join(',')}", radius: ${sg.radius} (worst target at ${Math.round(sg.worst * 100)}% of its requirement)`, ok: sg.worst >= 1 });
    }
    prev = vs;
  });
  return { checks, views };
}

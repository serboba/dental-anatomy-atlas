// The procedure-independent part of the visibility layer: given, for every step, what it must show (targets with
// probes) and what is solid in any visual state (parts), score targets from a camera and SEARCH each step's camera
// per screen type (see visibility.ts for the score's definition). Every procedure supplies only its parts and
// targets (visibility.ts: the flap surgery; extraction.ts: a simple extraction).
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { FOV, LAYOUTS, MIN_DISTANCE_SURGERY, fitDistance, makeCamera, project, viewPose, type Layout, type View } from '../../src/anatomy/camera.ts';
import { parseDir, type Vec3 } from '../../src/anatomy/frame.ts';
import { GUIDE_DIRS, resolveGuides } from '../../src/atlas/guides.ts';
import type { Manifest } from '../../src/atlas/types.ts';
import { seenNeed, seenScore, type BinRef, type SeenTarget, type SurgeryKit, type VisualState } from '../../src/surgery/kit.ts';
import { mainSteps, toGuide, walk } from '../../src/surgery/logic.ts';
import type { SurgeryDef } from '../../src/surgery/types.ts';
import type { Model } from '../scene/model.ts';
import type { Check } from './field.ts';

/** A solid part of a moment: triangles in world space. */
export interface Part {
  name: string;
  pos: ArrayLike<number>;
  tris: ArrayLike<number>;
}

/** A sample of a target: a point, and for surfaces its area (cm²) and normal. */
export interface Sample {
  p: THREE.Vector3;
  a: number;
  n: THREE.Vector3 | null;
}

export interface Target extends Omit<SeenTarget, 'probe'> {
  samples: Sample[];
  /** parts that ARE the target (excluded from what can hide it; a surface behind its own front is skipped) */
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
export function surfaceSamples(pos: ArrayLike<number>, tris: ArrayLike<number>, n = 90): Sample[] {
  const T = tris.length / 3;
  const k = Math.max(1, Math.floor(T / n));
  const out: Sample[] = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let t = 0; t < T; t += k) {
    let area = 0;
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

/** Target geometry helpers: a curve (points) or a surface (triangles, or a model structure by id). */
export function curveTarget(pts: THREE.Vector3[]): Pick<Target, 'shape' | 'samples' | 'probe'> {
  return { shape: 'curve', samples: pts.map((p) => ({ p, a: 1, n: null })), probe: { pts: pts.map((p) => p.toArray().map((x) => +x.toFixed(4)) as Vec3) } };
}
export function surfaceTarget(arrs: { pos: ArrayLike<number>; tris: ArrayLike<number> }, meshId?: string): Pick<Target, 'shape' | 'samples' | 'probe'> {
  return { shape: 'surface', samples: surfaceSamples(arrs.pos, arrs.tris), probe: meshId ? { mesh: meshId } : arrs };
}
/** World-space arrays of a geometry (optionally moved by a matrix). */
export function geoArrays(g: THREE.BufferGeometry, mtx?: THREE.Matrix4) {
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
}

export interface PlanViews {
  /** what step i must show, moving from visual state prev to next */
  targetsFor: (i: number, prev: VisualState, next: VisualState) => Target[];
  /** what is solid (opaque in the app) in a visual state during step i */
  partsAt: (vs: VisualState, i: number) => Part[];
  /** a camera never stands inside (or within 3 mm of) these structures */
  solidIds: string[];
  /** optional: directions a camera may look from (e.g. only from in front of the face for an upper-jaw procedure) */
  dirOk?: (dir: THREE.Vector3) => boolean;
  /** never closer than a sphere of this radius (cm) filling the picture */
  minRadius?: number | ((step: number) => number);
  /** how far up from below the camera may look (upper jaw: from the open mouth); share of the way straight up. Default 0.3 */
  fromBelow?: number;
  /** directions tried, evenly over the sphere (default 160) */
  tries?: number;
  store: (type: 'f32' | 'u32', data: ArrayLike<number>) => BinRef;
}

/** the guide as the app resolves it (colour groups per step) */
export function resolvedGuide(m: Model, d: SurgeryDef) {
  const manifest = { structures: m.structures, landmarks: m.landmarks } as unknown as Manifest;
  return resolveGuides(manifest, [toGuide(d)])[0];
}

export function planViews(m: Model, d: SurgeryDef, { targetsFor, partsAt, solidIds, dirOk, minRadius = 0, fromBelow = 0.3, tries = 160, store }: PlanViews) {
  const checks: Check[] = [];
  const guide = resolvedGuide(m, d);
  const states = walk(d).states;
  const steps = mainSteps(d);
  const centres = m.toothCentres();
  let stepNow = 0;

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
    if (!cache.has(sk)) cache.set(sk, { parts: partsAt(t.at as VisualState, stepNow), bvh: new Map() });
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
        // a one-sided surface seen from behind is not seen
        if (t.oneSided && s.n!.dot(dir) > 0) continue;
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
  for (let k = 0; k < tries; k++) {
    const y = 1 - (k / (tries - 1)) * 2, r = Math.sqrt(1 - y * y), th = k * 2.399963;
    if (y > -fromBelow) DIRS.push(new THREE.Vector3(Math.cos(th) * r, y, Math.sin(th) * r));
  }
  const PASS = 1.15;
  const MULT = tries > 160 ? [0.5, 0.55, 0.6, 0.67, 0.74, 0.82, 0.9, 1.0, 1.15, 1.35, 1.6, 1.9, 2.3, 2.8] : [0.5, 0.6, 0.8, 1.0, 1.3, 1.7, 2.2, 2.9];
  const authored = (i: number) => {
    const gs = guide.steps[i];
    return new THREE.Vector3(...((gs.look ? parseDir(gs.look, centres) : null) ?? GUIDE_DIRS[gs.view])).normalize();
  };

  // a camera cannot stand inside (or within 3 mm of) bone or a tooth
  const solidBvh = solidIds.map((id) => ({ id, bvh: m.bvh(id), box: m.geometries.get(id)!.boundingBox!.clone().expandByScalar(0.3) }));
  const insideTests = new Map(solidBvh.map((x) => [x.id, (p: THREE.Vector3) => x.bvh.raycast(new THREE.Ray(p, new THREE.Vector3(0.31, 0.83, 0.47).normalize()), THREE.DoubleSide).length % 2 === 1]));
  const eyeFree = (view: View, layout: Layout) => {
    const e = new THREE.Vector3(...viewPose(view, layout).position);
    return solidBvh.every((x) => !x.box.containsPoint(e) || (!insideTests.get(x.id)!(e) && x.bvh.closestPointToPoint(e, {} as never, 0, 0.3) === null));
  };
  const views: NonNullable<SurgeryKit['views']> = [];
  const prevDir: Record<string, THREE.Vector3 | null> = { phone: null, desktop: null };
  for (let i = 0; i < steps.length; i++) {
    stepNow = i;
    const targets = targetsFor(i, d.visual!(states[i]), d.visual!(states[i + 1]));
    // aim at what the step operates on
    const box = new THREE.Box3();
    for (const t of targets) if (t.kind === 'action') for (const s of t.samples) box.expandByPoint(s.p);
    const centre = box.getCenter(new THREE.Vector3());
    const base = Math.max(0.2, box.getSize(new THREE.Vector3()).length() / 2);
    // (a step may have no orientation target, e.g. under a rubber dam the neighbours are covered)
    const orient = targets.find((t) => t.kind === 'orientation');
    const o37 = orient ? new THREE.Box3().setFromPoints(orient.samples.map((s) => s.p)).getCenter(new THREE.Vector3()) : null;
    const centresTried = o37 ? [centre, centre.clone().lerp(o37, 0.25), centre.clone().lerp(o37, 0.45)] : [centre];
    const want = authored(i);
    const chosen: Partial<Record<'phone' | 'desktop', View>> = {};
    const altOf: Partial<Record<'phone' | 'desktop', View[]>> = {};
    for (const layout of LAYOUTS) {
      const name = layout.name as 'phone' | 'desktop';
      let best: { view: View; value: number; scores: Score[] } | null = null;
      const ranked: { view: View; value: number }[] = [];
      for (const [off, c0] of centresTried.entries())
        for (const dir of DIRS.filter((x) => !dirOk || dirOk(x)))
          for (let r = 0; r < MULT.length; r++) {
            const view: View = { centre: c0.toArray() as Vec3, dir: dir.toArray() as Vec3, radius: base * MULT[r] };
            if (view.radius < (typeof minRadius === 'function' ? minRadius(i) : minRadius) || fitDistance(view.radius, layout) < MIN_DISTANCE_SURGERY || !eyeFree(view, layout)) continue;
            const scores = measure(view, layout, targets);
            const worst = Math.min(...scores.map((s) => s.score));
            // passing first (preferences never buy a failing score); among passing views prefer the authored
            // direction, no jump from the last step's view, and closer
            const pref = 0.12 * dir.dot(want) + (prevDir[name] ? 0.08 * dir.dot(prevDir[name]!) : 0) - 0.03 * (r - 1) - 0.1 * off;
            // passing with a margin (the fast model reads small targets ~15 % larger than the renderer does)
            const value = worst >= PASS ? Math.min(worst, 1.4) + pref : worst - 10 + 0.001 * pref;
            ranked.push({ view, value });
            if (!best || value > best.value) best = { view, value, scores };
          }
      if (!best) throw new Error(`step ${i + 1} (${name}): no camera fits (size of what must be seen: ${base.toFixed(2)} cm)`);
      const b = best as { view: View; value: number; scores: Score[] };
      // runner-up cameras, clearly different from each other (the exact measurement in the app picks among them)
      ranked.sort((x, y) => y.value - x.value);
      const alts: View[] = [];
      for (const r2 of ranked) {
        if (alts.length >= 8) break;
        const d2 = new THREE.Vector3(...r2.view.dir);
        if ([b.view, ...alts].some((a2) => d2.angleTo(new THREE.Vector3(...a2.dir)) < THREE.MathUtils.degToRad(22) && Math.abs(a2.radius - r2.view.radius) < 0.25 * a2.radius)) continue;
        alts.push({ centre: r2.view.centre.map((x) => +x.toFixed(4)) as Vec3, dir: r2.view.dir.map((x) => +x.toFixed(3)) as Vec3, radius: +r2.view.radius.toFixed(3) });
      }
      // and always: the best view from straight above and the best near the authored direction (labels and the
      // interface, which only the exact measurement sees, often favour one of them)
      for (const near of [new THREE.Vector3(0, 1, 0), want]) {
        const r2 = ranked.find((x) => new THREE.Vector3(...x.view.dir).angleTo(near) < THREE.MathUtils.degToRad(25));
        if (!r2 || [b.view, ...alts].some((a2) => new THREE.Vector3(...r2.view.dir).angleTo(new THREE.Vector3(...a2.dir)) < THREE.MathUtils.degToRad(10))) continue;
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
      targets: targets.map(({ key, what, kind, shape, at, hide, oneSided, probe }) => ({
        key,
        what,
        kind,
        shape,
        at,
        hide,
        ...(oneSided ? { oneSided } : {}),
        probe: 'pos' in probe ? { pos: store('f32', probe.pos), tris: store('u32', probe.tris) } : probe,
      })),
    });
  }
  return { checks, views };
}

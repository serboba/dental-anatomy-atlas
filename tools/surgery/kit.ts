// Build a surgery's 3D kit (src/surgery/kit.ts): the discrete surgical field (field.ts), the planned and
// collision-checked movements (mechanics.ts), packed for the app.
//   npm run surgery -- kit <id>     → public/models/surgery/<id>.json + <id>.bin, prints every check
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import type { Vec3 } from '../../src/anatomy/frame.ts';
import { boundary, neighbours, tcount, vcount } from '../../src/anatomy/mesh.ts';
import type { BinRef, KitCheck, KitMotion, SurgeryKit } from '../../src/surgery/kit.ts';
import { walk } from '../../src/surgery/logic.ts';
import type { SurgeryDef } from '../../src/surgery/types.ts';
import { Model, ROOT } from '../scene/model.ts';
import { buildField, type Check } from './field.ts';
import { geometryOf, insideOf, planMechanics } from './mechanics.ts';
import { MeshBVH } from 'three-mesh-bvh';
import { checkVisibility } from './visibility.ts';

const r3 = (v: THREE.Vector3): Vec3 => [+v.x.toFixed(4), +v.y.toFixed(4), +v.z.toFixed(4)];

class Bin {
  parts: Buffer[] = [];
  size = 0;
  seen = new Map<string, BinRef>();
  add(type: 'f32' | 'u32', data: ArrayLike<number>): BinRef {
    const arr = type === 'f32' ? Float32Array.from(data) : Uint32Array.from(data);
    // the same data is stored once (steps often show the same thing)
    const key = type + createHash('sha1').update(Buffer.from(arr.buffer)).digest('hex');
    const had = this.seen.get(key);
    if (had) return had;
    const ref = { type, offset: this.size, length: arr.length };
    this.parts.push(Buffer.from(arr.buffer));
    this.size += arr.byteLength;
    this.seen.set(key, ref);
    return ref;
  }
}

export interface KitReport {
  kit: SurgeryKit;
  checks: KitCheck[];
}

export async function buildKit(d: SurgeryDef, model?: Model): Promise<KitReport> {
  const m = model ?? (await Model.load());
  if (d.extraction || d.restoration || d.endo || d.antrum || d.implant || d.apical || d.wisdom || d.sectioned || d.lift || d.abscess || d.closure) {
    const bin = new Bin();
    const store = (type: 'f32' | 'u32', data: ArrayLike<number>) => bin.add(type, data);
    const r = d.extraction
      ? (await import('./extraction.ts')).buildExtraction(m, d, store)
      : d.endo
        ? (await import('./endo.ts')).buildEndo(m, d, store)
        : d.antrum
          ? (await import('./antrum.ts')).buildAntrum(m, d, store)
        : d.closure
          ? (await import('./closure.ts')).buildClosure(m, d, store)
        : d.abscess
          ? (await import('./abscess.ts')).buildAbscess(m, d, store)
        : d.lift
          ? (await import('./lift.ts')).buildLift(m, d, store)
        : d.implant
          ? (await import('./implant.ts')).buildImplant(m, d, store)
        : d.apical
          ? (await import('./apical.ts')).buildApical(m, d, store)
        : d.wisdom
          ? (await import('./wisdom.ts')).buildWisdom(m, d, store)
        : d.sectioned
          ? (await import('./sectioned.ts')).buildSectioned(m, d, store)
        : (await import('./filling.ts')).buildFilling(m, d, store);
    const kit: SurgeryKit = {
      version: 2,
      id: d.id,
      bin: `${d.id}.bin`,
      ...r.kit,
      checks: r.checks.map((c) => ({ ...c, value: c.value !== undefined && Number.isFinite(c.value) ? +c.value.toFixed(2) : undefined })),
      stats: { ...r.stats, binBytes: bin.size },
    };
    writeKit(kit, bin);
    return { kit, checks: kit.checks };
  }
  if (!d.field) throw new Error(`${d.id}: no field or extraction spec`);
  const f = buildField(m, d.field);
  const mech = planMechanics(m, f);

  const bin = new Bin();
  const { M, B, O } = f.frame;

  // ---- bone: drop the source triangles that hold removed bone; draw their refined children instead
  const removedParents = new Set<number>();
  for (let t = 0; t < tcount(f.patch); t++) if (mech.removed[t]) removedParents.add(f.patchOrig[t]);
  const patchPos: number[] = [], patchRemoveAt: number[] = [];
  for (let t = 0; t < tcount(f.patch); t++) {
    if (!removedParents.has(f.patchOrig[t])) continue;
    for (let k = 0; k < 3; k++) {
      const v = f.patch.tris[3 * t + k];
      patchPos.push(f.patch.pos[3 * v], f.patch.pos[3 * v + 1], f.patch.pos[3 * v + 2]);
      patchRemoveAt.push(mech.removeAt[t]);
    }
  }
  const mandG = m.geometries.get('mandible')!;

  // ---- gingiva: drop its triangles inside the field (the tissue shell replaces them)
  const gG = m.geometries.get('gingiva')!;
  const gp = gG.getAttribute('position'), gi = gG.getIndex()!;
  const gDrop: number[] = [];
  for (let t = 0; t < gi.count / 3; t++) {
    const cen = new THREE.Vector3();
    for (let k = 0; k < 3; k++) cen.add(new THREE.Vector3().fromBufferAttribute(gp, gi.getX(3 * t + k)));
    cen.divideScalar(3);
    // the field (our tissue shell replaces it) and the upper gingiva (above the occlusal plane: it would hide the
    // surgical view)
    const [oa, ob, od] = f.occlusalPlane;
    if ((f.inROI(cen) && f.frame.hc(cen) < 0.6) || cen.y > oa * cen.x + ob * cen.z + od - 0.2) gDrop.push(t);
  }

  const dropSet = new Set(gDrop);
  const gumKeep: number[] = [];
  for (let t = 0; t < gi.count / 3; t++) if (!dropSet.has(t)) gumKeep.push(gi.getX(3 * t), gi.getX(3 * t + 1), gi.getX(3 * t + 2));

  // ---- tissue shell: outer layer, inner layer, walls along every edge of the tissue (cuts and sulci)
  const N = vcount(f.tissue);
  const pos = [...f.outer, ...f.inner];
  const tris: number[] = [];
  for (let t = 0; t < tcount(f.tissue); t++) {
    const [a, b, c] = [f.tissue.tris[3 * t], f.tissue.tris[3 * t + 1], f.tissue.tris[3 * t + 2]];
    tris.push(a, b, c, N + a, N + c, N + b);
  }
  // walls only along the cut (both sides): elsewhere the field's edge meets the model's own gingiva
  const onCut = new Set<number>(f.incision);
  for (const [o, n2] of f.dupOf) if (onCut.has(o)) onCut.add(n2);
  for (const e of boundary(f.tissue, () => true)) if (onCut.has(e.a) && onCut.has(e.b)) tris.push(e.a, N + e.b, e.b, e.a, N + e.a, N + e.b);
  const flapA: number[] = [], bendA: number[] = [], rawA: number[] = [], ownerA: number[] = [];
  for (let layer = 0; layer < 2; layer++)
    for (let i = 0; i < N; i++) {
      flapA.push(f.inFlapT[i]);
      bendA.push(f.bend[i]);
      rawA.push(layer);
      const s = f.srcOf[i];
      ownerA.push(f.flapV[s] ? 8 + f.flapV[s] : f.own.src[s]);
    }

  // ---- sutures: across the incision every ~4 mm (not in the last 1.5 mm at either end)
  const inc = f.incisionPoints;
  const sutures: SurgeryKit['sutures'] = [];
  let acc = 0;
  const total = inc.slice(1).reduce((s, p, i) => s + p.distanceTo(inc[i]), 0);
  let run = 0;
  for (let k = 1; k < inc.length; k++) {
    const seg = inc[k].distanceTo(inc[k - 1]);
    acc += seg;
    run += seg;
    if (acc < 0.4 || run < 0.15 || total - run < 0.15) continue;
    acc = 0;
    const t = inc[k].clone().sub(inc[k - 1]).normalize();
    const n = inc[k].clone().sub(new THREE.Vector3(...f.frame.c.toArray())).projectOnPlane(t).normalize();
    sutures.push({ p: r3(inc[k]), n: r3(n), t: r3(t) });
  }

  const motion = (mo: (typeof mech)['crown']): KitMotion | null =>
    mo ? { offsets: mo.offsets, axis: mo.axis, degrees: mo.degrees, pivot: r3(mo.pivot) } : null;
  const side = f.frame.side;
  const numb = m.structures
    .filter((s) => s.side === side && ((s.system === 'teeth' && s.fdi && Math.floor(s.fdi / 10) === (side === 'left' ? 3 : 4)) || /^(inferior_alveolar|lingual|incisive|mental)_nerve|^(inferior_alveolar_nerve|incisive_nerve|mental_nerve)/.test(s.id)))
    .map((s) => s.id);

  const flapPeel = peelOf(m, f, mech);
  const vis = checkVisibility(m, d, f, mech, { turn: flapPeel.turn, hinge: flapPeel.hinge }, tris, gumKeep, (type, data) => bin.add(type, data));
  // bone removal must be justified: the procedure removes bone exactly when no way out exists without it
  const removesBone = walk(d).states.some((s) => (d.visual!(s).bone ?? 0) > 0);
  const needsBone = mech.crownBone > 0;
  const boneWhy: Check = {
    layer: 'mechanics',
    what: !Number.isFinite(mech.crownBone)
      ? 'bone removal: no way out found at all (see the crown check)'
      : needsBone
        ? `bone removal is needed: the crown is held by bone — even the best of ${mech.crownPaths} ways out crosses ${mech.crownBone} bone triangles`
        : `bone removal is NOT needed: the crown has a way out without removing bone`,
    ok: Number.isFinite(mech.crownBone) && needsBone === removesBone,
  };
  const checks = [...f.checks, ...mech.checks, boneWhy, ...flapPeel.checks, ...vis.checks];
  const kit: SurgeryKit = {
    version: 2,
    id: d.id,
    bin: `${d.id}.bin`,
    replaces: [f.toothId],
    solid: ['mandible', 'gingiva', ...m.structures.filter((s) => s.fdi && Math.floor(s.fdi / 10) >= 3 && s.id !== f.toothId).map((s) => s.id)],
    tooth: { id: f.toothId },
    bone: {
      source: 'mandible',
      sourceTris: mandG.getIndex()!.count / 3,
      drop: bin.add('u32', [...removedParents]),
      patchPos: bin.add('f32', patchPos),
      patchRemoveAt: bin.add('f32', patchRemoveAt),
    },
    gingiva: { source: 'gingiva', sourceTris: gi.count / 3, drop: bin.add('u32', gDrop) },
    tissue: {
      pos: bin.add('f32', pos),
      tris: bin.add('u32', tris),
      flap: bin.add('f32', flapA),
      bend: bin.add('f32', bendA),
      raw: bin.add('f32', rawA),
      owner: bin.add('f32', ownerA),
      peel: bin.add('f32', flapPeel.peel),
      turn: bin.add('f32', [...flapPeel.turn, ...flapPeel.turn]),
    },
    flap: { hinge: [r3(flapPeel.hinge[0]), r3(flapPeel.hinge[1])] },
    incision: inc.map(r3),
    section: { point: r3(mech.section.point), normal: r3(mech.section.normal) },
    crown: motion(mech.crown),
    roots: motion(mech.roots),
    whole: motion(mech.whole),
    needle: mech.needle ? { entry: r3(mech.needle.entry), tip: r3(mech.needle.tip), barrel: r3(mech.needle.barrel) } : null,
    numb,
    sutures,
    checks: checks.map((c) => ({ ...c, value: c.value !== undefined && Number.isFinite(c.value) ? +c.value.toFixed(2) : undefined })),
    stats: { ...f.stats, binBytes: bin.size, removedBone: mech.removed.reduce((a, b) => a + b, 0) },
    views: vis.views,
  };
  void M;
  writeKit(kit, bin);
  return { kit, checks: kit.checks };
}

function writeKit(kit: SurgeryKit, bin: Bin) {
  const dir = path.join(ROOT, 'public/models/surgery');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${kit.id}.json`), JSON.stringify(kit));
  fs.writeFileSync(path.join(dir, `${kit.id}.bin`), Buffer.concat(bin.parts));
}

/** How the flap is raised: it is REFLECTED — turned about its base line (the uncut edge in the vestibule), the
 *  tissue near the base turning less (it bends there), as it is lifted off the bone and held back to the cheek.
 *  Each vertex's turn is scaled down where its way would touch a tooth or the bone. The angle is not chosen by hand:
 *  the smallest angle (in 10° steps) is searched for which the raised flap leaves the bone window open, touching
 *  nothing. Per tissue vertex and layer the full displacement is stored ([outer 0…N-1, inner N…2N-1]). */
function peelOf(m: Model, f: ReturnType<typeof buildField>, mech: ReturnType<typeof planMechanics>) {
  const N = vcount(f.tissue);
  const [h0, h1] = f.hinge;
  const axis = h1.clone().sub(h0).normalize();
  const layers = [f.outer, f.inner] as const;
  const P = (arr: ArrayLike<number>, i: number) => new THREE.Vector3(arr[3 * i], arr[3 * i + 1], arr[3 * i + 2]);
  // turning the free edge (the incision's middle) must take it towards the cheek, not the tongue
  const mid = f.incisionPoints[Math.floor(f.incisionPoints.length / 2)] ?? h0;
  const sign = mid.clone().sub(h0).applyAxisAngle(axis, 0.2).add(h0).sub(mid).dot(f.frame.B) > 0 ? 1 : -1;
  const adjT = neighbours(f.tissue);

  const CLEAR = 0.05;
  const teethIds = m.structures.filter((s) => s.fdi && Math.floor(s.fdi / 10) >= 3).map((s) => s.id);
  const solidIds = [...teethIds, 'mandible'];
  const boxes = new Map(solidIds.map((id) => { const g = m.geometries.get(id)!; g.computeBoundingBox(); return [id, g.boundingBox!.clone().expandByScalar(CLEAR)]; }));
  const inside = new Map(solidIds.map((id) => [id, insideOf(m.bvh(id))]));
  const dist = (id: string, p: THREE.Vector3) => m.bvh(id).closestPointToPoint(p, {} as never, 0, CLEAR)?.distance ?? CLEAR;

  // each point swings on its ARC about the hinge (as the renderer animates it), not on a straight line
  const turnTo = (p: THREE.Vector3, a: number) => p.clone().sub(h0).applyAxisAngle(axis, a).add(h0);
  const raise = (deg: number) => {
    const ang = new Float32Array(N);
    for (let i = 0; i < N; i++) if (f.inFlapT[i]) ang[i] = sign * THREE.MathUtils.degToRad(deg) * f.bend[i];
    // keep clear of the teeth and the bone: scale each vertex's turn down until every point of its arc stays
    // outside them and never comes closer to one than CLEAR (or than it started: the gum lies on the bone and on
    // 38's crown); then smooth the scale with a filter that can only shrink it
    const scale = new Float32Array(N).fill(1);
    for (let i = 0; i < N; i++) {
      if (!f.inFlapT[i] || f.bend[i] <= 0) continue;
      layers.forEach((arr) => {
        const p0 = P(arr, i);
        const reach = turnTo(p0, ang[i]).distanceTo(p0);
        const ids = solidIds.filter((id) => boxes.get(id)!.distanceToPoint(p0) < reach + CLEAR);
        const d0 = new Map(ids.map((id) => [id, Math.min(CLEAR, dist(id, p0))]));
        for (let k = 1; k <= 8; k++) {
          const p = turnTo(p0, ang[i] * (k / 8) * scale[i]);
          if (ids.some((id) => boxes.get(id)!.containsPoint(p) && (dist(id, p) < d0.get(id)! - 0.005 || inside.get(id)!(p)))) {
            scale[i] *= (k - 1) / 8;
            break;
          }
        }
      });
    }
    // a smooth hold-back: neighbours may differ by at most 100 % over 3 mm (relaxation; it can only shrink values)
    for (let it = 0, changed = true; it < 400 && changed; it++) {
      changed = false;
      for (let i = 0; i < N; i++) {
        if (!f.inFlapT[i]) continue;
        for (const { v: u, w } of adjT[i]) {
          const lim = (f.inFlapT[u] ? scale[u] : 0) + w / 0.3;
          if (scale[i] > lim + 1e-6) { scale[i] = lim; changed = true; }
        }
      }
    }
    const turn = new Float32Array(N);
    const peel = new Float32Array(6 * N);
    for (let i = 0; i < N; i++) {
      turn[i] = ang[i] * scale[i];
      if (!turn[i]) continue;
      layers.forEach((arr, l) => {
        const p = P(arr, i);
        turnTo(p, turn[i]).sub(p).toArray(peel, 3 * (l * N + i));
      });
    }
    const lift = (l: number, i: number) => P(layers[l], i).add(new THREE.Vector3(peel[3 * (l * N + i)], peel[3 * (l * N + i) + 1], peel[3 * (l * N + i) + 2]));

    // the raised flap as triangles (both layers), for the window check
    const all: number[] = [], allT: number[] = [], allV: number[] = [];
    for (let t = 0; t < tcount(f.tissue); t++) {
      const vs = [0, 1, 2].map((k) => f.tissue.tris[3 * t + k]);
      if (!vs.every((v) => f.inFlapT[v])) continue;
      for (let l = 0; l < 2; l++) {
        const b0 = all.length / 3;
        for (const v of vs) {
          all.push(...lift(l, v).toArray());
          allV.push(v);
        }
        allT.push(b0, b0 + 1, b0 + 2);
      }
    }
    // passing through = a point of the raised flap more than 0.3 mm inside bone or a tooth (lying on the bone at
    // the base, where the flap stays attached, is not)
    const deep = (id: string, p: THREE.Vector3) => boxes.get(id)!.containsPoint(p) && inside.get(id)!(p) && (m.bvh(id).closestPointToPoint(p, {} as never, 0, 0.03) === null);
    const hits: string[] = [];
    for (let i = 0; i < N && hits.length < solidIds.length; i++) {
      if (!f.inFlapT[i] || f.bend[i] <= 0) continue;
      for (let l = 0; l < 2; l++) {
        const q = lift(l, i);
        // (a point already inside at rest — gum modelled into a neighbour's crown — is not passing through)
        for (const id of solidIds) if (!hits.includes(id) && deep(id, q) && !deep(id, P(layers[l], i))) hits.push(id);
      }
    }

    // the window must be uncovered: the raised flap lifted at least 4 mm off every part of it (whether it is SEEN
    // is the visibility layer's question, with the real cameras)
    const flapBvh = new MeshBVH(geometryOf(all, allT));
    const pn = f.patchNormals as ArrayLike<number>;
    let open = 0, win = 0;
    for (let t = 0; t < tcount(f.patch); t++) {
      if (!mech.removed[t]) continue;
      // bone next to the attached base can never be uncovered (its own check reports it): judge the rest
      if ([0, 1, 2].some((k) => f.fromBase[f.patch.tris[3 * t + k]] < 0.3)) continue;
      const p = new THREE.Vector3(), n = new THREE.Vector3();
      for (let k = 0; k < 3; k++) {
        const v = f.patch.tris[3 * t + k];
        p.add(P(f.patch.pos, v));
        n.add(P(pn, v));
      }
      p.divideScalar(3);
      n.normalize();
      win++;
      const hit = flapBvh.raycastFirst(new THREE.Ray(p.addScaledVector(n, 0.02), n), THREE.DoubleSide);
      if (!hit || hit.distance > 0.4) open++;
    }
    // how far it stands out from the jaw (a retracted flap lies folded back against it)
    const mandB = m.bvh('mandible');
    let stand = 0, ns = 0;
    for (let i = 0; i < N; i += 2) {
      if (!f.inFlapT[i] || !f.bend[i]) continue;
      stand += mandB.closestPointToPoint(lift(0, i), {} as never, 0, 3)?.distance ?? 3;
      ns++;
    }
    stand = ns ? stand / ns : 0;
    // how much the tissue is stretched (edges of the flap; against at least 0.2 mm — the mesh has a few
    // near-degenerate edges)
    let stretch = 0;
    for (let t = 0; t < tcount(f.tissue); t++) {
      const vs = [0, 1, 2].map((k) => f.tissue.tris[3 * t + k]);
      if (!vs.every((v) => f.inFlapT[v])) continue;
      for (let k = 0; k < 3; k++) {
        const a = vs[k], b = vs[(k + 1) % 3];
        const l0 = P(f.outer, a).distanceTo(P(f.outer, b));
        stretch = Math.max(stretch, lift(0, a).distanceTo(lift(0, b)) / Math.max(l0, 0.02) - 1);
      }
    }
    let maxMove = 0;
    for (let i = 0; i < 2 * N; i++) maxMove = Math.max(maxMove, Math.hypot(peel[3 * i], peel[3 * i + 1], peel[3 * i + 2]));
    return { deg, peel, turn, hits, open: win ? open / win : 0, maxMove, stand, stretch };
  };

  // the base stays attached: bone right at it can never be uncovered by reflecting the flap
  let winAll = 0, winClear = 0;
  for (let t = 0; t < tcount(f.patch); t++) {
    if (!mech.removed[t]) continue;
    for (let k = 0; k < 3; k++) {
      const v = f.patch.tris[3 * t + k];
      winAll++;
      if (!(f.fromBase[v] < 0.3)) winClear++;
    }
  }
  // among the angles that lift the flap off the window and enter nothing, the one where it lies closest to the jaw
  // (folded back, as a retractor holds it); if none passes, the best one (nothing entered first, then most open)
  type Res = ReturnType<typeof raise>;
  const passes = (x: Res) => x.open >= 0.95 && !x.hits.length;
  let r: Res | null = null;
  const tried: string[] = [];
  for (let deg = 60; deg <= 180; deg += 10) {
    const x = raise(deg);
    tried.push(`${deg}°: ${Math.round(x.open * 100)}% open, ${(x.stand * 10).toFixed(1)} mm out, stretch ${Math.round(x.stretch * 100)}%${x.hits.length ? ', into ' + x.hits.join(', ') : ''}`);
    if (process.env.KIT_DEBUG) console.log('flap reflection', tried.at(-1));
    const better = !r || (passes(x) && !passes(r)) || (passes(x) && passes(r) && x.stand < r.stand - 0.005) || (!passes(x) && !passes(r) && ((x.hits.length === 0 && r.hits.length > 0) || ((x.hits.length === 0) === (r.hits.length === 0) && x.open > r.open + 0.005)));
    if (better) r = x;
  }
  r = r!;
  const checks: Check[] = [
    { layer: 'mechanics', what: `flap reflected ${r.deg}° about its base (searched: lifted off the bone window, entering nothing, lying closest to the jaw — ${(r.stand * 10).toFixed(1)} mm out)`, ok: passes(r), value: r.deg, unit: '°' },
    { layer: 'mechanics', what: `raised flap passes through nothing (bone, ${teethIds.length} lower teeth)${r.hits.length ? ': goes into ' + r.hits.join(', ') : ''}`, ok: r.hits.length === 0, value: r.hits.length },
    { layer: 'mechanics', what: 'raised flap lifted ≥ 4 mm off the bone window (the part clear of its base)', ok: r.open >= 0.95, value: r.open * 100, unit: '% of the window open' },
    { layer: 'region', what: 'bone window clear of the flap base (≥ 3 mm from where the flap stays attached)', ok: winClear / Math.max(1, winAll) >= 0.85, value: (100 * winClear) / Math.max(1, winAll), unit: '% of the window' },
    // known limit: the flap turns about one axis but its base is curved — a sheet cannot fold about a curve without
    // stretching or crumpling; the stretch this causes is reported, not hidden
    { layer: 'mechanics', what: 'raised flap: most any of its edges is stretched (folding a sheet about a CURVED base must stretch or crumple it; the turn about one axis stretches it — ≤ 30 % would be untorn)', ok: r.stretch <= 0.3, value: r.stretch * 100, unit: '%' },
  ];
  if (!passes(r)) checks[0].what += ` — tried ${tried.join('; ')}`;
  return { peel: r.peel, turn: r.turn, hinge: [h0, h1] as [THREE.Vector3, THREE.Vector3], checks };
}

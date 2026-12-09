// Mechanical feasibility: every moving thing (needle, crown, roots, the whole tooth) follows a path that is
// checked for collisions with what is solid in that state — the bone (minus the removed window), the other
// teeth, the nerves and the soft tissue. The bone window is grown only as far as the crown needs to come out.
//
// Collision = the moving body's surface crosses an obstacle's surface (three-mesh-bvh intersectsGeometry), with
// the body shrunk slightly so that resting contact is not a collision. The tooth starts inside the bone (whose
// mesh is a closed shell), so it can only leave through an opening — exactly what we want to prove.
import fs from 'node:fs';
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import type { Vec3 } from '../../src/anatomy/frame.ts';
import { geodesic, tcount, vcount, type TriMesh } from '../../src/anatomy/mesh.ts';
import type { Model } from '../scene/model.ts';
import type { Check } from './field.ts';
import { buildField } from './field.ts';

type Field = ReturnType<typeof buildField>;
const V = (a: ArrayLike<number>, i = 0) => new THREE.Vector3(a[i], a[i + 1], a[i + 2]);

export function geometryOf(pos: ArrayLike<number>, tris: ArrayLike<number>): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(Array.from(pos), 3));
  g.setIndex(Array.from(tris));
  g.computeBoundingBox();
  return g;
}

/** A rigid body: its geometry (shrunk about its centre for contact tolerance) and the pivot it turns about. */
interface Body {
  name: string;
  geo: THREE.BufferGeometry;
  pivot: THREE.Vector3;
}
function body(name: string, src: THREE.BufferGeometry, shrink = 0.96): Body {
  const g = src.clone();
  g.computeBoundingBox();
  const pivot = g.boundingBox!.getCenter(new THREE.Vector3());
  g.applyMatrix4(new THREE.Matrix4().makeTranslation(pivot.x, pivot.y, pivot.z).multiply(new THREE.Matrix4().makeScale(shrink, shrink, shrink)).multiply(new THREE.Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z)));
  g.computeBoundingBox();
  // a BVH on the moving body too: intersectsGeometry then runs BVH against BVH
  (g as THREE.BufferGeometry & { boundsTree?: MeshBVH }).boundsTree = new MeshBVH(g);
  return { name, geo: g, pivot };
}

import { poseAt, type Motion } from '../../src/surgery/motion.ts';
export type { Motion };

export interface Obstacle {
  name: string;
  bvh: MeshBVH;
  box: THREE.Box3;
}
export const obstacle = (name: string, b: MeshBVH): Obstacle => {
  const box = new THREE.Box3();
  b.getBoundingBox(box);
  return { name, bvh: b, box };
};
/** First obstacle hit along the motion (sampled every ~0.25 mm / 1.5°), or null. */
function firstHit(b: Body, mo: Motion, obs: Obstacle[], from = 0): { s: number; with: string } | null {
  const len = mo.offsets.slice(1).reduce((acc, o, i) => acc + V(o).distanceTo(V(mo.offsets[i])), 0);
  const steps = Math.max(10, Math.ceil(Math.max(len / 0.04, Math.abs(mo.degrees) / 2)));
  const box = new THREE.Box3();
  for (let k = Math.round(from * steps); k <= steps; k++) {
    const s = k / steps;
    const mtx = poseAt(mo, b.pivot, s);
    box.copy(b.geo.boundingBox!).applyMatrix4(mtx);
    // bvh.intersectsGeometry(geometry, geometryToBvh)
    for (const o of obs) if (o.box.intersectsBox(box) && o.bvh.intersectsGeometry(b.geo, mtx)) return { s, with: o.name };
  }
  return null;
}

/** The socket rim of a body: bone triangles that cut through it where it rests. The model's bone has no sockets
 *  (teeth pass through its surface at the gum line), so these are where the socket opens; they do not block the
 *  body's own way out. Bone over the body (not cutting it) still does. */
function rimOf(b: Body, mesh: TriMesh, inside?: (p: THREE.Vector3) => boolean): Set<number> {
  const bt = (b.geo as THREE.BufferGeometry & { boundsTree: MeshBVH }).boundsTree;
  const box = b.geo.boundingBox!.clone().expandByScalar(0.02);
  const tri = new THREE.Triangle();
  const tb = new THREE.Box3();
  const out = new Set<number>();
  for (let t = 0; t < tcount(mesh); t++) {
    tri.set(V(mesh.pos, 3 * mesh.tris[3 * t]), V(mesh.pos, 3 * mesh.tris[3 * t + 1]), V(mesh.pos, 3 * mesh.tris[3 * t + 2]));
    tb.setFromPoints([tri.a, tri.b, tri.c]);
    if (!tb.intersectsBox(box)) continue;
    const hit = bt.shapecast({
      intersectsBounds: (bx: THREE.Box3) => bx.intersectsTriangle(tri),
      intersectsTriangle: (et: THREE.Triangle & { intersectsTriangle: (o: THREE.Triangle) => boolean }) => et.intersectsTriangle(tri),
    });
    // bone surface lying inside the tooth (the model's bone has no socket: its surface runs through the tooth)
    if (hit || (inside && inside(tri.getMidpoint(new THREE.Vector3())))) out.add(t);
  }
  return out;
}

/** Point-in-closed-mesh by ray parity (odd number of crossings along a fixed direction = inside). */
export function insideOf(bvh: MeshBVH) {
  const dir = new THREE.Vector3(0.31, 0.83, 0.47).normalize();
  return (p: THREE.Vector3) => bvh.raycast(new THREE.Ray(p, dir), THREE.DoubleSide).length % 2 === 1;
}

/** Deterministic search for a collision-free way out: straight lines in an ordered set of directions, with a
 *  growing tilt; then two-segment paths (a short release move, then out). */
function planExit(b: Body, obs: Obstacle[], pref: THREE.Vector3, tiltAxis: THREE.Vector3, opts: { length?: number } = {}) {
  const L = opts.length ?? 1.6;
  const dirs: THREE.Vector3[] = [];
  for (let i = 0; i < 120; i++) {
    // Fibonacci sphere, keep the upper half around the preferred direction
    const y = 1 - (i / 119) * 2, r = Math.sqrt(1 - y * y), th = i * 2.399963;
    const d = new THREE.Vector3(Math.cos(th) * r, y, Math.sin(th) * r);
    if (d.dot(pref) > 0.2) dirs.push(d);
  }
  dirs.sort((a, c) => c.dot(pref) - a.dot(pref));
  if (process.env.KIT_DEBUG) {
    const why = new Map<string, number>();
    for (const d of dirs) {
      const h = firstHit(b, { offsets: [[0, 0, 0], [d.x * L, d.y * L, d.z * L]], axis: [tiltAxis.x, tiltAxis.y, tiltAxis.z], degrees: 0 }, obs);
      const k = h ? `${h.with} @${Math.round(h.s * L * 100) / 10}mm` : 'free';
      why.set(k, (why.get(k) ?? 0) + 1);
    }
    console.log(b.name, 'blocked by', [...why].sort((a, c) => c[1] - a[1]).slice(0, 8));
  }
  const tilts = [0, 15, -15, 30, -30];
  let tried = 0;
  for (const deg of tilts)
    for (const d of dirs) {
      const mo: Motion = { offsets: [[0, 0, 0], [d.x * L, d.y * L, d.z * L]], axis: [tiltAxis.x, tiltAxis.y, tiltAxis.z], degrees: deg };
      tried++;
      if (!firstHit(b, mo, obs)) return { motion: mo, tried, how: `straight ${deg ? `with a ${Math.abs(deg)}° tilt` : 'lift'}` };
    }
  // two segments: release 2–3 mm, then out
  const rel = dirs.filter((_, i) => i % 4 === 0);
  for (const r1 of [0.25])
    for (const d1 of rel)
      for (const d2 of dirs.slice(0, 16)) {
        const p1: Vec3 = [d1.x * r1, d1.y * r1, d1.z * r1];
        const mo: Motion = { offsets: [[0, 0, 0], p1, [p1[0] + d2.x * L, p1[1] + d2.y * L, p1[2] + d2.z * L]], axis: [tiltAxis.x, tiltAxis.y, tiltAxis.z], degrees: 0 };
        tried++;
        if (!firstHit(b, mo, obs)) return { motion: mo, tried, how: 'two moves (release, then out)' };
      }
  return { motion: null, tried, how: 'none' };
}

export function planMechanics(m: Model, f: Field) {
  const checks: Check[] = [];
  const { M, B, O } = f.frame;
  const side = f.frame.side;
  const tg = m.geometries.get(f.toothId)!;
  // ---- section plane: across the long axis at the crown–root junction (the crown is the wider end)
  const tp = tg.getAttribute('position');
  const tverts = Array.from({ length: tp.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(tp, i));
  const c = tg.boundingBox!.getCenter(new THREE.Vector3());
  let ax = m.longAxis(f.toothId);
  const pr = (d: THREE.Vector3) => tverts.map((v) => v.clone().sub(c).dot(d));
  const width = (sel: (x: number) => boolean, p: number[]) => new THREE.Box3().setFromPoints(tverts.filter((_, i) => sel(p[i]))).getSize(new THREE.Vector3()).length();
  {
    const p = pr(ax), lo = Math.min(...p), hi = Math.max(...p);
    if (width((x) => x > lo + 0.7 * (hi - lo), p) < width((x) => x < lo + 0.3 * (hi - lo), p)) ax = ax.negate();
  }
  const p2 = pr(ax), lo2 = Math.min(...p2), hi2 = Math.max(...p2);
  const cutAt = lo2 + 0.55 * (hi2 - lo2);
  const sectionPoint = c.clone().addScaledVector(ax, cutAt);
  const ix = tg.getIndex()!;
  const split = (crownSide: boolean) => {
    const t: number[] = [];
    for (let k = 0; k < ix.count; k += 3) {
      const cen = tverts[ix.getX(k)].clone().add(tverts[ix.getX(k + 1)]).add(tverts[ix.getX(k + 2)]).divideScalar(3);
      if ((cen.clone().sub(sectionPoint).dot(ax) > 0) === crownSide) t.push(ix.getX(k), ix.getX(k + 1), ix.getX(k + 2));
    }
    return geometryOf(tp.array as ArrayLike<number>, t);
  };
  const crownG = split(true), rootsG = split(false);

  // ---- obstacles
  const bvh = (g: THREE.BufferGeometry) => new MeshBVH(g);
  const mandRest = geometryOf(f.mand.pos, f.mand.tris.filter((_, i) => !new Set(f.roiTris).has(Math.floor(i / 3))));
  const restBVH = bvh(mandRest);
  const teethObs: Obstacle[] = m.structures
    .filter((s) => s.system === 'teeth' && s.id !== f.toothId && m.geometries.get(s.id)!.boundingBox!.distanceToPoint(c) < 2.5)
    .map((s) => obstacle(s.name, m.bvh(s.id)));
  const nerveIds = ['inferior_alveolar_nerve', 'lingual_nerve', 'buccal_nerve', 'nerve_to_mylohyoid_muscle'].map((n) => `${n}_${side}`).filter((id) => m.geometries.has(id));
  const nerveObs: Obstacle[] = nerveIds.map((id) => obstacle(m.byId.get(id)!.name, m.bvh(id)));
  const arteryObs: Obstacle[] = [`inferior_alveolar_artery_${side}`].filter((id) => m.geometries.has(id)).map((id) => obstacle(m.byId.get(id)!.name, m.bvh(id)));

  // how far a piece must travel to be free of the jaw (beyond, it is lifted out with forceps, in the open mouth)
  const EXIT = 0.8;
  // ---- bone that may be removed: under the flap, not facing the tongue (lingual plate), clear of the nerves
  const patch = f.patch;
  const NP = vcount(patch);
  const tmp = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 };
  const nerveDist = (id: string) => {
    const b = m.bvh(id);
    const d = new Float64Array(NP);
    for (let i = 0; i < NP; i++) {
      b.closestPointToPoint(V(patch.pos, 3 * i), tmp);
      d[i] = tmp.distance;
    }
    return d;
  };
  const dIAN = nerveDist(`inferior_alveolar_nerve_${side}`);
  const dLN = nerveDist(`lingual_nerve_${side}`);
  // exposed bone: under the flap, or right at its edge (one ring: the reflected flap uncovers its margin)
  const exposed = new Uint8Array(NP);
  for (let i = 0; i < NP; i++) if (f.flapV[i]) {
    exposed[i] = 1;
    for (const { v } of f.adjP[i]) exposed[v] = 1;
  }
  // the lingual plate: bone clearly facing the tongue — never removed
  const LINGUAL = -0.45;
  const vOK = (i: number) => exposed[i] === 1 && V(f.patchNormals, 3 * i).dot(B) > LINGUAL && dIAN[i] >= 0.12 && dLN[i] >= 0.2;
  const allowed = new Uint8Array(tcount(patch));
  for (let t = 0; t < tcount(patch); t++) allowed[t] = [0, 1, 2].every((k) => vOK(patch.tris[3 * t + k])) ? 1 : 0;

  // patch as a BVH whose triangles remember their patch index
  const patchSoup = (() => {
    const pos: number[] = [], id: number[] = [];
    for (let t = 0; t < tcount(patch); t++)
      for (let k = 0; k < 3; k++) {
        const v = patch.tris[3 * t + k];
        pos.push(patch.pos[3 * v], patch.pos[3 * v + 1], patch.pos[3 * v + 2]);
        id.push(t);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('triId', new THREE.Float32BufferAttribute(id, 1));
    return { g, bvh: new MeshBVH(g) };
  })();
  const triIdOf = (i: number) => patchSoup.g.getAttribute('triId').getX(patchSoup.g.getIndex()!.getX(3 * i));

  const crownBody = body('crown', crownG);
  const rootsBody = body('roots', rootsG);
  const wholeBody = body('whole tooth', tg);
  const others = [obstacle('bone', restBVH), ...teethObs, ...nerveObs, ...arteryObs];

  /** Bone triangles a body sweeps through along a motion (its socket rim excluded), or the first other thing it
   *  would hit. */
  function sweep(b: Body, mo: Motion, rim: Set<number>, gone: Uint8Array): { bone: Set<number>; hit: string | null } {
    const bone = new Set<number>();
    const len = mo.offsets.slice(1).reduce((acc, o, i) => acc + V(o).distanceTo(V(mo.offsets[i])), 0);
    const steps = Math.max(10, Math.ceil(Math.max(len / 0.04, Math.abs(mo.degrees) / 2)));
    const bt = (b.geo as THREE.BufferGeometry & { boundsTree: MeshBVH }).boundsTree;
    const box = new THREE.Box3();
    for (let k = 0; k <= steps; k++) {
      const mtx = poseAt(mo, b.pivot, k / steps);
      box.copy(b.geo.boundingBox!).applyMatrix4(mtx);
      for (const o of others) if (o.box.intersectsBox(box) && o.bvh.intersectsGeometry(b.geo, mtx)) return { bone, hit: o.name };
      patchSoup.bvh.bvhcast(bt, mtx, {
        intersectsTriangles: (_t1: unknown, _t2: unknown, i1: number) => {
          const t = triIdOf(i1);
          if (!rim.has(t) && !gone[t]) bone.add(t);
          return false;
        },
      });
    }
    return { bone, hit: null };
  }

  /** Socket of a body: bone triangles touching it where it rests (the same intersection test as the sweep, at
   *  rest) or lying inside the tooth — the model's bone has no socket, its surface runs through the tooth. */
  const inTooth = insideOf(m.bvh(f.toothId));
  const sp = sectionPoint.clone();
  const socketOf = (b: Body, inside: (p: THREE.Vector3) => boolean) => {
    const out = new Set<number>();
    const bt = (b.geo as THREE.BufferGeometry & { boundsTree: MeshBVH }).boundsTree;
    patchSoup.bvh.bvhcast(bt, new THREE.Matrix4(), {
      intersectsTriangles: (_t1: unknown, _t2: unknown, i1: number) => {
        out.add(triIdOf(i1));
        return false;
      },
    });
    for (let t = 0; t < tcount(patch); t++) {
      const mid = V(patch.pos, 3 * patch.tris[3 * t]).add(V(patch.pos, 3 * patch.tris[3 * t + 1])).add(V(patch.pos, 3 * patch.tris[3 * t + 2])).divideScalar(3);
      if (mid.distanceTo(b.pivot) < 1.5 && inside(mid)) out.add(t);
    }
    return out;
  };
  const crownRim = socketOf(crownBody, (p) => inTooth(p) && p.clone().sub(sp).dot(ax) > 0);
  const rootsRim = socketOf(rootsBody, (p) => inTooth(p) && p.clone().sub(sp).dot(ax) <= 0);
  const wholeRim = socketOf(wholeBody, inTooth);
  if (process.env.KIT_DEBUG) console.log('socket (bone surface touching or inside the tooth at rest): crown', crownRim.size, 'roots', rootsRim.size, 'whole', wholeRim.size);

  /** The way out that needs the least bone removed (only removable bone), in a fixed search order. */
  function leastBone(b: Body, rim: Set<number>, gone: Uint8Array, pref: THREE.Vector3) {
    const L = EXIT;
    const dirs: THREE.Vector3[] = [];
    for (let i = 0; i < 120; i++) {
      const y = 1 - (i / 119) * 2, r = Math.sqrt(1 - y * y), th = i * 2.399963;
      const d = new THREE.Vector3(Math.cos(th) * r, y, Math.sin(th) * r);
      if (d.dot(pref) > 0.3) dirs.push(d);
    }
    dirs.sort((a2, c2) => c2.dot(pref) - a2.dot(pref));
    let best: { motion: Motion; bone: Set<number>; tried: number } | null = null;
    let almost: { bad: number[]; size: number; all?: Set<number> } | null = null;
    let tried = 0;
    const why = new Map<string, number>();
    // candidates: straight lifts with a tilt, then two moves — a short release (backwards, away from the
    // neighbour, or along the tooth's axis) followed by a straight lift
    const cands: Motion[] = [];
    for (const deg of [0, 15, -15, 30, -30]) for (const d of dirs) cands.push({ offsets: [[0, 0, 0], [d.x * L, d.y * L, d.z * L]], axis: [B.x, B.y, B.z], degrees: deg });
    const releases = [M.clone().negate(), M.clone().negate().add(O).normalize(), M.clone().negate().add(B).normalize(), ax.clone().negate(), ax.clone(), O.clone()];
    for (const r1 of [0.15, 0.3])
      for (const rel of releases)
        for (const d of dirs.slice(0, 24))
          for (const deg of [0, -15, 15]) {
            const p1: Vec3 = [rel.x * r1, rel.y * r1, rel.z * r1];
            cands.push({ offsets: [[0, 0, 0], p1, [p1[0] + d.x * L, p1[1] + d.y * L, p1[2] + d.z * L]], axis: [B.x, B.y, B.z], degrees: deg });
          }
    for (const mo of cands) {
        tried++;
        const sw = sweep(b, mo, rim, gone);
        if (sw.hit) {
          why.set(sw.hit, (why.get(sw.hit) ?? 0) + 1);
          continue;
        }
        const bad = [...sw.bone].filter((t) => !allowed[t]);
        if (bad.length) {
          why.set('bone that must stay', (why.get('bone that must stay') ?? 0) + 1);
          if (!almost || bad.length < almost.bad.length) almost = { bad, size: sw.bone.size, all: sw.bone };
          continue;
        }
        if (!best || sw.bone.size < best.bone.size) best = { motion: mo, bone: sw.bone, tried };
      }
    if (process.env.KIT_DEBUG) {
      console.log(b.name, 'rejected paths:', [...why]);
      if (almost) {
        const r = { notUnderFlap: 0, lingual: 0, nearIAN: 0, nearLingualNerve: 0 };
        for (const t of almost.bad)
          for (let k = 0; k < 3; k++) {
            const v = patch.tris[3 * t + k];
            if (!f.flapV[v]) r.notUnderFlap++;
            if (V(f.patchNormals, 3 * v).dot(B) <= -0.1) r.lingual++;
            if (dIAN[v] < 0.12) r.nearIAN++;
            if (dLN[v] < 0.2) r.nearLingualNerve++;
          }
        console.log('  closest path needs', almost.size, 'bone triangles,', almost.bad.length, 'not removable:', r);
        const cs = almost.bad.map((t) => V(patch.pos, 3 * patch.tris[3 * t]));
        const loc = (p: THREE.Vector3) => [p.clone().sub(c).dot(M), p.clone().sub(c).dot(B), f.frame.hc(p)].map((x) => +(x * 10).toFixed(1));
        const lo = cs.map(loc);
        const stat = (k: number) => [Math.min(...lo.map((x) => x[k])), Math.max(...lo.map((x) => x[k]))];
        if (process.env.KIT_DUMP) {
          const pts = (vs: THREE.Vector3[]) => vs.map(loc);
          const dump = {
            crown: pts(Array.from({ length: b.geo.getAttribute('position').count }, (_, i) => new THREE.Vector3().fromBufferAttribute(b.geo.getAttribute('position'), i))),
            bad: lo,
            need: pts([...(almost.all ?? [])].map((t) => V(patch.pos, 3 * patch.tris[3 * t]))),
            flap: pts([...Array(NP).keys()].filter((v) => f.flapV[v] && v % 3 === 0).map((v) => V(patch.pos, 3 * v))),
            allowed: pts([...Array(tcount(patch)).keys()].filter((t) => allowed[t] && t % 4 === 0).map((t) => V(patch.pos, 3 * patch.tris[3 * t]))),
            buccalBone: pts([...Array(NP).keys()].filter((v) => v % 4 === 0 && V(f.patchNormals, 3 * v).dot(B) > 0.3).map((v) => V(patch.pos, 3 * v))),
          };
          fs.writeFileSync(`${process.env.KIT_DUMP}/dump_${b.name.replace(/ /g, '_')}.json`, JSON.stringify(dump));
        }
        console.log('  where (mm): along arch', stat(0), 'buccal', stat(1), 'above crest', stat(2), 'covered by tissue', almost.bad.filter((t) => f.covered[patch.tris[3 * t]]).length);
      }
    }
    return { best, tried, why };
  }

  const pref = O.clone().addScaledVector(B, 0.8).addScaledVector(M, -0.3).normalize();
  const removed = new Uint8Array(tcount(patch));
  if (process.env.KIT_PROBE) {
    const named: [string, THREE.Vector3][] = [['up', O], ['distal', M.clone().negate()], ['distal+up', M.clone().negate().add(O).normalize()], ['buccal+up', B.clone().add(O).normalize()], ['along axis (crown end)', ax], ['pref', pref]];
    for (const [nm, d] of named) {
      for (const len of [0.2, 0.4, 0.8]) {
        const mo: Motion = { offsets: [[0, 0, 0], [d.x * len, d.y * len, d.z * len]], axis: [B.x, B.y, B.z], degrees: 0 };
        const sw = sweep(crownBody, mo, crownRim, removed);
        const bad = [...sw.bone].filter((t) => !allowed[t]);
        const why = { notFlap: 0, lingual: 0, nearIAN: 0, uncovered: 0 };
        for (const t of bad) { const v = patch.tris[3 * t]; if (!f.flapV[v]) why.notFlap++; if (!f.covered[v]) why.uncovered++; if (V(f.patchNormals, 3 * v).dot(B) <= -0.25) why.lingual++; if (dIAN[v] < 0.12) why.nearIAN++; }
        if (nm === 'distal' && len === 0.2) {
          const rows = new Map<string, number>();
          for (const t of bad) {
            const v = patch.tris[3 * t];
            if (f.flapV[v]) continue;
            const p = V(patch.pos, 3 * v);
            const key = `owner=${f.own.src[v]} u=${(p.clone().sub(c).dot(M) * 10).toFixed(0)} h=${(f.frame.hc(p) * 10).toFixed(0)} nB=${V(f.patchNormals, 3 * v).dot(B).toFixed(1)}`;
            rows.set(key, (rows.get(key) ?? 0) + 1);
          }
          console.log('probe detail', [...rows].slice(0, 30));
        }
        console.log(`probe crown ${nm} ${len * 10}mm: hit=${sw.hit} bone=${sw.bone.size} notRemovable=${bad.length}`, JSON.stringify(why));
      }
    }
  }
  // 1) the crown: least bone
  const crownRes = leastBone(crownBody, crownRim, removed, pref);
  for (const t of crownRes.best?.bone ?? []) removed[t] = 1;
  // 2) the roots, once the crown is out (the crown's space is free; more bone only if they need it)
  // the socket opening is where the whole tooth crosses the bone surface
  const socket = new Set([...wholeRim, ...crownRim, ...rootsRim]);
  const rootsRes = leastBone(rootsBody, socket, removed, ax.clone().multiplyScalar(0.7).add(pref).normalize());
  for (const t of rootsRes.best?.bone ?? []) removed[t] = 1;
  // a clearance ring for the bur around what must go (removable bone only)
  const vIn = new Uint8Array(NP);
  for (let t = 0; t < tcount(patch); t++) if (removed[t]) for (let k = 0; k < 3; k++) vIn[patch.tris[3 * t + k]] = 1;
  for (let t = 0; t < tcount(patch); t++) if (!removed[t] && allowed[t] && [0, 1, 2].some((k) => vIn[patch.tris[3 * t + k]])) removed[t] = 1;
  const removedCount = removed.reduce((x, y) => x + y, 0);
  const reason = (w: Map<string, number>) => [...w].map(([k, n]) => `${n}× ${k}`).join(', ');
  checks.push({ layer: 'mechanics', what: `crown leaves through the bone window (least bone of ${crownRes.tried} paths)${crownRes.best ? '' : ` — blocked: ${reason(crownRes.why)}`}`, ok: !!crownRes.best, value: crownRes.best?.bone.size ?? 0, unit: 'bone triangles it needs removed' });
  checks.push({ layer: 'mechanics', what: `roots leave once the crown is out${rootsRes.best ? '' : ` — blocked: ${reason(rootsRes.why)}`}`, ok: !!rootsRes.best, value: rootsRes.best?.bone.size ?? 0, unit: 'more bone triangles' });

  // window facts
  const winV = new Set<number>();
  for (let t = 0; t < tcount(patch); t++) if (removed[t]) for (let k = 0; k < 3; k++) winV.add(patch.tris[3 * t + k]);
  const minOver = (d: Float64Array) => Math.min(...[...winV].map((v) => d[v])) * 10;
  const lingualCut = [...winV].filter((v) => V(f.patchNormals, 3 * v).dot(B) <= LINGUAL).length;
  checks.push({ layer: 'region', what: `bone window: ${removedCount} triangles (${(removedCount * 0.07).toFixed(0)} mm² approx.)`, ok: removedCount > 0 });
  checks.push({ layer: 'anatomy', what: 'bone window ↔ inferior alveolar nerve', ok: minOver(dIAN) >= 1, value: minOver(dIAN), unit: 'mm' });
  checks.push({ layer: 'anatomy', what: 'bone window ↔ lingual nerve', ok: minOver(dLN) >= 2, value: minOver(dLN), unit: 'mm' });
  checks.push({ layer: 'region', what: 'lingual plate kept (window vertices facing the tongue)', ok: lingualCut === 0, value: lingualCut });
  checks.push({ layer: 'region', what: 'bone removed only where the raised flap exposes it', ok: [...winV].every((v) => exposed[v] === 1) });

  // removal order: from the bone over the crown's top outwards (the trough grows)
  const crownTop = crownG.boundingBox!.getCenter(new THREE.Vector3()).addScaledVector(O, 0.3);
  const startV = [...winV].reduce((a2, b2) => (V(patch.pos, 3 * b2).distanceTo(crownTop) < V(patch.pos, 3 * a2).distanceTo(crownTop) ? b2 : a2), [...winV][0]);
  const gd = geodesic(f.adjP, new Map([[startV, 0]]), (v) => winV.has(v)).d;
  const gmax = Math.max(...[...winV].map((v) => gd[v]).filter(Number.isFinite), 1e-6);
  const removeAt = new Float32Array(tcount(patch)).fill(2);
  for (let t = 0; t < tcount(patch); t++) if (removed[t]) removeAt[t] = Math.min(1, Math.max(...[0, 1, 2].map((k) => gd[patch.tris[3 * t + k]])) / gmax);

  // 3) the whole tooth in one piece through the same window (the optional step): any way out?
  const wholeRes = (() => {
    const L = EXIT;
    for (const deg of [0, 15, -15, 30, -30])
      for (let i = 0; i < 120; i++) {
        const y = 1 - (i / 119) * 2, r = Math.sqrt(1 - y * y), th = i * 2.399963;
        const d = new THREE.Vector3(Math.cos(th) * r, y, Math.sin(th) * r);
        if (d.dot(pref) <= 0.3) continue;
        const mo: Motion = { offsets: [[0, 0, 0], [d.x * L, d.y * L, d.z * L]], axis: [B.x, B.y, B.z], degrees: deg };
        const sw = sweep(wholeBody, mo, wholeRim, removed);
        if (!sw.hit && sw.bone.size === 0) return mo;
      }
    return null;
  })();
  checks.push({ layer: 'mechanics', what: `the whole tooth through the same window: ${wholeRes ? 'possible' : 'blocked on every path → it must be sectioned'}`, ok: true, value: wholeRes ? 1 : 0 });

  const solidBone = (rim: Set<number>): Obstacle[] => [obstacle('bone', bvh(geometryOf(patch.pos, patch.tris.filter((_, i) => !removed[Math.floor(i / 3)] && !rim.has(Math.floor(i / 3)))))), obstacle('bone', restBVH)];
  const crownPlan = crownRes.best ? { motion: crownRes.best.motion } : null;
  const rootsPlan = { motion: rootsRes.best?.motion ?? null };
  const whole = { motion: wholeRes };

  // ---- inferior alveolar nerve block: needle from the opposite premolars to just above the mandibular foramen
  const needle = planNeedle(m, side, [...solidBone(new Set()), ...teethObs], c);
  checks.push(...needle.checks);

  return {
    section: { point: sectionPoint, normal: ax },
    crownG,
    rootsG,
    removed,
    removeAt,
    crown: crownPlan?.motion ? { ...crownPlan.motion, pivot: crownBody.pivot } : null,
    roots: rootsPlan.motion ? { ...rootsPlan.motion, pivot: rootsBody.pivot } : null,
    whole: whole.motion ? { ...whole.motion, pivot: wholeBody.pivot } : null,
    needle: needle.path,
    /** bone triangles the crown's best way out still crosses (0 = it could come out without removing bone) */
    crownBone: crownRes.best?.bone.size ?? Infinity,
    crownPaths: crownRes.tried,
    checks,
  };
}

/** IANB: the needle runs from the contralateral premolars, over the occlusal plane, into the pterygomandibular
 *  space; the tip stops medial to the ramus above the foramen, near (not in) the inferior alveolar nerve. */
export function planNeedle(m: Model, side: string, obstacles: Obstacle[], toothC: THREE.Vector3) {
  const checks: Check[] = [];
  const lm = m.landmarks.find((l) => l.id === `lm_mandibular_foramen_${side}`);
  const ian = m.bvh(`inferior_alveolar_nerve_${side}`);
  const lingual = m.bvh(`lingual_nerve_${side}`);
  const other = side === 'left' ? 'right' : 'left';
  const pm = ['lower_first_premolar', 'lower_second_premolar'].map((n) => m.geometries.get(`${n}_${other}`)!.boundingBox!);
  const barrel = pm[0].getCenter(new THREE.Vector3()).add(pm[1].getCenter(new THREE.Vector3())).multiplyScalar(0.5);
  barrel.y = Math.max(pm[0].max.y, pm[1].max.y) + 0.6;
  if (!lm) return { path: null, checks: [{ layer: 'mechanics' as const, what: 'needle: no mandibular foramen landmark', ok: false }] };
  const fo = new THREE.Vector3(...lm.position);
  // candidate tips: beside the nerve where it runs to the foramen (from the foramen up to 1 cm above it), moved
  // 1–3 mm towards the midline (the side the needle comes from); the first with a clear path wins
  const medial = new THREE.Vector3(side === 'left' ? -1 : 1, 0, 0);
  const tmp = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 };
  const inBone = insideOf(m.bvh('mandible'));
  const ianG = m.geometries.get(`inferior_alveolar_nerve_${side}`)!.getAttribute('position');
  const ianPts = Array.from({ length: ianG.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(ianG, i))
    .filter((p) => p.distanceTo(fo) < 1.2 && p.y >= fo.y - 0.05)
    .sort((a2, b2) => Math.abs(a2.y - fo.y - 0.4) - Math.abs(b2.y - fo.y - 0.4));
  let best: { tip: THREE.Vector3; dIan: number; dLing: number } | null = null;
  search: for (const p of ianPts.filter((_, i) => i % 3 === 0))
    for (const off of [0.15, 0.2, 0.25, 0.3])
      for (const lift of [0, 0.1, -0.1]) {
        const tip = p.clone().addScaledVector(medial, off).add(new THREE.Vector3(0, lift, 0));
        if (inBone(tip)) continue;
        ian.closestPointToPoint(tip, tmp);
        const dIan = tmp.distance;
        lingual.closestPointToPoint(tip, tmp);
        const dLing = tmp.distance;
        if (dIan < 0.1 || dIan > 0.3 || dLing < 0.05) continue;
        const dir = tip.clone().sub(barrel).normalize();
        const seg = new THREE.Line3(tip.clone().addScaledVector(dir, -2.5), tip);
        const g = new THREE.CylinderGeometry(0.02, 0.02, seg.distance(), 6).translate(0, seg.distance() / 2, 0);
        const mtx = new THREE.Matrix4().compose(seg.start, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir), new THREE.Vector3(1, 1, 1));
        if (obstacles.some((o) => o.box.intersectsBox(new THREE.Box3().setFromPoints([seg.start, seg.end])) && o.bvh.intersectsGeometry(g, mtx))) continue;
        best = { tip, dIan, dLing };
        break search;
      }
  if (!best) {
    checks.push({ layer: 'mechanics', what: 'needle: no clear path to the pterygomandibular space', ok: false });
    return { path: null, checks };
  }
  const dir = best.tip.clone().sub(barrel).normalize();
  const entry = best.tip.clone().addScaledVector(dir, -2.5);
  checks.push({ layer: 'mechanics', what: 'needle reaches the pterygomandibular space without touching bone or teeth (25 mm inserted)', ok: true });
  checks.push({ layer: 'anatomy', what: 'needle tip ↔ inferior alveolar nerve (1–3 mm: close, not in it)', ok: best.dIan >= 0.1 && best.dIan <= 0.3, value: best.dIan * 10, unit: 'mm' });
  checks.push({ layer: 'anatomy', what: 'needle tip ↔ lingual nerve', ok: best.dLing >= 0.05, value: best.dLing * 10, unit: 'mm' });
  void toothC;
  return { path: { entry, tip: best.tip, barrel }, checks };
}

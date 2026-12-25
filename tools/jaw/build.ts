// Builds the jaw-movement data from the atlas model and checks it:  npm run jaw
//   → src/atlas/jaw.json      condyles, glide path along the real articular eminence, incisal point, ranges
//   → public/models/jaw.bin   how firmly every vertex hangs on the mandible (0 = skull … 255 = mandible), for the
//                             structures that move or stretch with it
// The motion is set to values reported for healthy adults: ≈ 33° of rotation and ≈ 12 mm of condylar glide at widest
// opening (sources: docs/JAW.md); the opening between the front teeth, ≈ 47 mm, comes out of the model.
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { ROOT, Model } from '../scene/model.ts';
import { incisorAt, jawMotion, type JawData, type JawPose } from '../../src/atlas/jawMotion.ts';

const m = await Model.load();
const V = (a: readonly number[] | ArrayLike<number>, i = 0) => new THREE.Vector3(a[i], a[i + 1], a[i + 2]);
const pts = (id: string, step = 1) => {
  const p = m.geometries.get(id)!.getAttribute('position').array, out: THREE.Vector3[] = [];
  for (let i = 0; i < p.length / 3; i += step) out.push(V(p, 3 * i));
  return out;
};
const checks: { ok: boolean; what: string }[] = [];
const check = (ok: boolean, what: string) => checks.push({ ok, what });

// ---- the condyle: the head of the mandible (its top centimetre)
const mand = pts('mandible');
const head = mand.filter((v) => v.x > 3.3 && v.z < -2.9 && v.y > 3.35);
const box = new THREE.Box3().setFromPoints(head);
const top = box.max.y;
// centre of curvature of the head seen from the side: half its front-to-back depth below its top
const depth = (box.max.z - box.min.z) / 2;
const condyle = new THREE.Vector3((box.min.x + box.max.x) / 2, top - depth * 0.85, (box.min.z + box.max.z) / 2);
const inc = pts('lower_medial_incisor_left');
const incisor = inc.reduce((a, b) => (b.y > a.y ? b : a)).clone();
const upInc = pts('upper_medial_incisor_left').reduce((a, b) => (b.y < a.y ? b : a)).clone();

// ---- the glide: moved forwards step by step, the condyle goes down until the room between it and the temporal bone is
// again at least the disc's thinnest part (which lies on the slope of the eminence at rest). Measured straight up on three
// slices through the middle of the joint; the condyle's top turns with the jaw.
const temporal = m.bvh('temporal_bone_left'), mandBvh = m.bvh('mandible');
const target = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 };
const UP = new THREE.Vector3(0, 1, 0);
const boneAt = (x: number, z: number) => temporal.raycastFirst(new THREE.Ray(new THREE.Vector3(x, 2.5, z), UP), THREE.DoubleSide)?.point.y ?? Infinity;
const headTop: THREE.Vector3[] = [];
for (const x of [4.35, 4.5, 4.65])
  for (let z = -3.9; z <= -3.0; z += 0.05) {
    const h = mandBvh.raycastFirst(new THREE.Ray(new THREE.Vector3(x, 6, z), UP.clone().negate()), THREE.DoubleSide);
    if (h && h.point.y > 3.3) headTop.push(h.point.clone());
  }
const gapAt = (dz: number, dy: number, turn: number) => {
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), turn);
  return Math.min(...headTop.map((v) => {
    const p = v.clone().sub(condyle).applyQuaternion(q).add(condyle).add(new THREE.Vector3(0, -dy, dz));
    return boneAt(v.x, p.z) - p.y;
  }));
};
const rest = gapAt(0, 0, 0);
const LMAX = 1.25, N = 25, TURN = 0.576; // 33°
const raw: number[] = [];
for (let i = 0; i <= N; i++) {
  const s = (LMAX * i) / N;
  let dy = i ? Math.max(0, raw[i - 1] - 0.03) : 0; // (past the crest it hardly rises again)
  while (gapAt(s, dy, TURN * Math.min(1, s / 1.19)) < rest && dy < 1.2) dy += 0.005;
  raw.push(i ? dy : 0);
}
// smooth, never closer than measured
let sm = raw.slice();
for (let it = 0; it < 8; it++) sm = sm.map((v, i) => (i === 0 ? 0 : Math.max(raw[i] - 0.03, ((sm[i - 1] ?? v) + 2 * v + (sm[i + 1] ?? v)) / 4)));
const glidePath = sm.map((dy, i): [number, number] => [+((LMAX * i) / N).toFixed(4), +dy.toFixed(4)]);

const d: JawData = {
  condyle: condyle.toArray().map((x) => +x.toFixed(4)) as [number, number, number],
  incisor: incisor.toArray().map((x) => +x.toFixed(4)) as [number, number, number],
  path: glidePath,
  turn: TURN,
  glide: { open: 1.19, forward: 0.8, side: 0.9 },
  clear: { forward: 0, side: 0 },
};

// ---- the teeth: at the end of the forward and sideways movements they must pass each other
const upper = m.structures.filter((s) => s.fdi && s.fdi < 30 && s.fdi % 10 !== 8).map((s) => m.bvh(s.id));
const lowerPts = m.structures.filter((s) => s.fdi && s.fdi > 30 && s.fdi % 10 !== 8).flatMap((s) => pts(s.id, 2)).filter((v) => v.y > -2.2);
const inside = (b: MeshBVH, p: THREE.Vector3) => b.raycast(new THREE.Ray(p, new THREE.Vector3(0.31, 0.83, 0.47).normalize()), THREE.DoubleSide).length % 2 === 1;
const deepest = (j: JawPose) => {
  const M = jawMotion(d, j).matrix;
  let deep = 0;
  for (const v of lowerPts) {
    const p = v.clone().applyMatrix4(M);
    for (const b of upper) if (inside(b, p)) deep = Math.max(deep, b.closestPointToPoint(p, target)!.distance);
  }
  return deep;
};
const deepRest = deepest({ open: 0, forward: 0, side: 0 });
for (const k of ['forward', 'side'] as const) {
  // (checked along the whole way out, since the overbite is passed early)
  for (let a = 0; a < 0.2; a += 0.004) {
    d.clear[k] = +a.toFixed(4);
    const poses = [0.25, 0.5, 0.75, 1].map((t): JawPose => (k === 'forward' ? { open: 0, forward: t, side: 0 } : { open: 0, forward: 0, side: t }));
    if (Math.max(...poses.map(deepest)) <= Math.max(0.03, deepRest + 0.01)) break;
  }
}

// ---- what comes out
const between = (j: JawPose) => incisorAt(d, j).distanceTo(incisor) * 10;
const wide = incisorAt(d, { open: 1, forward: 0, side: 0 });
const gapTeeth = wide.distanceTo(upInc) * 10;
check(rest > 0.05 && rest < 0.4, `condyle ↔ temporal bone at rest ${(rest * 10).toFixed(1)} mm (the disc's room)`);
check(Math.max(...glidePath.map((p) => p[1])) > 0.25, `glide path goes down ${(Math.max(...glidePath.map((p) => p[1])) * 10).toFixed(1)} mm along the eminence (steepness ${((Math.atan2(glidePath[12][1], glidePath[12][0]) * 180) / Math.PI).toFixed(0)}° over its first half)`);
check(gapTeeth >= 40 && gapTeeth <= 55, `wide open: ${gapTeeth.toFixed(1)} mm between the front teeth (normal 40–50 mm), ${((TURN * 180) / Math.PI).toFixed(0)}° rotation, 11.9 mm glide`);
check(between({ open: 0, forward: 1, side: 0 }) > 6, `forwards: lower front teeth ${between({ open: 0, forward: 1, side: 0 }).toFixed(1)} mm`);
const sd = incisorAt(d, { open: 0, forward: 0, side: 1 });
check((sd.x - incisor.x) * 10 > 6 && (sd.x - incisor.x) * 10 < 13, `sideways: lower front teeth ${((sd.x - incisor.x) * 10).toFixed(1)} mm to the left; right condyle glides 9 mm, left one turns (${(jawMotion(d, { open: 0, forward: 0, side: 1 }).left.distanceTo(condyle) * 10).toFixed(1)} mm)`);
// the room for the disc stays, over the whole range of movements
let worst = Infinity;
for (const o of [0, 0.25, 0.5, 0.75, 1]) for (const f of [0, 0.5, 1]) for (const s of [-1, 0, 1]) {
  const M = jawMotion(d, { open: o, forward: f, side: s }).matrix;
  for (const v of headTop) {
    const p = v.clone().applyMatrix4(M);
    worst = Math.min(worst, boneAt(p.x, p.z) - p.y);
  }
}
check(worst > 0.04, `room between the left condyle and the bone over the whole range of movements: at least ${(worst * 10).toFixed(1)} mm (rest ${(rest * 10).toFixed(1)} mm)`);
check(d.clear.forward < 0.15 && d.clear.side < 0.15, `teeth pass each other with ${((d.clear.forward * 180) / Math.PI).toFixed(1)}° (forwards) and ${((d.clear.side * 180) / Math.PI).toFixed(1)}° (sideways) of opening`);

// ---- the disc: it rides on the condyle and glides along the bone; where the room changes shape it tips. For each glide the
// place where it cuts least into the bone above and the condyle below (its own shape stays: it is not squeezed).
{
  const dv = pts('articular_disc_of_temporomandibular_joint_left').filter((v) => Math.abs(v.x - condyle.x) < 0.5);
  const cy = condyle.clone();
  const cond = (x: number, z: number, M: THREE.Matrix4, inv: THREE.Matrix4) => {
    // top of the moved condyle at (x, z): the moved ray meets the resting mesh
    const o = new THREE.Vector3(x, 6, z).applyMatrix4(inv), t = new THREE.Vector3(x, 0, z).applyMatrix4(inv).sub(o).normalize();
    const h = mandBvh.raycastFirst(new THREE.Ray(o, t), THREE.DoubleSide);
    return h ? h.point.clone().applyMatrix4(M).y : -Infinity;
  };
  const table: [number, number, number][] = [];
  let prev = [0, 0, 0];
  let worstCut = 0;
  for (let i = 0; i <= 12; i++) {
    const g = (LMAX * i) / 12;
    // the opening at which the condyle has glided that far
    let o = 0;
    while (o < 1 && jawMotion(d, { open: o, forward: 0, side: 0 }).glideL < g) o += 0.01;
    const M = jawMotion(d, { open: Math.min(1, o), forward: 0, side: 0 }).matrix, inv = M.clone().invert();
    let best = { c: Infinity, p: [0, 0, 0], cut: 0 };
    for (let k = 0.5; k <= 1.001; k += 0.05)
      for (let phi = -0.6; phi <= 0.61; phi += 0.06)
        for (let dy = 0; dy <= 0.5; dy += 0.025) {
          const dz = k * g;
          if (i && Math.abs(phi - prev[2]) > 0.2) continue;
          let cut = 0;
          const cs = Math.cos(phi), sn = Math.sin(phi);
          for (const v of dv) {
            const y0 = v.y - cy.y, z0 = v.z - cy.z;
            const y = cy.y + y0 * cs - z0 * sn - dy, z = cy.z + y0 * sn + z0 * cs + dz;
            const up = y - boneAt(v.x, z), dn = cond(v.x, z, M, inv) - y;
            if (up > 0 && up < 1) cut += up * up;
            if (dn > 0 && dn < 0.6) cut += dn * dn;
          }
          const c = cut / dv.length + 0.002 * (phi * phi) + 0.002 * (phi - prev[2]) ** 2 + 0.002 * (k - 0.75) ** 2;
          if (c < best.c) best = { c, p: [dz, dy, phi], cut: Math.sqrt(cut / dv.length) };
          if (!i) phi = 9;
        }
    if (!i) best = { c: 0, p: [0, 0, 0], cut: 0 };
    table.push(best.p.map((x) => +x.toFixed(4)) as [number, number, number]);
    prev = best.p;
    worstCut = Math.max(worstCut, best.cut);
  }
  for (let it = 0; it < 2; it++) for (let i = 1; i < 12; i++) table[i] = [0, 1, 2].map((k) => +((table[i - 1][k] + 2 * table[i][k] + table[i + 1][k]) / 4).toFixed(4)) as [number, number, number];
  d.disc = table;
  check(worstCut < 0.12, `disc: glides ${(table[11][0] * 10).toFixed(1)} mm while the condyle glides ${((LMAX * 110) / 12).toFixed(1)} mm, tips ${((table[11][2] * 180) / Math.PI).toFixed(0)}°; cuts at most ${(worstCut * 10).toFixed(1)} mm (mean) into bone or condyle`);
}

// ---- how firmly each vertex hangs on the mandible
const merge = (ids: string[]) => {
  const pos: number[] = [], ix: number[] = [];
  for (const id of ids) {
    const g = m.geometries.get(id);
    if (!g) continue;
    const o = pos.length / 3;
    pos.push(...(g.getAttribute('position').array as Float32Array));
    ix.push(...Array.from(g.getIndex()!.array).map((i) => i + o));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(ix);
  return new MeshBVH(g);
};
const mandB = m.bvh('mandible');
const fixedBones = m.structures.filter((s) => s.system === 'bones' && s.id !== 'mandible').map((s) => s.id);
const fixedB = merge(fixedBones);
const hyoidB = m.bvh('hyoid_bone');
const dist = (b: MeshBVH, p: THREE.Vector3) => b.closestPointToPoint(p, target)!.distance;
const ids = (re: RegExp) => m.structures.filter((s) => re.test(s.id)).map((s) => s.id);
// muscles with known attachment patches: fibres stretch evenly from the origin to the insertion
const between2 = (a: MeshBVH, b: MeshBVH) => (p: THREE.Vector3) => {
  const x = dist(a, p), y = dist(b, p);
  return x / Math.max(1e-6, x + y);
};
const special = (id: string): ((p: THREE.Vector3) => number) | null => {
  const side = /_right$/.test(id) ? 'right' : 'left';
  const at = (re: string) => ids(new RegExp(`^${re}.*_${side}$`));
  if (/masseter/.test(id)) return between2(merge(at('masseter_origin')), merge(at('masseter_insertion')));
  if (/^medial_pterygoid_muscle/.test(id)) return between2(merge(at('medial_pterygoid_muscle_origin')), merge(at('medial_pterygoid_muscle_insertion')));
  if (/^temporalis_muscle/.test(id)) return between2(merge(at('temporalis_muscle_origin')), merge(at('temporalis_muscle_insertion')));
  if (/head_of_lateral_pterygoid/.test(id)) return between2(merge(at('lateral_pterygoid_muscle_origin')), mandB);
  if (/^anterior_belly_of_digastric/.test(id)) return between2(hyoidB, merge(at('anterior_belly_of_digastric_muscle_insertion')));
  if (/^(mylohyoid|geniohyoid)_muscle/.test(id)) return between2(hyoidB, mandB);
  return null;
};
const RIGID = /^(mandible$|lower_.*|(masseter|medial_pterygoid_muscle|temporalis_muscle|anterior_belly_of_digastric_muscle|geniohyoid_muscle)_insertion|(mylohyoid_muscle|mentalis_muscle|depressor_labii_inferioris|depressor_anguli_oris|geniohyoid_muscle)_origin|incisive_nerve|mental_nerve|submental)/;
const out: { id: string; offset: number; count: number }[] = [];
const bytes: number[] = [];
const occl = (incisor.y + upInc.y) / 2;
for (const s of m.structures) {
  const p = m.geometries.get(s.id)?.getAttribute('position');
  if (!p || (s.system === 'bones' && s.id !== 'mandible' && s.id !== 'hyoid_bone') || (s.fdi && s.fdi < 30)) continue;
  if (s.id === 'hyoid_bone') continue;
  const rigid = RIGID.test(s.id) || (s.fdi ?? 0) > 30;
  const f = special(s.id);
  const w: number[] = [];
  let any = false;
  for (let i = 0; i < p.count; i++) {
    const v = V(p.array as ArrayLike<number>, 3 * i);
    let x: number;
    if (rigid) x = 1;
    else if (s.id === 'gingiva') x = v.y < occl ? 1 : 0;
    else if (/articular_disc/.test(s.id)) x = 2; // (moves with the condyle's glide only: the app treats it on its own)
    else if (f) x = f(v);
    else {
      const a = dist(mandB, v), b = Math.min(dist(fixedB, v), 9);
      // inside the bone (the nerve in its canal) it is the bone
      x = a < 0.9 && inside(mandB, v) ? 1 : a > 4 ? 0 : THREE.MathUtils.smoothstep(b / Math.max(1e-6, a + b), 0.25, 0.8);
    }
    if (x > 0.02) any = true;
    w.push(x === 2 ? 255 : Math.round(Math.min(1, Math.max(0, x)) * 255));
  }
  if (!any) continue;
  // even out along the surface (no kinks where the nearest bone changes)
  if (!rigid && s.id !== 'gingiva' && !/articular_disc/.test(s.id)) {
    const ix = m.geometries.get(s.id)!.getIndex()!;
    const key = new Map<string, number>(), rep: number[] = [];
    for (let i = 0; i < p.count; i++) {
      const k = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
      if (!key.has(k)) key.set(k, i);
      rep.push(key.get(k)!);
    }
    for (let it = 0; it < 6; it++) {
      const sum = new Float32Array(p.count), n = new Float32Array(p.count);
      for (let t = 0; t < ix.count; t += 3) {
        const q = [0, 1, 2].map((k) => rep[ix.getX(t + k)]);
        for (const a of q) for (const b of q) if (a !== b) { sum[a] += w[b]; n[a]++; }
      }
      for (let i = 0; i < p.count; i++) if (rep[i] === i && n[i]) w[i] = w[i] * 0.5 + (0.5 * sum[i]) / n[i];
      for (let i = 0; i < p.count; i++) w[i] = w[rep[i]];
    }
  }
  out.push({ id: s.id, offset: bytes.length, count: p.count });
  for (const x of w) bytes.push(Math.round(x));
}
const weightOf = (id: string) => out.find((o) => o.id === id)!;
check(out.length > 100, `${out.length} structures move or stretch with the jaw (${(bytes.length / 1024).toFixed(0)} KB of weights)`);
{
  const o = weightOf('superficial_part_of_masseter_left');
  const w = bytes.slice(o.offset, o.offset + o.count);
  check(Math.min(...w) < 40 && Math.max(...w) > 215, `masseter: ${Math.min(...w)}–${Math.max(...w)} from its origin to its insertion`);
}
fs.writeFileSync(path.join(ROOT, 'src/atlas/jaw.json'), JSON.stringify({ ...d, weights: out }));
fs.writeFileSync(path.join(ROOT, 'public/models/jaw.bin'), Buffer.from(bytes));
for (const c of checks) console.log(`  ${c.ok ? '✓' : '✗'} ${c.what}`);
if (checks.some((c) => !c.ok)) process.exitCode = 1;

// Pose search for the added lower third molar (38). Usage: node tools/scene/fit38.ts            (grid search)
//                                               node tools/scene/fit38.ts one θ s dx dy dz (score one pose)
// Scores are measured on the CURRENT head.glb 38 (restore the old glb first if re-fitting). Result goes into
// pipeline/derived.py pose_tooth(...).
// Search a rigid mesioangular pose for the approximate lower third molar (38) that sits in the mandible
// clear of the nerves. Prints the best transforms (atlas frame, cm) for pipeline/derived.py.
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { Model } from './model.ts';
const m = await Model.load();
const ID = 'lower_third_molar_tooth_left';
const g = m.geometries.get(ID)!;
const pos = g.getAttribute('position');
const all: THREE.Vector3[] = [];
for (let i = 0; i < pos.count; i++) all.push(new THREE.Vector3().fromBufferAttribute(pos, i));
const step = Math.max(1, Math.floor(all.length / 600));
const pts = all.filter((_, i) => i % step === 0);
const c = g.boundingBox!.getCenter(new THREE.Vector3());
const gFull = g.clone();
(gFull as THREE.BufferGeometry & { boundsTree?: MeshBVH }).boundsTree = new MeshBVH(gFull);
const B = new THREE.Vector3(0.917, 0, 0.398).normalize(); // buccal axis of 38
const mand = m.bvh('mandible');
const keep = (id: string) => m.bvh(id);
const NERVES = ['lingual_nerve_left', 'inferior_alveolar_nerve_left', 'nerve_to_mylohyoid_muscle_left', 'inferior_alveolar_artery_left'];
const OUTSIDE = ['facial_vein_left', 'facial_artery_left', 'submandibular_gland_left', 'mylohyoid_muscle_left', 'deep_part_of_masseter_left'];
const top37 = m.geometries.get('lower_second_molar_tooth_left')!.boundingBox!.max.y;
const tmp = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 } as any;
const minDist = (id: string, vs: THREE.Vector3[], stop = 0) => {
  let d = Infinity;
  for (const v of vs) { const r = keep(id).closestPointToPoint(v, tmp, 0, d); if (r && r.distance < d) d = r.distance; if (d <= stop) break; }
  return d;
};
const dirX = new THREE.Vector3(1, 0, 0);
const inside = (v: THREE.Vector3) => mand.raycast(new THREE.Ray(v, dirX), THREE.DoubleSide).length % 2 === 1;
export function pose(theta: number, s: number, t: THREE.Vector3) {
  const M = new THREE.Matrix4().makeTranslation(c.x + t.x, c.y + t.y, c.z + t.z)
    .multiply(new THREE.Matrix4().makeRotationAxis(B, theta * Math.PI / 180))
    .multiply(new THREE.Matrix4().makeScale(s, s, s))
    .multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z));
  return M;
}
function evalPose(theta: number, s: number, t: THREE.Vector3, verbose = false) {
  const M = pose(theta, s, t);
  const vs = pts.map((p) => p.clone().applyMatrix4(M));
  // long axis (apical→occlusal) after rotation
  const ax = new THREE.Vector3(0, 1, 0).applyAxisAngle(B, theta * Math.PI / 180);
  const cc = c.clone().add(t);
  const proj = vs.map((v) => v.clone().sub(cc).dot(ax));
  const lo = Math.min(...proj), hi = Math.max(...proj);
  const root = vs.filter((_, i) => proj[i] < lo + 0.55 * (hi - lo));
  const rootOut = root.filter((v) => !inside(v)).length / root.length;
  const allOut = vs.filter((v) => !inside(v)).length / vs.length;
  const dN = Object.fromEntries(NERVES.map((id) => [id, minDist(id, vs)]));
  const dO = Math.min(...OUTSIDE.map((id) => minDist(id, vs)));
  const d37 = minDist('lower_second_molar_tooth_left', vs);
  // teeth may touch but never pass through each other (whole mesh, not the sample)
  const overlap37 = keep('lower_second_molar_tooth_left').intersectsGeometry(gFull, M);
  const topY = Math.max(...vs.map((v) => v.y));
  const r = { theta, s, t: t.toArray().map((x) => +x.toFixed(2)), rootOut: +rootOut.toFixed(2), allOut: +allOut.toFixed(2),
    lingual: +(dN.lingual_nerve_left * 10).toFixed(2), ian: +(dN.inferior_alveolar_nerve_left * 10).toFixed(2),
    mylo: +(dN.nerve_to_mylohyoid_muscle_left * 10).toFixed(2), iaa: +(dN.inferior_alveolar_artery_left * 10).toFixed(2),
    overlap37, outsideStructs: +(dO * 10).toFixed(2), d37: +(d37 * 10).toFixed(2), below37: +((top37 - topY) * 10).toFixed(1) };
  const pen = (overlap37 ? 50 : 0) + 10 * Math.max(0, 0.15 - dN.lingual_nerve_left) + 10 * Math.max(0, 0.1 - dN.inferior_alveolar_nerve_left)
    + 5 * Math.max(0, 0.05 - dN.inferior_alveolar_artery_left) + 5 * Math.max(0, 0.05 - dN.nerve_to_mylohyoid_muscle_left)
    + 5 * Math.max(0, 0.05 - dO) + 3 * rootOut + 1 * allOut + 3 * Math.abs(d37 - 0.03) + 0.5 * Math.abs(top37 - topY - 0.3) + 20 * Math.max(0, topY - (top37 - 0.15));
  return { pen, r };
}
const res: { pen: number; r: any }[] = [];
const args = process.argv.slice(2);
if (args[0] === 'one') {
  const [th, s, x, y, z] = args.slice(1).map(Number);
  console.log(evalPose(th, s, new THREE.Vector3(x, y, z)).r);
} else if (args[0] === 'delta') {
  // small corrections to the current pose
  for (const theta of [-8, -4, 0, 4, 8]) for (let dx = -0.15; dx <= 0.151; dx += 0.05) for (let dy = -0.1; dy <= 0.201; dy += 0.05) for (let dz = -0.25; dz <= 0.051; dz += 0.05)
    res.push(evalPose(theta, 1, new THREE.Vector3(dx, dy, dz)));
  res.sort((a, b) => a.pen - b.pen);
  for (const x of res.slice(0, 10)) console.log(x.pen.toFixed(3), JSON.stringify(x.r));
} else {
  for (const theta of [35, 45, 55, 65]) for (const s of [0.85, 0.92])
    for (let dx = 0; dx <= 0.61; dx += 0.1) for (let dy = 0; dy <= 0.61; dy += 0.1) for (let dz = -0.6; dz <= 0.41; dz += 0.1) {
      res.push(evalPose(theta, s, new THREE.Vector3(dx, dy, dz)));
    }
  res.sort((a, b) => a.pen - b.pen);
  for (const x of res.slice(0, 12)) console.log(x.pen.toFixed(3), JSON.stringify(x.r));
}

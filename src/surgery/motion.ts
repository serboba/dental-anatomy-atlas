// Rigid motions of surgery pieces — one definition for the collision checks (tools/surgery/mechanics.ts) and
// the animation (src/atlas/SurgeryLayer.tsx), so what is checked is exactly what is shown.
import * as THREE from 'three';
import type { Vec3 } from '../anatomy/frame';

export interface Motion {
  offsets: Vec3[];
  axis: Vec3;
  degrees: number;
}

/** Pose (as a matrix) at progress s ∈ [0, 1]: moved along the offsets, turned about `axis` through `pivot`
 *  (the turn is complete by s = 0.625, while the piece is still close to its place). */
export function poseAt(mo: Motion, pivot: THREE.Vector3 | Vec3, s: number): THREE.Matrix4 {
  const pv = Array.isArray(pivot) ? new THREE.Vector3(...pivot) : pivot;
  const n = mo.offsets.length;
  const k = Math.min(n - 1.0001, Math.max(0, s * (n - 1)));
  const i = Math.floor(k);
  const a = new THREE.Vector3(...mo.offsets[i]);
  const b = new THREE.Vector3(...mo.offsets[Math.min(i + 1, n - 1)]);
  const off = a.lerp(b, k - i);
  const rot = new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(...mo.axis).normalize(), THREE.MathUtils.degToRad(mo.degrees * Math.min(1, s * 1.6)));
  return new THREE.Matrix4().makeTranslation(pv.x + off.x, pv.y + off.y, pv.z + off.z).multiply(rot).multiply(new THREE.Matrix4().makeTranslation(-pv.x, -pv.y, -pv.z));
}

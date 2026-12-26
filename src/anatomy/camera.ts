// One camera model for the app and the tools: where a guide step's camera stands, how the picture is shifted
// so the subject sits in the part of the screen not covered by the step card, and what a point projects to.
// The visibility checks (tools/surgery) use exactly this, so "visible in the check" means "visible in the app".
import * as THREE from 'three';
import type { Vec3 } from './frame';

export const FOV = 32;
/** the closest the camera comes during a procedure walkthrough (cm; OrbitControls minDistance) — kit cameras respect it */
export const MIN_DISTANCE_SURGERY = 1;

/** A screen layout: size and the parts covered by interface (px from each edge). */
export interface Layout {
  name: string;
  width: number;
  height: number;
  covered: { left: number; top: number; right: number; bottom: number };
}

/** Typical layouts while a guide runs: desktop card on the left, phone card at the bottom. */
export const LAYOUTS: Layout[] = [
  { name: 'desktop', width: 1280, height: 720, covered: { left: 432, top: 70, right: 0, bottom: 30 } },
  { name: 'phone', width: 440, height: 956, covered: { left: 0, top: 70, right: 0, bottom: 440 } }, // 0.46 × 956
];

/** Distance at which a sphere of `radius` fills the free part of the layout. */
export function fitDistance(radius: number, layout: Layout, fov = FOV) {
  const f = THREE.MathUtils.degToRad(fov);
  const freeW = Math.max(1, layout.width - layout.covered.left - layout.covered.right - 40);
  const freeH = Math.max(1, layout.height - layout.covered.top - layout.covered.bottom);
  // vertical field of the free area
  const fH = 2 * Math.atan(Math.tan(f / 2) * (freeH / layout.height));
  const aspect = freeW / freeH;
  const fitH = radius / Math.sin(fH / 2);
  const fitW = radius / Math.sin(Math.atan(Math.tan(fH / 2) * aspect));
  return Math.max(fitH, fitW) * 1.05;
}

/** Camera for a guide step: look at the box's centre from direction `dir`, far enough to fit it. */
export function frameBox(min: Vec3, max: Vec3, dir: Vec3, minRadius: number, layout: Layout): { position: Vec3; target: Vec3 } {
  const c = new THREE.Vector3(...min).add(new THREE.Vector3(...max)).multiplyScalar(0.5);
  const radius = Math.max(new THREE.Vector3(...max).sub(new THREE.Vector3(...min)).length() / 2, minRadius);
  const p = c.clone().addScaledVector(new THREE.Vector3(...dir).normalize(), fitDistance(radius, layout) * 1.08);
  return { position: [p.x, p.y, p.z], target: [c.x, c.y, c.z] };
}

/** Shift (px) that moves the centre of the picture into the centre of the free area. */
export function viewShift(layout: Layout) {
  const { left, right, top, bottom } = layout.covered;
  return { x: (left - right) / 2, y: (top - bottom) / 2 };
}

/** A three.js camera for a pose in a layout (with the same view offset the app applies). */
export function makeCamera(pose: { position: Vec3; target: Vec3 }, layout: Layout): THREE.PerspectiveCamera {
  const cam = new THREE.PerspectiveCamera(FOV, layout.width / layout.height, 0.1, 500);
  cam.position.set(...pose.position);
  cam.lookAt(new THREE.Vector3(...pose.target));
  const s = viewShift(layout);
  cam.setViewOffset(layout.width, layout.height, -s.x, -s.y, layout.width, layout.height);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
  return cam;
}

/** Screen position (px) of a point, and whether it lies in the free (uncovered) part of the screen. */
export function project(p: Vec3, cam: THREE.PerspectiveCamera, layout: Layout) {
  const v = new THREE.Vector3(...p).project(cam);
  const x = ((v.x + 1) / 2) * layout.width;
  const y = ((1 - v.y) / 2) * layout.height;
  const c = layout.covered;
  const inFront = v.z < 1 && v.z > -1;
  const free = inFront && x >= c.left && x <= layout.width - c.right && y >= c.top && y <= layout.height - c.bottom;
  return { x, y, inFront, free };
}

/** A camera chosen for a subject, independent of the screen: look at `centre` from direction `dir`, standing
 *  far enough that a sphere of `radius` fills the free part of whatever layout shows it. */
export interface View {
  centre: Vec3;
  dir: Vec3;
  radius: number;
}

/** Close-ups stand back a little, so the neighbours stay in the picture and one knows where one is — but no further
 *  than the size rule of the visibility check allows (subject ≥ 20 % of the free picture). */
const standBack = (r: number) => Math.max(r, Math.min(0.55, r * 1.16));

export function viewPose(v: View, layout: Layout): { position: Vec3; target: Vec3 } {
  const d = new THREE.Vector3(...v.dir).normalize();
  const p = new THREE.Vector3(...v.centre).addScaledVector(d, fitDistance(standBack(v.radius), layout));
  return { position: [p.x, p.y, p.z], target: v.centre };
}

/** Which of the checked layouts a live screen is (phones and narrow windows use the bottom card). */
export function layoutClass(width: number): 'phone' | 'desktop' {
  return width <= 1100 ? 'phone' : 'desktop';
}

/** The live screen while a guide runs, as one of the checked layouts. On a phone the 3D canvas is only the upper part of
 *  the screen (its lower edge lies under the card), so the layout is the WHOLE screen and the canvas shows its top:
 *  without this the card's height was taken off twice, and everything stood too small and too high. */
export function guideLayout(canvas: { width: number; height: number }, screenHeight: number, cardRight: number | null = null): Layout {
  const height = Math.max(canvas.height, layoutClass(canvas.width) === 'phone' ? screenHeight : 0);
  return { name: 'live', width: canvas.width, height, covered: guideCovered(canvas.width, height, cardRight) };
}

/** What a guide covers on a live screen — the same numbers as LAYOUTS, so checks and app agree. */
export function guideCovered(width: number, height: number, cardRight: number | null) {
  return layoutClass(width) === 'phone'
    ? { left: 0, top: 70, right: 0, bottom: Math.round(height * 0.46) }
    : { left: (cardRight ?? 416) + 16, top: 70, right: 0, bottom: 30 };
}

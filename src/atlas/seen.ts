// Exact visibility in the real renderer: how much of a target the viewer actually sees right now.
//
// The target is a PROBE (src/surgery/kit.ts SeenTarget: the same geometry the kit's visibility layer scores):
//   1. draw the live scene with the live camera, solid things only (see-through things — the ghosted skull,
//      translucent nerve bands — do not hide anything; the target's own drawn objects are left out), then draw the
//      probe in a flat marker colour against that depth: marker pixels = the parts of the target that are seen
//   2. draw the probe alone: the pixels it covers with nothing in front
//   3. the same, zoomed out ×2: which share of the target lies in the picture at all
// Pixels under the interface (the step card, label pills, buttons) count as not seen.
//   seen = seen pixels / pixels of the whole target
//   size = surface: √(seen pixels / free screen area); curve: bounding-box diagonal of the seen pixels / free diagonal
import * as THREE from 'three';

/** An object drawn by the app that belongs to the target (left out of what can hide it): whole, or one part of a
 *  mesh via its part switch (e.g. the flap of the tissue shell). */
export interface SeenPart {
  obj: THREE.Object3D;
  /** 0 normal, 1 hide the part, 2 only the part */
  part?: (mode: 0 | 1 | 2) => void;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const MARK = new THREE.Color(1, 0, 1);
const marker = (oneSided = false) =>
  new THREE.MeshBasicMaterial({ color: MARK, toneMapped: false, side: oneSided ? THREE.FrontSide : THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });

/** The probe as a drawable: a triangle surface, or a fixed-size marker (6 px) at each point of a curve — so a far
 *  point counts as much as a near one, as in the kit's model. */
export function probeObject(p: { geometry: THREE.BufferGeometry } | { pts: readonly (readonly number[])[] }, oneSided = false): THREE.Object3D {
  if ('geometry' in p) return new THREE.Mesh(p.geometry, marker(oneSided));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p.pts.flatMap((q) => [q[0], q[1], q[2]]), 3));
  return new THREE.Points(g, new THREE.PointsMaterial({ color: MARK, size: 6, sizeAttenuation: false, toneMapped: false }));
}

function seeThrough(o: THREE.Object3D) {
  const mats = ([] as THREE.Material[]).concat((o as THREE.Mesh).material ?? []);
  return mats.length > 0 && mats.every((m) => m.transparent && m.opacity < 0.75);
}

export function measureProbe(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, probe: THREE.Object3D, own: SeenPart[], ui: Rect[], free: Rect, shape: 'surface' | 'curve') {
  const el = gl.domElement;
  const W = el.clientWidth, H = el.clientHeight;
  const S = 0.5;
  const w = Math.max(1, Math.round(W * S)), h = Math.max(1, Math.round(H * S));
  const rt = new THREE.WebGLRenderTarget(w, h, { depthBuffer: true });
  // a curve lies ON a surface (the cut on the gum, the cut line on the tooth): move its points 0.2 mm towards the eye
  // so they do not tie with that surface in depth — the same tolerance as the kit's model
  if ((probe as THREE.Points).isPoints) {
    const pos = (probe as THREE.Points).geometry.getAttribute('position') as THREE.BufferAttribute;
    const eye = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld);
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      v.addScaledVector(eye.clone().sub(v).normalize(), 0.02);
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    pos.needsUpdate = true;
  }
  const probeScene = new THREE.Scene();
  probeScene.add(probe);
  probe.updateMatrixWorld(true);
  const prev = { rt: gl.getRenderTarget(), clear: gl.getClearColor(new THREE.Color()), alpha: gl.getClearAlpha(), auto: gl.autoClear };
  const read = () => {
    const buf = new Uint8Array(w * h * 4);
    gl.readRenderTargetPixels(rt, 0, 0, w, h, buf);
    return buf;
  };
  const isMark = (b: Uint8Array, k: number) => b[k] > 200 && b[k + 1] < 70 && b[k + 2] > 200 && b[k + 3] > 200;
  try {
    gl.setRenderTarget(rt);
    gl.setClearColor(0x000000, 0);
    gl.autoClear = false;
    // 1. solid scene, then the probe against its depth
    const hidden: THREE.Object3D[] = [];
    const ownObjs = new Set(own.filter((p) => !p.part).map((p) => p.obj));
    scene.traverse((o) => {
      const drawable = (o as THREE.Mesh).isMesh || (o as THREE.Line).isLine || (o as THREE.Points).isPoints;
      if (o.visible && (ownObjs.has(o) || (drawable && seeThrough(o)))) {
        o.visible = false;
        hidden.push(o);
      }
    });
    for (const p of own) p.part?.(1);
    gl.clear();
    gl.render(scene, camera);
    for (const o of hidden) o.visible = true;
    for (const p of own) p.part?.(0);
    gl.render(probeScene, camera);
    const A = read();
    // 2. the probe alone; 3. zoomed out
    gl.clear();
    gl.render(probeScene, camera);
    const C = read();
    const cam = camera as THREE.PerspectiveCamera;
    const zoom = cam.zoom;
    cam.zoom = zoom * 0.5;
    cam.updateProjectionMatrix();
    gl.clear();
    gl.render(probeScene, camera);
    const Z = read();
    cam.zoom = zoom;
    cam.updateProjectionMatrix();

    // pixel (px, py) of the render target → css px of the canvas (row 0 is the bottom)
    const covered = (px: number, py: number) => {
      const x = (px + 0.5) / S, y = H - (py + 0.5) / S;
      return ui.some((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
    };
    let vis = 0, cn = 0, x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    let zAll = 0, zIn = 0;
    for (let py = 0; py < h; py++)
      for (let px = 0; px < w; px++) {
        const k = 4 * (py * w + px);
        if (isMark(C, k)) cn++;
        if (isMark(Z, k)) {
          zAll++;
          if (px >= w / 4 && px < (3 * w) / 4 && py >= h / 4 && py < (3 * h) / 4) zIn++;
        }
        if (!isMark(A, k) || covered(px, py)) continue;
        vis++;
        x0 = Math.min(x0, px);
        x1 = Math.max(x1, px);
        y0 = Math.min(y0, py);
        y1 = Math.max(y1, py);
      }
    // a curve: which of its points lie in the picture at all, from their positions
    let inFrame = zAll ? zIn / zAll : 1;
    if (shape === 'curve' && (probe as THREE.Points).isPoints) {
      const pos = (probe as THREE.Points).geometry.getAttribute('position');
      let n = 0;
      const v = new THREE.Vector3();
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).project(camera);
        if (Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1 && v.z > -1 && v.z < 1) n++;
      }
      inFrame = pos.count ? n / pos.count : 1;
    }
    const whole = inFrame > 0 ? cn / inFrame : 0;
    const seen = whole > 0 ? Math.min(1, vis / whole) : 0;
    const size = shape === 'surface' ? Math.sqrt(vis / (S * S) / (free.w * free.h)) : vis > 1 ? Math.hypot((x1 - x0) / S, (y1 - y0) / S) / Math.hypot(free.w, free.h) : 0;
    const dump = (globalThis as unknown as { __seenDump?: unknown[] }).__seenDump;
    if (dump) dump.push({ w, h, A, C, Z });
    return { seen, size, inFrame };
  } finally {
    gl.setRenderTarget(prev.rt);
    gl.setClearColor(prev.clear, prev.alpha);
    gl.autoClear = prev.auto;
    rt.dispose();
    probeScene.remove(probe);
  }
}

/** Interface elements that cover the 3D view (css px, relative to the canvas). */
export function uiRects(canvas: HTMLElement): Rect[] {
  const c = canvas.getBoundingClientRect();
  const sel = '.atlas-guide, .atlas-guide-label, .atlas-brand, .atlas-about-btn, .atlas-guides-btn, .atlas-search-fab, .atlas-tabs, .atlas-credit';
  return [...document.querySelectorAll<HTMLElement>(sel)]
    .map((e) => e.getBoundingClientRect())
    .filter((r) => r.width > 0 && r.height > 0)
    .map((r) => ({ x: r.left - c.left, y: r.top - c.top, w: r.width, h: r.height }));
}

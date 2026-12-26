// What the instruments look like: their materials and the small studio the steel reflects (nothing is downloaded).
// Shared by the app (instruments.tsx) and the instrument pictures (pipeline/instrument_shots.mjs).
import * as THREE from 'three';
import { SURGERY_COLORS } from './systems';

/** What the steel reflects: a dim room, light above and dark below, with three soft lamps — so flat blades show an edge
 *  and round shanks a highlight, instead of one flat white. */
export function studio(): THREE.Scene {
  const sc = new THREE.Scene();
  const dome = new THREE.SphereGeometry(10, 32, 24);
  const col = new Float32Array(dome.getAttribute('position').count * 3);
  for (let i = 0; i < col.length / 3; i++) {
    const h = dome.getAttribute('position').getY(i) / 10;
    const l = 0.1 + 0.5 * Math.pow(Math.max(0, 0.5 + 0.5 * h), 1.6);
    col.set([l * 0.95, l, l * 1.04], 3 * i);
  }
  dome.setAttribute('color', new THREE.BufferAttribute(col, 3));
  sc.add(new THREE.Mesh(dome, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  const lamp = (x: number, y: number, z: number, w: number, h: number, e: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    (m.material as THREE.MeshBasicMaterial).color.setScalar(e);
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    sc.add(m);
  };
  lamp(4, 6, 4, 4, 1.6, 9);
  lamp(-6, 3, 2, 1.2, 5, 5);
  lamp(2, 2, -7, 5, 1, 4);
  return sc;
}

export type Look = 'steel' | 'satin' | 'glass' | 'rubber' | 'plastic' | 'gold' | 'hub' | 'blue' | 'thread';
const looks = new WeakMap<THREE.Texture, Record<Look, THREE.Material>>();
export function materials(env: THREE.Texture): Record<Look, THREE.Material> {
  let m = looks.get(env);
  if (!m) {
    const std = (color: string, metalness: number, roughness: number, envMapIntensity = 1) => new THREE.MeshStandardMaterial({ color, metalness, roughness, envMap: env, envMapIntensity });
    m = {
      steel: std(SURGERY_COLORS.steel, 1, 0.16, 0.95),
      satin: std(SURGERY_COLORS.steel, 1, 0.42, 0.85),
      glass: new THREE.MeshStandardMaterial({ color: SURGERY_COLORS.syringe, metalness: 0.1, roughness: 0.05, envMap: env, transparent: true, opacity: 0.35, depthWrite: false }),
      rubber: std(SURGERY_COLORS.stopper, 0, 0.6, 0.5),
      plastic: std(SURGERY_COLORS.plastic, 0, 0.4, 0.6),
      gold: std(SURGERY_COLORS.bur, 1, 0.35, 1.1),
      hub: std(SURGERY_COLORS.hub, 0, 0.4, 0.6),
      blue: new THREE.MeshStandardMaterial({ color: SURGERY_COLORS.cureLight, emissive: SURGERY_COLORS.cureLight, emissiveIntensity: 0.6, roughness: 0.2 }),
      thread: Object.assign(std(SURGERY_COLORS.suture, 0, 0.5, 0.5), { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 }),
    };
    looks.set(env, m);
  }
  return m;
}

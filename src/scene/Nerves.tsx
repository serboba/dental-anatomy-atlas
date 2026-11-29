import { useMemo } from 'react';
import * as THREE from 'three';
import type { StructureId } from '../content/types';
import { LM } from './data';
import { Part } from './Part';

const nerveMat = new THREE.MeshStandardMaterial({ color: '#f2c84b', roughness: 0.45, emissive: '#000' });
const ridgeMat = new THREE.MeshStandardMaterial({ color: '#2fb4c9', roughness: 0.4 });
const plateMat = new THREE.MeshStandardMaterial({
  color: '#7fd1de',
  roughness: 0.6,
  transparent: true,
  opacity: 0.55,
  side: THREE.DoubleSide,
  depthWrite: false,
});

function tube(points: THREE.Vector3[], radius: number, segments = 64) {
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
  return new THREE.TubeGeometry(curve, segments, radius, 10, false);
}

const NERVES: { id: StructureId; points: THREE.Vector3[]; r: number }[] = [
  { id: 'ian', points: LM.ian, r: 0.11 },
  { id: 'mental_nerve', points: LM.mentalNerve, r: 0.06 },
  { id: 'lingual_nerve', points: LM.lingualNerve, r: 0.1 },
  { id: 'long_buccal_nerve', points: LM.longBuccalNerve, r: 0.05 },
];

/** Schematic nerve courses (see pipeline/landmarks.py for the anatomy). */
export function Nerves() {
  const geoms = useMemo(() => NERVES.map((n) => ({ ...n, g: tube(n.points, n.r) })), []);
  return (
    <>
      {geoms.map((n) => (
        <Part key={n.id} id={n.id} geometry={n.g} material={nerveMat} />
      ))}
    </>
  );
}

/** Surface landmarks: external oblique ridge and the lingual cortical plate at 38. */
export function Landmarks() {
  const ridge = useMemo(() => tube(LM.externalObliqueRidge, 0.045), []);
  const plate = useMemo(() => {
    // Lingual part of the mucosa grid, pushed back onto the bone surface.
    const { nu, crestV, grid } = LM.mucosa;
    const i0 = 4, i1 = Math.min(nu - 1, 18), j0 = 2, j1 = crestV - 3;
    const cols = j1 - j0 + 1;
    const pos: number[] = [];
    for (let i = i0; i <= i1; i++)
      for (let j = j0; j <= j1; j++) {
        const [x, y, z] = grid[i][j];
        pos.push(x + 0.1, y, z);
      }
    const idx: number[] = [];
    for (let i = 0; i < i1 - i0; i++)
      for (let j = 0; j < cols - 1; j++) {
        const a = i * cols + j, b = a + 1, c = a + cols, d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }, []);
  return (
    <>
      <Part id="external_oblique_ridge" geometry={ridge} material={ridgeMat} />
      <Part id="lingual_plate" geometry={plate} material={plateMat} />
    </>
  );
}

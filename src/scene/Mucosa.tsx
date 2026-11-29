import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { SurgeryParams } from '../content/types';
import { LM } from './data';
import { Part } from './Part';
import { ease } from './useTweenedParams';

const { nu, nv, crestV, grid } = LM.mucosa;
const P = (i: number, j: number) => new THREE.Vector3(...grid[i][j]);

/** Triangulated sheet over grid columns j0..j1. */
function sheet(j0: number, j1: number) {
  const cols = j1 - j0 + 1;
  const pos = new Float32Array(nu * cols * 3);
  for (let i = 0; i < nu; i++)
    for (let j = j0; j <= j1; j++) pos.set(grid[i][j], (i * cols + (j - j0)) * 3);
  const idx: number[] = [];
  for (let i = 0; i < nu - 1; i++)
    for (let j = 0; j < cols - 1; j++) {
      const a = i * cols + j, b = a + 1, c = a + cols, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const mucosaMaterial = new THREE.MeshStandardMaterial({
  color: '#e58f8f',
  roughness: 0.55,
  side: THREE.DoubleSide,
  polygonOffset: true,
  polygonOffsetFactor: -1,
});

/**
 * Mucoperiosteum over the retromolar area and wisdom tooth.
 * The lingual part stays put; the buccal part is the flap, hinged along the
 * depth of the buccal vestibule and reflected outward as `flapOpen` goes 0 → 1.
 */
export function Mucosa({ live }: { live: React.MutableRefObject<SurgeryParams> }) {
  // Incision just lingual of the crest: the flap carries the crestal tissue buccally.
  const cut = crestV - 3;
  const fixedGeom = useMemo(() => sheet(0, cut), [cut]);
  const flapGeom = useMemo(() => sheet(cut, nv - 1), [cut]);
  const restFlap = useMemo(() => (flapGeom.attributes.position.array as Float32Array).slice(), [flapGeom]);

  // Hinge axis along the vestibule (last column)
  const hinge = useMemo(() => {
    const a = P(0, nv - 1);
    const b = P(nu - 1, nv - 1);
    const axis = b.clone().sub(a).normalize();
    // pick rotation sign that moves the crest edge buccally (+x)
    const test = P(Math.floor(nu / 2), cut).sub(a).applyAxisAngle(axis, 0.5).add(a);
    const sign = test.x > P(Math.floor(nu / 2), cut).x ? 1 : -1;
    return { a, axis, sign };
  }, [cut]);

  // Incision path: along the flap edge from distal of 37 back to the ramus.
  const incision = useMemo(() => {
    const pts = Array.from({ length: nu }, (_, i) => P(i, cut).addScaledVector(new THREE.Vector3(0, 1, 0), 0.01));
    return new THREE.CatmullRomCurve3(pts);
  }, [cut]);
  const incisionGeom = useMemo(() => new THREE.TubeGeometry(incision, 80, 0.018, 6, false), [incision]);
  const incisionMesh = useRef<THREE.Mesh>(null);

  // Suture positions: simple loops across the incision.
  const sutures = useMemo(() => {
    const n = 4;
    return Array.from({ length: n }, (_, k) => {
      const t = (k + 0.7) / (n + 0.4);
      const p = incision.getPointAt(t);
      const tan = incision.getTangentAt(t);
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), tan);
      return { p, q };
    });
  }, [incision]);
  const sutureRefs = useRef<(THREE.Mesh | null)[]>([]);
  const sutureGeom = useMemo(() => new THREE.TorusGeometry(0.09, 0.012, 6, 20), []);
  const sutureMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#2b3a8c', roughness: 0.4 }), []);

  const tmp = useMemo(() => new THREE.Vector3(), []);
  const lastOpen = useRef(-1);

  useFrame(() => {
    const L = live.current;
    // Flap reflection
    const open = ease(L.flapOpen);
    if (open !== lastOpen.current) {
      lastOpen.current = open;
      const pos = flapGeom.attributes.position as THREE.BufferAttribute;
      const cols = nv - cut;
      const maxAngle = THREE.MathUtils.degToRad(85);
      for (let i = 0; i < nu; i++)
        for (let j = 0; j < cols; j++) {
          const k = (i * cols + j) * 3;
          tmp.set(restFlap[k], restFlap[k + 1], restFlap[k + 2]);
          // Tissue near the hinge bends less than the free edge -> soft "peel".
          const w = 1 - j / (cols - 1);
          const ang = hinge.sign * maxAngle * open * (0.35 + 0.65 * w);
          tmp.sub(hinge.a).applyAxisAngle(hinge.axis, ang).add(hinge.a);
          pos.setXYZ(i * cols + j, tmp.x, tmp.y, tmp.z);
        }
      pos.needsUpdate = true;
      flapGeom.computeVertexNormals();
      flapGeom.computeBoundingSphere();
    }

    // Incision line draws progressively, hidden once sutured.
    if (incisionMesh.current) {
      const g = incisionMesh.current.geometry;
      const total = g.index ? g.index.count : 0;
      const n = Math.floor((ease(L.incision) * total) / 6) * 6;
      g.setDrawRange(0, n);
      incisionMesh.current.visible = L.incision > 0.01 && L.sutured < 0.95;
    }
    // Sutures appear one by one.
    sutureRefs.current.forEach((m, k) => {
      if (!m) return;
      const t = L.sutured * sutures.length - k;
      m.visible = t > 0;
      m.scale.setScalar(ease(Math.min(1, t)));
    });
  });

  return (
    <>
      <Part id="retromolar_mucosa" geometry={fixedGeom} material={mucosaMaterial} />
      <Part id="retromolar_mucosa" geometry={flapGeom} material={mucosaMaterial} />
      <mesh ref={incisionMesh} geometry={incisionGeom} raycast={() => null}>
        <meshBasicMaterial color="#b3001b" />
      </mesh>
      {sutures.map((s, k) => (
        <mesh
          key={k}
          ref={(m) => (sutureRefs.current[k] = m)}
          geometry={sutureGeom}
          material={sutureMat}
          position={s.p}
          quaternion={s.q}
          raycast={() => null}
        />
      ))}
    </>
  );
}

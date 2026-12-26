// The instruments of the procedures: modelled in Blender (pipeline/build_instruments.py → public/models/instruments.glb,
// our own work, MIT). Every instrument has its working tip at the origin and its handle along +Y; the angled ones
// (handpiece, forceps, curing light) leave the mouth along +Z. This file loads them and gives them their materials
// (steel needs something to reflect: a small studio is rendered into an environment map, nothing is downloaded).
import { useGLTF } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { Suspense, forwardRef, useMemo, type ReactNode } from 'react';
import * as THREE from 'three';
import { materials, studio, type Look } from './instrumentLook';

const URL_GLB = `${import.meta.env.BASE_URL}models/instruments.glb`;
const DRACO = `${import.meta.env.BASE_URL}draco/`;

const envs = new WeakMap<THREE.WebGLRenderer, THREE.Texture>();
/** A neutral studio to reflect (made once per renderer). */
export function useStudio(): THREE.Texture {
  const gl = useThree((s) => s.gl);
  return useMemo(() => {
    let t = envs.get(gl);
    if (!t) {
      const pm = new THREE.PMREMGenerator(gl);
      const room = studio();
      t = pm.fromScene(room, 0.02).texture;
      room.traverse((o) => {
        const x = o as THREE.Mesh;
        if (x.isMesh) {
          x.geometry.dispose();
          (x.material as THREE.Material).dispose();
        }
      });
      pm.dispose();
      envs.set(gl, t);
    }
    return t;
  }, [gl]);
}

type Nodes = Record<string, THREE.Object3D>;
/** three.js drops the dots of node names ("syringe.body" → "syringebody"). */
const ghosts = new WeakMap<THREE.Material, THREE.Material>();
/** The same material, see-through: for a handle that would otherwise stand between the viewer and the tooth. */
function ghostOf(m: THREE.Material): THREE.Material {
  let g = ghosts.get(m);
  if (!g) {
    g = m.clone();
    g.transparent = true;
    g.opacity = 0.28;
    ghosts.set(m, g);
  }
  return g;
}
const key = (part: string) => part.replace(/\./g, '');

function PartInner({ name, tint, ghost }: { name: string; tint?: THREE.Material; ghost?: boolean }) {
  const { nodes } = useGLTF(URL_GLB, DRACO) as unknown as { nodes: Nodes };
  const env = useStudio();
  const m = materials(env);
  const meshes = useMemo(() => {
    const out: THREE.Mesh[] = [];
    nodes[key(name)]?.traverse((o) => (o as THREE.Mesh).isMesh && out.push(o as THREE.Mesh));
    return out;
  }, [nodes, name]);
  return (
    <>
      {meshes.map((x, i) => {
        const look = tint ?? m[(x.material as THREE.Material).name as Look] ?? m.steel;
        return <mesh key={i} geometry={x.geometry} material={ghost ? ghostOf(look) : look} renderOrder={ghost ? 5 : 0} raycast={() => null} />;
      })}
    </>
  );
}

/** One modelled part (e.g. "syringe.body"), drawn at its own origin. */
export function Part({ name, tint, ghost }: { name: string; tint?: THREE.Material; ghost?: boolean }) {
  return (
    <Suspense fallback={null}>
      <PartInner name={name} tint={tint} ghost={ghost} />
    </Suspense>
  );
}

/** A group for an instrument, hidden until the animation shows it; `seen` tags it for the visibility check. */
export const Tool = forwardRef<THREE.Group, { seen: string; children: ReactNode }>(function Tool({ seen, children }, ref) {
  return (
    <group ref={ref} visible={false} userData={{ seen }}>
      {children}
    </group>
  );
});

/** Orientation with +Y along `up` and +Z as near as possible to `out`. */
export function toolQuat(up: THREE.Vector3, out: THREE.Vector3, q = new THREE.Quaternion()): THREE.Quaternion {
  const y = up.clone().normalize();
  const z = out.clone().addScaledVector(y, -out.dot(y));
  if (z.lengthSq() < 1e-8) z.set(y.y, -y.x, 0.01).addScaledVector(y, -z.dot(y));
  z.normalize();
  const x = new THREE.Vector3().crossVectors(y, z);
  return q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
}

export function preloadInstruments() {
  useGLTF.preload(URL_GLB, DRACO);
}

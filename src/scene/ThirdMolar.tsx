import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { SurgeryParams } from '../content/types';
import { META, SECTION } from './data';
import { Part } from './Part';
import { ease } from './useTweenedParams';

const smooth = (a: number, b: number, t: number) => ease((t - a) / (b - a));

/**
 * The impacted wisdom tooth (38), drawn as two clipped copies (crown / roots)
 * so it can be sectioned with a bur and delivered in pieces.
 * Inside faces are rendered in dentin colour, so the cut looks solid.
 */
export function ThirdMolar({
  geometry,
  live,
}: {
  geometry: THREE.BufferGeometry;
  live: React.MutableRefObject<SurgeryParams>;
}) {
  const crownGroup = useRef<THREE.Group>(null);
  const rootGroup = useRef<THREE.Group>(null);

  const { crownMat, rootMat, crownPlane, rootPlane, follicleMat, folliclePlane } = useMemo(() => {
    const crownPlane = new THREE.Plane();
    const rootPlane = new THREE.Plane();
    const folliclePlane = new THREE.Plane();
    const base = {
      color: '#f4efe2',
      roughness: 0.35,
      metalness: 0.0,
      side: THREE.DoubleSide,
    } as const;
    const crownMat = new THREE.MeshStandardMaterial({ ...base, clippingPlanes: [crownPlane] });
    const rootMat = new THREE.MeshStandardMaterial({ ...base, clippingPlanes: [rootPlane] });
    // Back faces (visible only through the cut) in dentin yellow:
    for (const m of [crownMat, rootMat]) {
      m.onBeforeCompile = (s) => {
        s.fragmentShader = s.fragmentShader.replace(
          '#include <color_fragment>',
          '#include <color_fragment>\nif (!gl_FrontFacing) diffuseColor.rgb = vec3(0.86, 0.74, 0.5);',
        );
      };
      m.customProgramCacheKey = () => 'dentin-backface';
    }
    const follicleMat = new THREE.MeshStandardMaterial({
      color: '#f2b8a0',
      transparent: true,
      opacity: 0.35,
      roughness: 0.8,
      depthWrite: false,
      clippingPlanes: [folliclePlane],
    });
    return { crownMat, rootMat, crownPlane, rootPlane, follicleMat, folliclePlane };
  }, []);

  // Follicle: the crown slightly inflated around the tooth centre.
  const follicleGeom = useMemo(() => {
    const g = geometry.clone();
    const c = META.t38Center;
    g.translate(-c.x, -c.y, -c.z);
    g.scale(1.1, 1.1, 1.1);
    g.translate(c.x, c.y, c.z);
    return g;
  }, [geometry]);

  const tmp = useMemo(() => ({ crownT: new THREE.Vector3(), rootT: new THREE.Vector3(), p: new THREE.Vector3() }), []);

  useFrame(() => {
    const L = live.current;
    const n = SECTION.normal;
    const gap = 0.05 * ease(L.crownSectioned); // half-width of the bur cut (cm)

    // Crown delivery: slide along the long axis, then lift out occlusally + buccally.
    const co = L.crownOut;
    tmp.crownT
      .set(0, 0, 0)
      .addScaledVector(n, 0.35 * smooth(0, 0.4, co))
      .add(new THREE.Vector3(0.6, 1.6, 0.2).multiplyScalar(smooth(0.3, 1, co)));
    // Roots: tipped into the space left by the crown, then delivered.
    const ro = L.rootsOut;
    tmp.rootT
      .set(0, 0, 0)
      .addScaledVector(n, 0.55 * smooth(0, 0.5, ro))
      .add(new THREE.Vector3(0.5, 1.7, 0.4).multiplyScalar(smooth(0.4, 1, ro)));

    crownGroup.current?.position.copy(tmp.crownT);
    rootGroup.current?.position.copy(tmp.rootT);

    // Clipping planes are in world space, so move them with each fragment.
    tmp.p.copy(SECTION.point).add(tmp.crownT);
    crownPlane.setFromNormalAndCoplanarPoint(n, tmp.p).constant -= gap;
    tmp.p.copy(SECTION.point).add(tmp.rootT);
    rootPlane.setFromNormalAndCoplanarPoint(n.clone().negate(), tmp.p).constant -= gap;
    // Follicle surrounds the crown only, until it is curetted (with root delivery).
    tmp.p.copy(SECTION.point).addScaledVector(n, -0.05).add(tmp.crownT);
    folliclePlane.setFromNormalAndCoplanarPoint(n, tmp.p);
  });

  return (
    <>
      <group ref={crownGroup}>
        <Part id="tooth_38" geometry={geometry} material={crownMat} fade={() => 1 - smooth(0.75, 1, live.current.crownOut)} />
        {/* Follicle around the crown: thinned by bone removal, gone once the crown is delivered */}
        <Part
          id="follicle"
          geometry={follicleGeom}
          material={follicleMat}
          renderOrder={2}
          fade={() => 1 - smooth(0, 0.5, Math.max(live.current.crownOut, live.current.boneRemoved * 0.4))}
        />
      </group>
      <group ref={rootGroup}>
        <Part id="tooth_38" geometry={geometry} material={rootMat} fade={() => 1 - smooth(0.8, 1, live.current.rootsOut)} />
      </group>
    </>
  );
}

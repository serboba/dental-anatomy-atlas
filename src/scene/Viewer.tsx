import { Html, OrbitControls, useGLTF } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { STRUCTURE_BY_ID } from '../content/anatomy';
import { VIEWS } from '../content/views';
import type { CameraView, InstrumentId, StructureId, SurgeryParams } from '../content/types';
import type { LayerVisibility, Mode } from '../state';
import { makeCutMaterial } from './cutMaterial';
import { BONE_CUT } from './data';
import { Instruments } from './Instruments';
import { Mucosa } from './Mucosa';
import { Landmarks, Nerves } from './Nerves';
import { Part } from './Part';
import { ThirdMolar } from './ThirdMolar';
import { ease, useTweenedParams } from './useTweenedParams';
import { ViewerStateContext, type Vis } from './viewerState';

const MODEL_URL = `${import.meta.env.BASE_URL}models/jaw.glb`;

export const EXPLORE_VIEW: CameraView = VIEWS.overview;

export interface ViewerProps {
  mode: Mode;
  selected: StructureId | null;
  onSelect: (id: StructureId | null) => void;
  layers: LayerVisibility;
  params: SurgeryParams;
  instrument: InstrumentId | null;
  camera: CameraView | null;
  atRisk: StructureId[];
  xray: StructureId[];
  hide: StructureId[];
}

export default function Viewer(props: ViewerProps) {
  return (
    <Canvas
      camera={{ position: EXPLORE_VIEW.position, fov: 35, near: 0.1, far: 200 }}
      gl={{ localClippingEnabled: true, antialias: true, preserveDrawingBuffer: true }}
      dpr={[1, 2]}
      onPointerMissed={() => props.onSelect(null)}
    >
      <Scene {...props} />
    </Canvas>
  );
}

function Scene({ mode, selected, onSelect, layers, params, instrument, camera, atRisk, xray, hide }: ViewerProps) {
  const { nodes } = useGLTF(MODEL_URL) as unknown as { nodes: Record<string, THREE.Mesh> };
  const geom = (name: string) => nodes[name].geometry;

  const live = useTweenedParams(params);
  const [hovered, setHoveredState] = useState<{ id: StructureId; p: THREE.Vector3 } | null>(null);
  const setHovered = useCallback(
    (id: StructureId | null, p: THREE.Vector3 | null) =>
      setHoveredState((h) => (id && p ? (h?.id === id ? { id, p: h.p.lerp(p, 0.5) } : { id, p: p.clone() }) : null)),
    [],
  );

  const visibilityOf = useCallback(
    (id: StructureId): Vis => {
      const s = STRUCTURE_BY_ID[id];
      if (mode === 'procedure') {
        if (id === 'maxilla' || id === 'upper_teeth' || hide.includes(id)) return 'off';
        if (xray.includes(id)) return 'ghost';
        if (s.group === 'landmarks') return atRisk.includes(id) ? 'on' : 'off';
        return 'on';
      }
      // Selecting something inside the bone turns the covering layers see-through.
      const sel = selected ? STRUCTURE_BY_ID[selected] : null;
      if (sel?.internal && id !== selected && (s.group === 'bone' || s.group === 'soft_tissue') && layers[s.group] === 'on')
        return 'ghost';
      return layers[s.group];
    },
    [mode, layers, xray, atRisk, hide, selected],
  );

  const ctx = useMemo(
    () => ({ selected, hovered: hovered?.id ?? null, setHovered, onSelect, visibilityOf, atRisk }),
    [selected, hovered?.id, setHovered, onSelect, visibilityOf, atRisk],
  );

  const mats = useMemo(() => {
    const bone = makeCutMaterial({ color: '#e9dfc8', roughness: 0.75, innerColor: '#c4866a' });
    bone.userData.cut.uCutCenter.value.copy(BONE_CUT.center);
    bone.userData.cut.uCutRadii.value.copy(BONE_CUT.radii);
    const gum = makeCutMaterial({ color: '#e59a9a', roughness: 0.55, innerColor: '#b85c5c' });
    gum.userData.cut.uCutCenter.value.copy(BONE_CUT.center);
    gum.userData.cut.uCutRadii.value.copy(BONE_CUT.radii).multiplyScalar(1.15);
    return {
      bone,
      gum,
      upperBone: new THREE.MeshStandardMaterial({ color: '#e9dfc8', roughness: 0.75 }),
      tooth: new THREE.MeshStandardMaterial({ color: '#f7f3ea', roughness: 0.3 }),
      tooth37: new THREE.MeshStandardMaterial({ color: '#f7f1e3', roughness: 0.3 }),
      upperGum: new THREE.MeshStandardMaterial({ color: '#e59a9a', roughness: 0.55 }),
    };
  }, []);

  useFrame(() => {
    const L = live.current;
    mats.bone.userData.cut.uCutAmount.value = ease(L.boneRemoved);
    mats.gum.userData.cut.uCutAmount.value = Math.max(ease(L.flapOpen) * 0.85, ease(L.boneRemoved));
  });

  return (
    <ViewerStateContext.Provider value={ctx}>
      <color attach="background" args={['#e9ecef']} />
      <hemisphereLight args={['#ffffff', '#b8a89a', 0.9]} />
      <directionalLight position={[8, 10, 8]} intensity={1.6} />
      <directionalLight position={[-6, 4, -6]} intensity={0.5} />
      <directionalLight position={[2, -6, 6]} intensity={0.35} />

      <Part id="mandible" geometry={geom('mandible')} material={mats.bone} />
      <Part id="maxilla" geometry={geom('maxilla')} material={mats.upperBone} />
      <Part id="gingiva" geometry={geom('gingiva')} material={mats.gum} />
      {mode === 'explore' && <Part id="gingiva" geometry={geom('gingiva_upper')} material={mats.upperGum} />}
      <Part id="tooth_37" geometry={geom('tooth_37')} material={mats.tooth37} />
      <Part id="tooth_36" geometry={geom('tooth_36')} material={mats.tooth} />
      <Part id="other_teeth" geometry={geom('other_teeth')} material={mats.tooth} />
      <Part id="upper_teeth" geometry={geom('upper_teeth')} material={mats.tooth} />
      <ThirdMolar geometry={geom('tooth_38')} live={live} />
      <Mucosa live={live} />
      <Nerves />
      <Landmarks />
      <Instruments instrument={mode === 'procedure' ? instrument : null} live={live} />

      {hovered && (
        <Html position={hovered.p} style={{ pointerEvents: 'none' }} zIndexRange={[10, 0]}>
          <div className="hover-label">{STRUCTURE_BY_ID[hovered.id].name}</div>
        </Html>
      )}

      <CameraRig view={camera ?? EXPLORE_VIEW} />
    </ViewerStateContext.Provider>
  );
}

/** Smoothly flies the camera to a view whenever it changes; user can orbit freely afterwards. */
function CameraRig({ view }: { view: CameraView }) {
  const controls = useRef<OrbitControlsImpl>(null);
  const { camera } = useThree();
  const anim = useRef<{ t: number; fromP: THREE.Vector3; fromT: THREE.Vector3 } | null>(null);
  const toP = useMemo(() => new THREE.Vector3(...view.position), [view]);
  const toT = useMemo(() => new THREE.Vector3(...view.target), [view]);

  useEffect(() => {
    if (!controls.current) return;
    anim.current = { t: 0, fromP: camera.position.clone(), fromT: controls.current.target.clone() };
  }, [toP, toT, camera]);

  useFrame((_, dt) => {
    const a = anim.current;
    const c = controls.current;
    if (!a || !c) return;
    a.t = Math.min(1, a.t + dt / 1.4);
    const k = ease(a.t);
    camera.position.lerpVectors(a.fromP, toP, k);
    c.target.lerpVectors(a.fromT, toT, k);
    c.update();
    if (a.t >= 1) anim.current = null;
  });

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      target={EXPLORE_VIEW.target}
      enableDamping
      dampingFactor={0.1}
      minDistance={2}
      maxDistance={30}
      onStart={() => (anim.current = null)}
    />
  );
}

useGLTF.preload(MODEL_URL);

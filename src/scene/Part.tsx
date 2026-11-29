import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { StructureId } from '../content/types';
import { useViewerState } from './viewerState';

const ACCENT = new THREE.Color('#2fb4c9');
const RISK = new THREE.Color('#ff4d1a');
const BLACK = new THREE.Color('#000000');

export interface PartProps {
  id: StructureId;
  geometry: THREE.BufferGeometry;
  material: THREE.MeshStandardMaterial;
  /** Extra opacity multiplier from the surgery animation, read every frame. */
  fade?: () => number;
  renderOrder?: number;
  meshRef?: React.MutableRefObject<THREE.Mesh | null>;
}

/**
 * One clickable anatomical structure. Handles hover, selection highlight,
 * "at risk" pulsing, and layer visibility (on / see-through / hidden).
 */
export function Part({ id, geometry, material, fade, renderOrder, meshRef }: PartProps) {
  const mesh = useRef<THREE.Mesh | null>(null);
  const { selected, hovered, setHovered, onSelect, visibilityOf, atRisk } = useViewerState();
  const vis = visibilityOf(id);
  const isRisk = atRisk.includes(id);

  // Each Part owns its material instance so highlights don't leak between parts,
  // but shares clipping planes and custom shader uniforms with the source.
  const mat = useMemo(() => {
    const m = material.clone();
    m.clippingPlanes = material.clippingPlanes;
    m.userData = material.userData;
    m.onBeforeCompile = material.onBeforeCompile;
    m.customProgramCacheKey = material.customProgramCacheKey;
    return m;
  }, [material]);
  const baseOpacity = material.opacity;
  const clickable = useRef(true);

  useFrame(({ clock }, dt) => {
    const m = mesh.current;
    if (!m) return;
    const f = fade ? fade() : 1;
    const target = (vis === 'off' ? 0 : vis === 'ghost' ? 0.2 : 1) * f * baseOpacity;
    const k = 1 - Math.exp(-dt * 8);
    mat.opacity += (target - mat.opacity) * k;
    if (Math.abs(mat.opacity - target) < 0.003) mat.opacity = target;
    const transparent = mat.opacity < 0.99 || material.transparent;
    if (mat.transparent !== transparent) {
      mat.transparent = transparent;
      mat.needsUpdate = true;
    }
    mat.depthWrite = !transparent;
    m.visible = mat.opacity > 0.02;
    // See-through or hidden parts must not block clicks on what's behind them.
    clickable.current = vis === 'on' && f > 0.5;

    let emissive = BLACK;
    let intensity = 0;
    if (isRisk) {
      emissive = RISK;
      intensity = 0.35 + 0.3 * Math.sin(clock.elapsedTime * 4);
    }
    if (selected === id) {
      emissive = ACCENT;
      intensity = 0.5;
    } else if (hovered === id) {
      emissive = ACCENT;
      intensity = 0.25;
    }
    mat.emissive.copy(emissive);
    mat.emissiveIntensity = intensity;
  });

  return (
    <mesh
      ref={(m) => {
        mesh.current = m;
        if (meshRef) meshRef.current = m;
      }}
      name={id}
      geometry={geometry}
      material={mat}
      renderOrder={renderOrder}
      raycast={function (this: THREE.Mesh, rc, hits) {
        if (clickable.current) THREE.Mesh.prototype.raycast.call(this, rc, hits);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(id, e.point);
      }}
      onPointerMove={(e) => {
        e.stopPropagation();
        setHovered(id, e.point);
      }}
      onPointerOut={() => setHovered(null, null)}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(id);
      }}
    />
  );
}

import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { InstrumentId, SurgeryParams } from '../content/types';
import { BONE_CUT, LM, META, SECTION } from './data';
import { ease } from './useTweenedParams';

// Instruments are stylised: built along +Y with the working tip at the origin,
// then placed at a tip position and oriented along a handle direction.

const steel = new THREE.MeshStandardMaterial({ color: '#c9d1d9', metalness: 0.85, roughness: 0.25 });
const darkSteel = new THREE.MeshStandardMaterial({ color: '#7d8791', metalness: 0.8, roughness: 0.35 });
const plastic = new THREE.MeshStandardMaterial({ color: '#dfe8ef', roughness: 0.3, transparent: true, opacity: 0.6 });
const blue = new THREE.MeshStandardMaterial({ color: '#5aa9e6', roughness: 0.4 });
const water = new THREE.MeshStandardMaterial({ color: '#8fd3ff', roughness: 0.1, transparent: true, opacity: 0.8 });

function Cyl({ r0, r1 = r0, h, y, mat }: { r0: number; r1?: number; h: number; y: number; mat: THREE.Material }) {
  return (
    <mesh position={[0, y + h / 2, 0]} material={mat} raycast={() => null}>
      <cylinderGeometry args={[r1, r0, h, 16]} />
    </mesh>
  );
}

function Syringe() {
  return (
    <group>
      <Cyl r0={0.012} h={3.0} y={0} mat={steel} />
      <Cyl r0={0.09} h={0.3} y={3.0} mat={darkSteel} />
      <Cyl r0={0.32} h={4.2} y={3.3} mat={plastic} />
      <Cyl r0={0.26} h={3.0} y={3.5} mat={blue} />
      <Cyl r0={0.06} h={1.4} y={7.5} mat={steel} />
      <mesh position={[0, 9.0, 0]} rotation={[Math.PI / 2, 0, 0]} material={steel} raycast={() => null}>
        <torusGeometry args={[0.35, 0.06, 8, 24]} />
      </mesh>
    </group>
  );
}

function Scalpel() {
  return (
    <group>
      <mesh position={[0, 0.25, 0]} material={steel} raycast={() => null}>
        <boxGeometry args={[0.02, 0.5, 0.22]} />
      </mesh>
      <Cyl r0={0.08} r1={0.12} h={6} y={0.5} mat={darkSteel} />
    </group>
  );
}

function PeriostealElevator() {
  return (
    <group>
      <mesh position={[0, 0.2, 0]} material={steel} raycast={() => null}>
        <boxGeometry args={[0.32, 0.4, 0.04]} />
      </mesh>
      <Cyl r0={0.05} r1={0.1} h={6} y={0.4} mat={steel} />
    </group>
  );
}

function Handpiece({ spin }: { spin: React.MutableRefObject<THREE.Group | null> }) {
  return (
    <group>
      <group ref={spin}>
        <mesh position={[0, 0.06, 0]} material={steel} raycast={() => null}>
          <sphereGeometry args={[0.07, 12, 12]} />
        </mesh>
        <Cyl r0={0.03} h={1.0} y={0.06} mat={steel} />
      </group>
      <Cyl r0={0.1} r1={0.15} h={1.2} y={1.0} mat={darkSteel} />
      <Cyl r0={0.15} h={4} y={2.2} mat={steel} />
    </group>
  );
}

function StraightElevator() {
  return (
    <group>
      <mesh position={[0, 0.2, 0]} material={steel} raycast={() => null}>
        <cylinderGeometry args={[0.1, 0.02, 0.4, 16, 1, false, 0, Math.PI]} />
      </mesh>
      <Cyl r0={0.06} h={1.6} y={0.4} mat={steel} />
      <Cyl r0={0.22} r1={0.26} h={3.0} y={2.0} mat={darkSteel} />
    </group>
  );
}

function Irrigator({ drops }: { drops: React.MutableRefObject<(THREE.Mesh | null)[]> }) {
  return (
    <group>
      <Cyl r0={0.025} r1={0.03} h={1.6} y={0} mat={steel} />
      <Cyl r0={0.3} h={4} y={1.6} mat={plastic} />
      <Cyl r0={0.26} h={3} y={1.8} mat={water} />
      {[0, 1, 2, 3, 4].map((k) => (
        <mesh key={k} ref={(m) => (drops.current[k] = m)} material={water} raycast={() => null}>
          <sphereGeometry args={[0.05, 8, 8]} />
        </mesh>
      ))}
    </group>
  );
}

function NeedleHolder() {
  return (
    <group>
      <group rotation={[0, 0, 0.08]}>
        <Cyl r0={0.05} r1={0.07} h={6} y={0} mat={steel} />
      </group>
      <group rotation={[0, 0, -0.08]}>
        <Cyl r0={0.05} r1={0.07} h={6} y={0} mat={steel} />
      </group>
      <mesh position={[0, 0.05, 0]} rotation={[0, Math.PI / 2, 0]} material={steel} raycast={() => null}>
        <torusGeometry args={[0.15, 0.015, 6, 16, Math.PI]} />
      </mesh>
    </group>
  );
}

const UP = new THREE.Vector3(0, 1, 0);

export function Instruments({
  instrument,
  live,
}: {
  instrument: InstrumentId | null;
  live: React.MutableRefObject<SurgeryParams>;
}) {
  const group = useRef<THREE.Group>(null);
  const spin = useRef<THREE.Group | null>(null);
  const drops = useRef<(THREE.Mesh | null)[]>([]);
  const shown = useRef(0);

  const refs = useMemo(() => {
    const { nu, crestV, grid } = LM.mucosa;
    const incision = new THREE.CatmullRomCurve3(
      Array.from({ length: nu }, (_, i) => new THREE.Vector3(...grid[i][crestV - 3])),
    );
    const oppositePremolars = new THREE.Vector3(-LM.mentalForamen.x, LM.crest38.y + 0.3, LM.mentalForamen.z);
    const ianbTip = LM.mandibularForamen.clone().add(new THREE.Vector3(-0.3, 0.35, 0.1));
    const purchase = META.t37Center.clone().lerp(META.t38Center, 0.55).add(new THREE.Vector3(0.45, 0.3, 0));
    const socket = META.t38Center.clone().addScaledVector(META.t38Axis, 0.3);
    return { incision, oppositePremolars, ianbTip, purchase, socket };
  }, []);

  const tmp = useMemo(() => ({ tip: new THREE.Vector3(), dir: new THREE.Vector3(), q: new THREE.Quaternion() }), []);

  useFrame(({ clock }, dt) => {
    const g = group.current;
    if (!g) return;
    const L = live.current;
    const t = clock.elapsedTime;
    const { tip, dir } = tmp;

    switch (instrument) {
      case 'syringe': {
        dir.copy(refs.oppositePremolars).sub(refs.ianbTip).normalize();
        // needle advances to the target, small aspiration pause
        tip.copy(refs.ianbTip).addScaledVector(dir, 0.5 * (1 - ease(Math.min(1, (t % 6) / 2))));
        break;
      }
      case 'scalpel': {
        const u = THREE.MathUtils.clamp(ease(L.incision), 0, 1);
        tip.copy(refs.incision.getPointAt(1 - u * 0.999));
        dir.set(0.35, 1, 0.45).normalize();
        break;
      }
      case 'periosteal_elevator': {
        tip.copy(refs.incision.getPointAt(0.5)).add(new THREE.Vector3(0.25 * L.flapOpen, -0.15 * L.flapOpen, 0));
        dir.set(-0.2, 1, 0.5).normalize();
        break;
      }
      case 'bur': {
        if (L.crownSectioned > 0.001 && L.crownSectioned < 0.999) {
          // sweep across the crown along the section plane (buccal -> lingual)
          const s = ease(L.crownSectioned);
          tip.copy(SECTION.point).add(new THREE.Vector3(0.45 - 0.8 * s, 0, 0));
        } else if (L.crownSectioned >= 0.999) {
          tip.copy(SECTION.point).add(new THREE.Vector3(0.45, 0, 0));
        } else {
          // gutter around the buccal and distal of the crown
          const a = Math.PI * (0.15 + 0.7 * ease(L.boneRemoved));
          tip
            .copy(BONE_CUT.center)
            .add(new THREE.Vector3(Math.sin(a) * 0.45, -0.15, Math.cos(a) * 0.55));
        }
        dir.set(0.55, 1, 0.45).normalize();
        if (spin.current) spin.current.rotation.y += dt * 40;
        break;
      }
      case 'straight_elevator': {
        tip.copy(refs.purchase);
        dir.set(0.25, 0.9, 1.0).normalize(); // from the front of the mouth
        break;
      }
      case 'irrigation': {
        tip.copy(refs.socket).add(new THREE.Vector3(0.2, 0.9, 0.1));
        dir.set(0.3, 1, 0.2).normalize();
        drops.current.forEach((m, k) => {
          if (!m) return;
          const ph = (t * 1.2 + k / 5) % 1;
          m.position.set(0, -ph * 0.9, 0);
          m.scale.setScalar(1 - ph * 0.5);
        });
        break;
      }
      case 'needle_holder': {
        tip.copy(refs.incision.getPointAt(0.5 + 0.3 * Math.sin(t * 0.6))).add(new THREE.Vector3(0.1, 0.25, 0));
        dir.set(0.5, 1, 0.6).normalize();
        break;
      }
      default:
        break;
    }

    // fade in/out by scale
    const target = instrument ? 1 : 0;
    shown.current += (target - shown.current) * (1 - Math.exp(-dt * 6));
    g.visible = shown.current > 0.02;
    g.position.copy(tip);
    g.quaternion.setFromUnitVectors(UP, dir);
    if (instrument === 'straight_elevator') {
      // gentle wheel-and-axle rotation
      tmp.q.setFromAxisAngle(dir, Math.sin(t * 1.5) * 0.3);
      g.quaternion.premultiply(tmp.q);
    }
    g.scale.setScalar(shown.current);
  });

  return (
    <group ref={group}>
      {instrument === 'syringe' && <Syringe />}
      {instrument === 'scalpel' && <Scalpel />}
      {instrument === 'periosteal_elevator' && <PeriostealElevator />}
      {instrument === 'bur' && <Handpiece spin={spin} />}
      {instrument === 'straight_elevator' && <StraightElevator />}
      {instrument === 'irrigation' && <Irrigator drops={drops} />}
      {instrument === 'needle_holder' && <NeedleHolder />}
    </group>
  );
}

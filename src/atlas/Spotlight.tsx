// Lights up what an explained word of the text points at (src/atlas/glossary.ts) while its box is open: structures of
// the model as an orange overlay (seen through bone), landmarks and places as a ringed point, the things a procedure
// draws itself by their own glow, a direction as an arrow. Reports back to the box whether there is anything to see.
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { guideLayout } from '../anatomy/camera';
import { parseDir, type Vec3 } from '../anatomy/frame';
import type { Show } from './glossary';
import { JawGroup, carryPoint, isJawLandmark, isJawRigid, jawPatch } from './jaw';
import { LabelLayer } from './LabelLayer';
import { spot, spotChanged, useSpot } from './spotlight';
import { SHOT_MODE, useAtlas } from './store';
import type { LoadedKit } from './SurgeryLayer';
import { SURGERY_COLORS } from './systems';

const ORANGE = new THREE.Color(SURGERY_COLORS.spot);
const pulse = (t: number) => 0.5 + 0.5 * Math.sin(t * 4.2);

interface Place {
  p: THREE.Vector3;
  jaw: boolean;
}

export function Spotlight({ nodes, kit }: { nodes: Record<string, THREE.Mesh>; kit: LoadedKit | null }) {
  const s = useSpot();
  if (!s.term?.show || SHOT_MODE) return null;
  return <Lit key={s.term.id} show={s.term.show} name={s.term.name} nodes={nodes} kit={kit} />;
}

/** The thing and all it hangs on are switched on, and it is not faded out. */
function shown(o: THREE.Object3D): boolean {
  for (let x: THREE.Object3D | null = o; x; x = x.parent) if (!x.visible) return false;
  const m = (o as THREE.Mesh).material as THREE.Material | undefined;
  return !m || Array.isArray(m) || !m.transparent || m.opacity > 0.06;
}

/** The ends of a tooth's roots: the points furthest from the crown, each at least 3.5 mm from the last. */
function rootTips(g: THREE.BufferGeometry, upper: boolean): THREE.Vector3[] {
  const pos = g.getAttribute('position');
  const pts = Array.from({ length: pos.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(pos as THREE.BufferAttribute, i)).sort((a, b) => (upper ? b.y - a.y : a.y - b.y));
  const out: THREE.Vector3[] = [];
  for (const p of pts) {
    if (Math.abs(p.y - pts[0].y) > 0.3) break;
    if (out.every((q) => Math.hypot(q.x - p.x, q.z - p.z) > 0.35)) out.push(p);
  }
  return out;
}

function Lit({ show, name, nodes, kit }: { show: Show; name: string; nodes: Record<string, THREE.Mesh>; kit: LoadedKit | null }) {
  const { manifest, landmarkById, byId, state, activeGuide } = useAtlas();
  const { scene, camera, size } = useThree();
  const k = kit?.kit;
  const tooth = k ? byId[k.tooth.id] : undefined;
  const vis = activeGuide?.surgery?.visual[state.guide?.step ?? 0];

  // ---- structures of the model
  const meshes = useMemo(() => {
    const side = (state.selected && byId[state.selected]?.side) || tooth?.side || 'left';
    return manifest.structures.filter((x) => nodes[x.id] && ((show.bases?.includes(x.base) && (!x.side || x.side === side)) || (show.fdi && x.fdi === show.fdi)));
  }, [manifest, nodes, show, byId, state.selected, tooth]);
  const mats = useMemo(
    () =>
      meshes.map((x) => {
        // a whole bone is tinted where one sees it; anything else shows through what lies in front of it
        const bone = x.system === 'bones';
        const m = new THREE.MeshBasicMaterial({ color: ORANGE, transparent: true, opacity: 0.5, depthTest: bone, depthWrite: false, forceSinglePass: true, polygonOffset: bone, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
        return Object.assign(jawPatch(m, x.id), { top: bone ? 0.4 : 0.72 });
      }),
    [meshes],
  );
  useEffect(() => () => mats.forEach((m) => m.dispose()), [mats]);

  // ---- places: landmarks, and points the procedure knows
  const made = useMemo(() => {
    const places: Place[] = [], dispose: { dispose(): void }[] = [];
    let area: THREE.BufferGeometry | null = null, arrow: { from: THREE.Vector3; dir: THREE.Vector3 } | null = null;
    for (const id of show.marks ?? []) {
      const lm = landmarkById[id] ?? landmarkById[`${id}_left`];
      if (lm) places.push({ p: new THREE.Vector3(...lm.position), jaw: isJawLandmark(lm.id) });
    }
    const at = (v?: readonly number[]) => v && places.push({ p: new THREE.Vector3(v[0], v[1], v[2]), jaw: !!show.jaw });
    at(show.at);
    if (k && kit) {
      const sinus = k.lift?.sinus ?? k.antrum?.sinus, win = k.lift?.window ?? k.antrum?.window;
      if (show.kit === 'sinus' && sinus) {
        area = new THREE.BufferGeometry();
        area.setAttribute('position', new THREE.BufferAttribute(kit.arr(sinus.pos) as Float32Array, 3));
        area.setIndex(new THREE.BufferAttribute(kit.arr(sinus.tris) as Uint32Array, 1));
      }
      if (show.kit === 'window' && win) {
        // an oval on the bone, where the window is cut
        const [c, u, v, n] = [win.centre, win.u, win.v, win.normal].map((x) => new THREE.Vector3(...x));
        area = new THREE.CircleGeometry(1, 40).applyMatrix4(new THREE.Matrix4().makeBasis(u.multiplyScalar(win.a), v.multiplyScalar(win.b), n).setPosition(c.addScaledVector(n, 0.04)));
      }
      if (area) dispose.push(area);
      if (show.kit === 'ridge') at(k.implant?.top);
      if (show.kit === 'apex') {
        const gone = vis?.wholeOut || vis?.rootsOut || k.sectioned || k.implant || k.antrum;
        if (k.apical) at(vis?.resect ? k.apical.cut.centre : k.apical.lesion.centre);
        else if (!gone && nodes[k.tooth.id]) for (const p of rootTips(nodes[k.tooth.id].geometry, (tooth?.fdi ?? 30) < 30)) at(p.toArray());
      }
      if (show.dir && tooth?.fdi) {
        const centres: Record<number, Vec3> = {};
        for (const x of manifest.structures) {
          const g = x.fdi ? nodes[x.id]?.geometry : undefined;
          if (!g) continue;
          g.computeBoundingBox();
          centres[x.fdi!] = g.boundingBox!.getCenter(new THREE.Vector3()).toArray() as Vec3;
        }
        const d = parseDir(`${show.dir}@${tooth.fdi}`, centres);
        if (d) arrow = { from: new THREE.Vector3(...centres[tooth.fdi]), dir: new THREE.Vector3(...d) };
      }
    }
    return { places, area, arrow, dispose };
  }, [show, k, kit, landmarkById, manifest, nodes, tooth, vis]);
  useEffect(() => () => made.dispose.forEach((x) => x.dispose()), [made]);

  const basic = (opacity: number) => new THREE.MeshBasicMaterial({ color: ORANGE, transparent: true, opacity, depthTest: false, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
  const mat = useMemo(() => ({ dot: basic(0.74), ring: basic(0.6), area: basic(0.4) }), []);
  const geo = useMemo(() => ({ ball: new THREE.SphereGeometry(0.16, 20, 14), ring: new THREE.RingGeometry(0.42, 0.52, 40), shaft: new THREE.CylinderGeometry(0.05, 0.05, 0.9, 12).translate(0, 0.45, 0), head: new THREE.ConeGeometry(0.15, 0.35, 20).translate(0, 1.05, 0) }), []);
  useEffect(() => () => [...Object.values(mat), ...Object.values(geo)].forEach((x) => x.dispose()), [mat, geo]);

  // ---- things the procedure draws: they glow in place. An instrument shares its steel with the others: it gets a copy.
  const parts = useRef({ glow: new Map<THREE.MeshStandardMaterial, { e: THREE.Color; i: number }>(), swap: new Map<THREE.Mesh, THREE.Material>(), flap: [] as ((x: number) => void)[], next: 0, box: new THREE.Box3(), pts: [] as { p: THREE.Vector3; jaw: number }[] });
  const restore = () => {
    const P = parts.current;
    for (const [m, was] of P.glow) {
      m.emissive.copy(was.e);
      m.emissiveIntensity = was.i;
    }
    for (const [mesh, was] of P.swap) {
      (mesh.material as THREE.Material).dispose();
      mesh.material = was;
    }
    P.flap.forEach((f) => f(0));
    P.glow.clear();
    P.swap.clear();
    P.flap = [];
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => restore, []);
  const collect = () => {
    const P = parts.current;
    P.box.makeEmpty();
    P.pts = [];
    let any = false;
    if (show.kit === 'flap')
      scene.traverse((o) => {
        const glow = o.userData.glow as ((x: number) => void) | undefined;
        if (!glow || !shown(o)) return;
        any = true;
        if (!P.flap.includes(glow)) P.flap.push(glow);
      });
    if (any && k?.flap) for (const h of k.flap.hinge) P.box.expandByPoint(new THREE.Vector3(...h));
    const tags = new Set(show.parts ?? []);
    if (!tags.size) return any;
    const tools = new Set(['elevator', 'lever', 'retractor', 'forceps', 'curette', 'saw', 'bur', 'drill', 'ultrasonic', 'abutment']);
    scene.traverse((o) => {
      if (!tags.has(o.userData.seen as string)) return;
      o.traverse((x) => {
        const m = x as THREE.Mesh;
        if (!m.isMesh || !shown(m)) return;
        m.geometry.computeBoundingBox();
        P.box.union(m.geometry.boundingBox!.clone().applyMatrix4(m.matrixWorld));
        const pos = m.geometry.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < pos.count; i += Math.max(1, Math.floor(pos.count / 60))) P.pts.push({ p: new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld), jaw: 0 });
        any = true;
        let std = m.material as THREE.MeshStandardMaterial;
        if (Array.isArray(std) || !std.emissive) return;
        if (tools.has(o.userData.seen as string) && !P.swap.has(m)) {
          P.swap.set(m, std);
          m.material = std = std.clone();
        }
        if (!P.glow.has(std)) P.glow.set(std, { e: std.emissive.clone(), i: std.emissiveIntensity });
      });
    });
    return any;
  };

  const group = useRef<THREE.Group>(null), arrow = useRef<THREE.Group>(null);
  const label = useRef({ p: new THREE.Vector3(), has: false, quiet: false });
  const arrowSize = useRef(1);
  const items = useMemo(() => [{ key: 'spot', p: label.current.p, className: 'atlas-guide-label is-spot', content: name }], [name]);
  // some points of the lit structures: the label sits on the one nearest to the middle of the free part of the picture
  const samples = useMemo(
    () =>
      meshes.flatMap((x) => {
        const g = nodes[x.id].geometry, pos = g.getAttribute('position') as THREE.BufferAttribute, w = g.getAttribute('aJaw');
        const step = Math.max(1, Math.floor(pos.count / 300));
        return Array.from({ length: Math.ceil(pos.count / step) }, (_, i) => ({ p: new THREE.Vector3().fromBufferAttribute(pos, i * step), jaw: w ? w.getX(i * step) : isJawRigid(x.id) ? 1 : 0 }));
      }),
    [meshes, nodes],
  );

  const areaMesh = useRef<THREE.Mesh>(null);
  const proj = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime, b = pulse(t), P = parts.current;
    mats.forEach((m) => (m.opacity = m.top * (0.55 + 0.45 * b)));
    mat.area.opacity = 0.22 + 0.22 * b;
    group.current?.traverse((g) => {
      if (!g.userData.place) return;
      const [dot, ring] = g.children;
      const near = Math.min(1, Math.max(0.12, camera.position.distanceTo(g.getWorldPosition(proj)) / 14));
      dot.scale.setScalar(near);
      ring.scale.setScalar(near * (0.85 + 0.35 * b));
      ring.quaternion.copy(camera.quaternion);
    });
    if (made.arrow && arrow.current) {
      arrowSize.current = Math.min(1, Math.max(0.3, camera.position.distanceTo(made.arrow.from) / 12));
      arrow.current.scale.setScalar(arrowSize.current);
    }
    for (const m of P.glow.keys()) {
      m.emissive.copy(ORANGE);
      m.emissiveIntensity = 0.25 + 0.45 * b;
    }
    P.flap.forEach((f) => f(0.35 + 0.35 * b));
    if (t < P.next) return;
    // a few times a second: what is in the picture now (the step may be playing), and where
    P.next = t + 0.25;
    const any = collect();
    if (areaMesh.current) areaMesh.current.visible = !any;
    const L = label.current;
    // the free part of the picture: beside or above the card, and beside the box with the explanation
    const scr = state.guide ? guideLayout(size, window.innerHeight) : null, cov = scr?.covered ?? { left: 0, right: 0, top: 0, bottom: 0 };
    const boxW = state.guide && size.width > 1100 ? 330 : 0;
    const area = { l: cov.left, r: size.width - cov.right, t: 50, b: Math.min(size.height, (scr?.height ?? size.height) - cov.bottom) };
    const mid = [(area.l + boxW + area.r) / 2, (area.t + area.b) / 2];
    const screen = (p: THREE.Vector3) => {
      proj.copy(p).project(camera);
      return { x: ((proj.x + 1) / 2) * size.width, y: ((1 - proj.y) / 2) * size.height, z: proj.z };
    };
    const inside = (q: { x: number; y: number; z: number }) => q.z < 1 && q.x > area.l + 4 && q.x < area.r - 4 && q.y > area.t - 10 && q.y < area.b - 4;
    L.has = true;
    L.quiet = false;
    if (made.places[0]) {
      const x = made.places[0];
      carryPoint(x.p, x.jaw ? 1 : 0, L.p);
    } else if (samples.length || P.pts.length) {
      let d = Infinity;
      const v = new THREE.Vector3();
      for (const x of samples.length ? samples : P.pts) {
        carryPoint(x.p, x.jaw, v);
        const q = screen(v), e = Math.hypot(q.x - mid[0], q.y - mid[1]) + (inside(q) ? 0 : 1e4) + (q.z < 1 ? 0 : 1e5);
        if (e < d) {
          d = e;
          L.p.copy(v);
        }
      }
    } else if (made.arrow) L.p.copy(made.arrow.from).addScaledVector(made.arrow.dir, 1.3 * arrowSize.current);
    else if (made.area) {
      made.area.computeBoundingSphere();
      L.p.copy(made.area.boundingSphere!.center);
    } else if (any) {
      P.box.getCenter(L.p);
      L.quiet = show.kit === 'flap'; // (its middle lies behind the retractor: the glow alone shows it)
    } else L.has = false;
    const seen = L.has ? 'lit' : 'away';
    const outside = L.has && !L.quiet && !inside(screen(L.p)) ? (L.p.toArray() as [number, number, number]) : null;
    if (spot.seen !== seen || !spot.outside !== !outside) {
      spot.seen = seen;
      spot.outside = outside;
      spotChanged();
    }
  });

  const place = (x: Place, i: number) => (
    <group key={i} position={x.p} userData={{ place: true }}>
      <mesh geometry={geo.ball} material={mat.dot} renderOrder={41} raycast={() => null} />
      <mesh geometry={geo.ring} material={mat.ring} renderOrder={41} raycast={() => null} />
    </group>
  );
  return (
    <group ref={group}>
      {meshes.map((x, i) => (
        <mesh key={x.id} geometry={nodes[x.id].geometry} material={mats[i]} renderOrder={40} raycast={() => null} />
      ))}
      {made.places.map((x, i) => (x.jaw ? <JawGroup key={i}>{place(x, i)}</JawGroup> : place(x, i)))}
      {/* (the whole sinus only while its lining itself is not in the picture) */}
      {made.area && <mesh ref={areaMesh} geometry={made.area} material={mat.area} renderOrder={40} raycast={() => null} />}
      {made.arrow && (
        <group ref={arrow} position={made.arrow.from.clone().addScaledVector(made.arrow.dir, 0.1)} quaternion={new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), made.arrow.dir)}>
          <mesh geometry={geo.shaft} material={mat.dot} renderOrder={41} raycast={() => null} />
          <mesh geometry={geo.head} material={mat.dot} renderOrder={41} raycast={() => null} />
        </group>
      )}
      <LabelLayer items={spot.seen === 'lit' && !label.current.quiet ? items : []} covered={!!state.guide} />
    </group>
  );
}

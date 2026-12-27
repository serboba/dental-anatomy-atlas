import { Html, OrbitControls, useGLTF } from '@react-three/drei';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { usePlayer } from './player';
import type { SurgeryKit } from '../surgery/kit';
import { SHOT_MODE, useAtlas, type ViewName } from './store';
import { closestOnSurfaces, computeNeighbours } from './neighbours';
import { GUIDE_COLORS, GUIDE_DIRS } from './guides';
import { cameraPose } from './share';
import { JawDriver, JawGroup, carryPoint, isJawLandmark, isJawRigid, jawAtRest, jawMatrix, jawMatrixOf, jawPatch } from './jaw';
import { CutCaps } from './CutCaps';
import { parseDir, type Vec3 } from '../anatomy/frame';
import { MIN_DISTANCE_SURGERY, fitDistance as fitLayout, guideLayout, layoutClass, viewPose, viewShift, type Layout } from '../anatomy/camera';
import { MAX_OPACITY, SURGERY_COLORS, colorOf } from './systems';
import { SurgeryLayer, insideOut, nerveColor, nervesOf, useSurgeryKit, viewOverride, useTrimmed } from './SurgeryLayer';
import type { StructureEntry, Visibility } from './types';

const MODEL_URL = `${import.meta.env.BASE_URL}models/head.glb`;
const DRACO_URL = `${import.meta.env.BASE_URL}draco/`;

const ACCENT = new THREE.Color('#2a8fb8');
/** Neighbour chip under the pointer: warm, so it can't be confused with the (blue) selection. */
const PEEK = new THREE.Color('#f08a00');
/** Thin, branching structures that get a focus mode when one of them is selected. */
const LINE_SYSTEMS = new Set(['nerves', 'vessels']);
const BLACK = new THREE.Color('#000');
const ease = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 - Math.pow(1 - t, 3));

// Touch devices: cap the pixel ratio — fill-rate is the bottleneck in X-ray on phones.
const IS_TOUCH = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;

export default function AtlasViewer() {
  const { state, dispatch } = useAtlas();
  const down = useRef<[number, number]>([0, 0]);
  const [lost, setLost] = useState(false);
  if (lost)
    return (
      <div className="atlas-status" role="alert">
        <h2>The 3D view was reset by your browser</h2>
        <p>This can happen on devices with limited graphics memory. Reloading usually fixes it.</p>
        <button className="atlas-btn-primary" onClick={() => location.reload()}>
          Reload
        </button>
      </div>
    );
  return (
    <Canvas
      onCreated={({ gl }) => {
        gl.localClippingEnabled = true; // sections (guide `cut`) and procedures
        gl.domElement.addEventListener('webglcontextlost', (e) => {
          e.preventDefault();
          setLost(true);
        });
      }}
      className="atlas-canvas"
      camera={{ fov: 32, near: 0.1, far: 400, position: [30, 8, 40] }}
      gl={{ antialias: true, alpha: true, preserveDrawingBuffer: true }}
      dpr={[1, IS_TOUCH ? 1.5 : 2]}
      onPointerDown={(e) => {
        down.current = [e.clientX, e.clientY];
        // phone: touching the 3D view collapses an expanded panel
        if (state.sheet === 'full') dispatch({ type: 'sheet', pos: 'half' });
      }}
      onPointerMissed={(e) => {
        // ignore the click that ends an orbit drag
        if (Math.hypot(e.clientX - down.current[0], e.clientY - down.current[1]) < 4) dispatch({ type: 'select', id: null });
      }}
    >
      <Scene />
    </Canvas>
  );
}

/** Landmarks of the current guide step: larger markers in their group colour, drawn on top of bone. */
function GuideLandmarks({ colors }: { colors: Record<string, string> }) {
  const { landmarkById } = useAtlas();
  const geom = useMemo(() => new THREE.SphereGeometry(0.3, 20, 14), []);
  // keep the marker about the same size on screen: in close-ups a fixed 3 mm ball covers the field
  const group = useRef<THREE.Group>(null);
  useFrame(({ camera }) => {
    for (const m of group.current?.children ?? []) m.scale.setScalar(Math.min(1, Math.max(0.12, camera.position.distanceTo(m.position) / 16)));
  });
  return (
    <group ref={group}>
      {Object.entries(colors).map(([id, color]) =>
        landmarkById[id] ? (
          <mesh key={id} position={landmarkById[id].position} geometry={geom} renderOrder={25} raycast={() => null}>
            <meshBasicMaterial color={color} depthTest={false} />
          </mesh>
        ) : null,
      )}
    </group>
  );
}

/** Shot mode only: lets pipeline/snap_landmarks.mjs measure how far each landmark lies from the bone. */
function LandmarkSnapProbe({ nodes }: { nodes: Record<string, THREE.Mesh> }) {
  const { manifest } = useAtlas();
  useEffect(() => {
    (window as unknown as { __odontSnap?: unknown }).__odontSnap = () => {
      const bones = manifest.structures.filter((s) => s.system === 'bones').map((s) => nodes[s.id]?.geometry).filter(Boolean);
      return manifest.landmarks.map((l) => {
        const r = closestOnSurfaces(new THREE.Vector3(...l.position), bones, 6);
        return { id: l.id, distance: r?.distance ?? null, point: r ? [r.point.x, r.point.y, r.point.z] : null };
      });
    };
  }, [manifest, nodes]);
  return null;
}

interface ScreenLabel {
  key: string;
  p: THREE.Vector3;
  /** carried along with the lower jaw: its point at rest and how firmly it hangs on it */
  rest?: THREE.Vector3;
  jaw?: number;
  content: React.ReactNode;
  className: string;
}
/**
 * 3D-anchored labels laid out in screen space every frame: pushed apart when they would overlap and kept
 * inside the visible canvas (a label near the edge is not cut off).
 */
function LabelLayer({ items, covered }: { items: ScreenLabel[]; covered?: boolean }) {
  const refs = useRef<Record<string, HTMLDivElement | null>>({});
  const holders = useRef<Record<string, THREE.Group | null>>({});
  const { camera, size } = useThree();
  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    const boxes: { key: string; x: number; y: number; w: number; h: number }[] = [];
    // a guide's card covers part of the picture: labels stay out from under it, and a thing out of sight has no label
    const screen = covered && !SHOT_MODE ? guideLayout(size, window.innerHeight) : null;
    const cov = screen?.covered ?? { left: 0, right: 0, top: 0, bottom: 0 };
    const area = { l: cov.left + 8, r: size.width - cov.right - 8, t: cov.top + 8, b: Math.min(size.height, (screen?.height ?? size.height) - cov.bottom) - 8 };
    for (const it of items) {
      const el = refs.current[it.key];
      if (!el) continue;
      if (it.rest && it.jaw) {
        carryPoint(it.rest, it.jaw, it.p);
        holders.current[it.key]?.position.copy(it.p);
      }
      v.copy(it.p).project(camera);
      const x = ((v.x + 1) / 2) * size.width;
      const y = ((1 - v.y) / 2) * size.height;
      const seen = !covered || (v.z < 1 && x > area.l - 8 && x < area.r + 8 && y > area.t - 8 && y < area.b + 8);
      el.style.visibility = seen ? '' : 'hidden';
      if (seen) boxes.push({ key: it.key, x, y, w: el.offsetWidth, h: el.offsetHeight });
    }
    // top to bottom; each label moves down until it no longer overlaps one already placed
    boxes.sort((a, b) => a.y - b.y);
    const placed: { l: number; r: number; t: number; b: number }[] = [];
    for (const bx of boxes) {
      // up and to the right of its point, so the label never covers what it names
      let left = bx.x + 10;
      if (left + bx.w > area.r) left = bx.x - 10 - bx.w; // flip to the left near the right edge
      left = Math.max(area.l, Math.min(area.r - bx.w, left));
      let top = bx.y - bx.h - 6;
      for (let guard = 0; guard < 8; guard++) {
        const hit = placed.find((q) => left < q.r + 4 && left + bx.w > q.l - 4 && top < q.b + 4 && top + bx.h > q.t - 4);
        if (!hit) break;
        top = hit.b + 6;
      }
      top = Math.max(area.t, Math.min(area.b - bx.h, top));
      placed.push({ l: left, r: left + bx.w, t: top, b: top + bx.h });
      const el = refs.current[bx.key];
      if (el) el.style.transform = `translate(${left - bx.x}px, ${top - bx.y}px)`;
    }
  });
  return (
    <>
      {items.map((it) => (
        <group key={it.key} position={it.p} ref={(g) => void (holders.current[it.key] = g)}>
        <Html style={{ pointerEvents: 'none' }} zIndexRange={[18, 0]}>
          <div
            ref={(el) => {
              refs.current[it.key] = el;
            }}
            className={it.className}
          >
            {it.content}
          </div>
        </Html>
        </group>
      ))}
    </>
  );
}

/** Where the measured line of a procedure ends on the nerve in the jaw: the place to name it. */
const measureTo = (kit: SurgeryKit | undefined, id: string) => {
  const x = kit?.implant && id.startsWith('inferior_alveolar_nerve') ? kit.measures?.find((y) => y.text.includes('nerve')) : undefined;
  return x ? new THREE.Vector3(...x.b) : null;
};

/**
 * Name labels in the 3D view for each colour group of the current guide step, so the picture can be read
 * without relying on colour alone (colour-blind students, small screens).
 */
function GuideLabels({ nodes, kit }: { nodes: Record<string, THREE.Mesh>; kit?: SurgeryKit }) {
  const { guideStep, landmarkById, byId, activeGuide, state } = useAtlas();
  const tipThere = !!kit?.antrum && !activeGuide?.surgery?.visual[state.guide?.step ?? 0]?.retrieve;
  const p = usePlayer();
  // looking through the bone in a procedure: the nerves by name, each at its point nearest to the tooth
  const nerves = useMemo(() => {
    const tooth = kit && nodes[kit.tooth.id]?.geometry;
    if (!kit || !tooth) return [];
    tooth.computeBoundingBox();
    const c = kit.apical ? new THREE.Vector3(...kit.apical.cut.centre) : tooth.boundingBox!.getCenter(new THREE.Vector3());
    const tip: ScreenLabel[] = tipThere
      ? [{ key: 'root-tip', p: new THREE.Vector3(...kit.antrum!.fragment.rest), className: 'atlas-guide-label', content: (<><span className="atlas-dot" style={{ background: SURGERY_COLORS.gutta }} />Root tip in the sinus</>) }]
      : [];
    return tip.concat(nervesOf(byId[kit.tooth.id]?.fdi ?? 36).flatMap((id): ScreenLabel[] => {
      const pos = nodes[id]?.geometry.getAttribute('position');
      if (!pos || guideStep?.colorOf[id]) return [];
      const v = new THREE.Vector3(), best = new THREE.Vector3();
      let d = Infinity;
      for (let i = 0; i < pos.count; i++) {
        const e = v.fromBufferAttribute(pos as THREE.BufferAttribute, i).distanceToSquared(c);
        if (e < d) {
          d = e;
          best.copy(v);
        }
      }
      const toNerve = measureTo(kit, id);
      if (toNerve) best.copy(toNerve);
      const content = (
        <>
          <span className="atlas-dot" style={{ background: nerveColor(id) }} />
          {byId[id]?.base}
        </>
      );
      return [{ key: id, p: best, className: 'atlas-guide-label', content }];
    }));
  }, [nodes, kit, byId, guideStep, tipThere]);
  const vis = activeGuide?.surgery?.visual[state.guide?.step ?? 0];
  const planning = !!vis?.xray;
  const toothGone = !!(vis?.rootsOut || vis?.wholeOut);
  const anchors = useMemo(() => {
    if (!guideStep) return [];
    return guideStep.groups.map((g) => {
      if (kit?.wisdom && toothGone && g.ids.length === 1 && g.ids[0] === kit.tooth.id) return null; // nothing left there to name
      if (g.labelAt) {
        const p = new THREE.Vector3(...g.labelAt.p);
        return { p: p.clone(), rest: p, jaw: g.labelAt.moves ? 1 : 0, label: g.label.replace(/\s*\(.*\)\s*$/, ''), color: g.color };
      }
      if (g.color === GUIDE_COLORS.bone) return null; // bone backdrop: named in the card only
      // a point ON the group (the vertex nearest to the centre of its bounding box), not empty space
      const box = new THREE.Box3();
      const geos = (g.labelIds?.length ? g.labelIds : g.ids).map((id) => nodes[id]?.geometry).filter(Boolean);
      for (const geo of geos) {
        geo.computeBoundingBox();
        box.union(geo.boundingBox!);
      }
      for (const id of g.landmarks) if (landmarkById[id]) box.expandByPoint(new THREE.Vector3(...landmarkById[id].position));
      if (box.isEmpty()) return null;
      // anchor on the largest member (e.g. the parotid gland rather than its long duct)
      let big: THREE.BufferGeometry | undefined;
      let bigSize = -1;
      for (const geo of geos) {
        const sz = geo.boundingBox!.getSize(new THREE.Vector3()).length();
        if (sz > bigSize) {
          bigSize = sz;
          big = geo;
        }
      }
      // in a procedure a nerve is named where it passes the tooth, not somewhere along its way
      const near = kit && geos.length === 1 && byId[g.ids[0]]?.system === 'nerves' ? nodes[kit.tooth.id]?.geometry : null;
      near?.computeBoundingBox();
      const c = near ? near.boundingBox!.getCenter(new THREE.Vector3()) : big ? big.boundingBox!.getCenter(new THREE.Vector3()) : box.getCenter(new THREE.Vector3());
      let best = g.landmarks[0] && landmarkById[g.landmarks[0]] ? new THREE.Vector3(...landmarkById[g.landmarks[0]].position) : c;
      let bestD = g.landmarks.length ? 0 : Infinity;
      let jaw = 0;
      const v = new THREE.Vector3();
      for (const geo of big ? [big] : geos) {
        const pos = geo.attributes.position as THREE.BufferAttribute;
        const step = near ? 1 : Math.max(1, Math.floor(pos.count / 400));
        for (let i = 0; i < pos.count; i += step) {
          v.fromBufferAttribute(pos, i);
          // (while operating: about a centimetre further on, so that the name does not cover the work)
          const d = near && !vis?.xray ? Math.abs(v.distanceTo(c) - 1.3) + (v.z < c.z ? 1 : 0) : v.distanceToSquared(c);
          if (d < bestD) {
            bestD = d;
            best = v.clone();
            jaw = geo.getAttribute('aJaw')?.getX(i) ?? (geos.length === 1 && geo === nodes.mandible?.geometry ? 1 : 0);
          }
        }
      }
      if (near) best = measureTo(kit, g.ids[0]) ?? best;
      // short label: drop the explanation in brackets
      return { p: best.clone(), rest: best, jaw, label: g.label.replace(/\s*\(.*\)\s*$/, ''), color: g.color };
    });
  }, [guideStep, nodes, landmarkById, kit, byId, toothGone, vis]);
  const items = anchors
    .map((a, i): ScreenLabel | null =>
      a
        ? {
            key: `${a.label}-${i}`,
            p: a.p,
            rest: a.rest,
            jaw: a.jaw,
            className: 'atlas-guide-label',
            content: (
              <>
                <span className="atlas-dot" style={{ background: a.color }} />
                {a.label}
              </>
            ),
          }
        : null,
    )
    .filter((x): x is ScreenLabel => !!x);
  // the operated root by its number: in a close-up on its tip nothing else says which tooth it is
  if (kit?.apical && vis?.bone && vis.flap) {
    const [c, n] = [kit.apical.cut.centre, kit.apical.cut.normal].map((v) => new THREE.Vector3(...v));
    items.push({ key: 'operated', p: c.addScaledVector(n, -0.22), className: 'atlas-guide-label', content: `Root of ${byId[kit.tooth.id]?.fdi}` });
  }
  // sinus lift: what the coloured surfaces are, while planning and while looking through the bone
  if (kit?.lift && vis) {
    const name = (key: string, at: Vec3, color: string, content: string) =>
      items.push({ key, p: new THREE.Vector3(...at), className: 'atlas-guide-label', content: (<><span className="atlas-dot" style={{ background: color }} />{content}</>) });
    if (vis.healed || (p.seeThrough && p.canSee)) {
      if (vis.lift) name('lining', kit.lift.roof, SURGERY_COLORS.sinusLining, 'Raised lining');
      else name('sinus', kit.lift.air, SURGERY_COLORS.sinusAir, 'Maxillary sinus');
    } else if (planning) name('sinus', kit.lift.air, SURGERY_COLORS.sinusAir, 'Maxillary sinus');
  }
  // distances measured on the model: while planning, and while looking through the bone
  const measured = useMemo(
    () =>
      (kit?.measures ?? []).filter((x) => planning || !x.planOnly).map((x): ScreenLabel => ({
        key: x.text,
        p: new THREE.Vector3(...x.a).lerp(new THREE.Vector3(...x.b), 0.9),
        className: 'atlas-guide-label is-measure',
        content: x.text,
      })),
    [kit, planning],
  );
  const looking = p.seeThrough && p.canSee;
  const over = (!!kit?.measuresUntil && !!vis?.[kit.measuresUntil]) || (!planning && !!kit?.measuresFrom && !vis?.[kit.measuresFrom]);
  return <LabelLayer items={[...items, ...(looking && !kit?.lift ? nerves : []), ...((looking || planning) && !over ? measured : [])]} covered />;
}

function Scene() {
  const { manifest, state, guideStep, landmarkById, byId, activeGuide } = useAtlas();
  const kit = useSurgeryKit(activeGuide?.surgery?.kit);
  const takeover = useMemo(() => new Set(kit ? [...kit.kit.replaces, ...kit.kit.solid] : []), [kit]);
  const { nodes: model } = useGLTF(MODEL_URL, DRACO_URL) as unknown as { nodes: Record<string, THREE.Mesh> };
  const nodes = useTrimmed(model, kit);
  const [hover, setHover] = useState<{ id: string; label: string; p: THREE.Vector3 } | null>(null);
  const { gl } = useThree();
  useEffect(() => {
    const clear = () => {
      setHover(null);
      document.body.style.cursor = '';
    };
    gl.domElement.addEventListener('pointerleave', clear);
    return () => gl.domElement.removeEventListener('pointerleave', clear);
  }, [gl]);
  // Landmarks switched off while one is hovered: drop its label too.
  useEffect(() => {
    if (!state.landmarks) setHover((h) => (h?.id.startsWith('lm_') ? null : h));
  }, [state.landmarks]);

  // Bounding boxes for camera framing: whole head + the dentition.
  const frames = useMemo(() => {
    const all = new THREE.Box3();
    const teeth = new THREE.Box3();
    for (const s of manifest.structures) {
      const g = nodes[s.id]?.geometry;
      if (!g) continue;
      g.computeBoundingBox();
      all.union(g.boundingBox!);
      if (s.system === 'teeth') teeth.union(g.boundingBox!);
    }
    return { all, teeth };
  }, [manifest, nodes]);

  return (
    <>
      <hemisphereLight args={['#ffffff', '#b9aa9c', 1.0]} />
      <directionalLight position={[20, 30, 25]} intensity={1.7} />
      <directionalLight position={[-25, 10, -10]} intensity={0.6} />
      <directionalLight position={[0, -20, 15]} intensity={0.35} />

      {manifest.structures.map((s) =>
        nodes[s.id] ? (
          <Structure
            key={s.id}
            entry={s}
            geometry={nodes[s.id].geometry}
            onHover={setHover}
            takenOver={takeover.has(s.id)}
          />
        ) : null,
      )}

      {kit && <SurgeryLayer kit={kit} nodes={nodes} byId={byId} />}
      {state.landmarks && !guideStep && <Landmarks onHover={setHover} />}
      {guideStep && <GuideLandmarks colors={guideStep.landmarkColor} />}
      {guideStep && <GuideLabels nodes={nodes} kit={kit?.kit} />}
      <JawDriver nodes={nodes} />
      {guideStep?.cut && <GuideCut nodes={nodes} />}

      {hover && (
        <Html position={hover.p} style={{ pointerEvents: 'none' }} zIndexRange={[20, 0]}>
          <div className="atlas-hover">{hover.label}</div>
        </Html>
      )}
      {/* the selected landmark always carries its name (dots all look alike otherwise) */}
      {state.landmarks && !guideStep && !SHOT_MODE && state.selected?.startsWith('lm_') && landmarkById[state.selected] && hover?.id !== state.selected && (
        <LabelLayer
          items={[
            {
              key: state.selected,
              p: new THREE.Vector3(...landmarkById[state.selected].position),
              rest: new THREE.Vector3(...landmarkById[state.selected].position),
              jaw: isJawLandmark(state.selected) ? 1 : 0,
              className: 'atlas-hover is-selected',
              content: landmarkById[state.selected].name,
            },
          ]}
        />
      )}

      {state.peek && nodes[state.peek] && <PeekLabel geometry={nodes[state.peek].geometry} name={byId[state.peek]?.name ?? ''} />}
      <CameraRig frames={frames} />
      <NeighbourFinder nodes={nodes} />
      {SHOT_MODE && <LandmarkSnapProbe nodes={nodes} />}
    </>
  );
}

/** The cut surfaces of a guide step's section (left side only: the plane lies there). */
function GuideCut({ nodes }: { nodes: Record<string, THREE.Mesh> }) {
  const { guideStep, byId } = useAtlas();
  const items = useMemo(
    () =>
      [...(guideStep?.cut?.ids ?? [])]
        .filter((id) => nodes[id] && byId[id]?.side !== 'right')
        // bone, then condyle, then the disc on top
        .sort((a, b) => Number(/disc/.test(a)) - Number(/disc/.test(b)))
        .map((id) => ({ id, geometry: nodes[id].geometry, matrix: jawMatrixOf(id), color: guideStep!.colorOf[id] ?? colorOf(byId[id]) })),
    [guideStep, nodes, byId],
  );
  return <CutCaps key={guideStep!.title} items={items} x={guideStep!.cut!.x} />;
}

/** Name of the neighbour whose chip is under the pointer, on a point of its surface. */
function PeekLabel({ geometry, name }: { geometry: THREE.BufferGeometry; name: string }) {
  const p = useMemo(() => {
    geometry.computeBoundingSphere();
    const c = geometry.boundingSphere!.center;
    const pos = geometry.attributes.position as THREE.BufferAttribute;
    const v = new THREE.Vector3();
    let best = c.clone();
    let bestD = Infinity;
    const step = Math.max(1, Math.floor(pos.count / 500));
    for (let i = 0; i < pos.count; i += step) {
      v.fromBufferAttribute(pos, i);
      const d = v.distanceToSquared(c);
      if (d < bestD) {
        bestD = d;
        best = v.clone();
      }
    }
    return best;
  }, [geometry]);
  return <LabelLayer items={[{ key: 'peek', p, className: 'atlas-hover is-peek', content: name }]} />;
}

/** A nerve/vessel highlighted by a guide stays visible through bone, as a soft line in its group colour (in a
 *  surgery only a faint hint: drawn over the operating field it would cover what is being done). */
function GuideOutline({ id, geometry, color, faint }: { id: string; geometry: THREE.BufferGeometry; color: string; faint: boolean }) {
  const mat = useMemo(
    () => jawPatch(new THREE.MeshBasicMaterial({ color, transparent: true, opacity: faint ? 0.2 : 0.55, depthTest: false, depthWrite: false, forceSinglePass: true }), id),
    [id, color, faint],
  );
  useEffect(() => () => mat.dispose(), [mat]);
  return <mesh geometry={geometry} material={mat} renderOrder={19} raycast={() => null} />;
}

const Structure = memo(function Structure({
  entry,
  geometry,
  onHover,
  takenOver = false,
}: {
  entry: StructureEntry;
  geometry: THREE.BufferGeometry;
  /** drawn by the surgery layer instead */
  takenOver?: boolean;
  onHover: (h: { id: string; label: string; p: THREE.Vector3 } | null) => void;
}) {
  const { state, dispatch, visOf, byId, guideStep, neighbourSet, activeGuide } = useAtlas();
  // Neighbour view: neighbours are drawn see-through (and pulse softly) so the selection stays visible
  const isNb = state.nb !== 'off' && state.selected !== entry.id && neighbourSet.has(entry.id) && state.neighbours?.forId === state.selected;
  const peeked = state.peek === entry.id;
  // Visual guide: this structure's colour group, if it is highlighted in the current step
  const guideColor = guideStep?.colorOf[entry.id];
  const baseColor = useMemo(() => new THREE.Color(colorOf(entry)), [entry]);
  const targetColor = useMemo(() => (guideColor ? new THREE.Color(guideColor) : baseColor), [guideColor, baseColor]);
  // When a nerve/vessel is selected, the other "lines" fade so its course is easy to follow.
  const selEntry = state.selected ? byId[state.selected] : undefined;
  const dimForFocus = !!selEntry && selEntry.id !== entry.id && LINE_SYSTEMS.has(selEntry.system) && LINE_SYSTEMS.has(entry.system);
  const vis: Visibility = visOf(entry);
  const selected = state.selected === entry.id;
  const mesh = useRef<THREE.Mesh>(null);
  const hovered = useRef(false);

  const cutU = useMemo(() => ({ value: 0 }), []);
  const mat = useMemo(
    () =>
      jawPatch(new THREE.MeshStandardMaterial({
        color: colorOf(entry),
        roughness: entry.system === 'teeth' ? 0.32 : entry.system === 'nerves' ? 0.45 : 0.7,
        metalness: 0,
        side: THREE.DoubleSide,
        // three.js draws transparent double-sided materials in TWO passes by default; in X-ray mode
        // hundreds of overlapping see-through surfaces then overload weaker (mobile) GPUs.
        forceSinglePass: true,
        transparent: false,
        // attachment patches lie on the bone surface: draw them on top without z-fighting
        polygonOffset: entry.system === 'attachments',
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }), entry.id, cutU),
    [entry, cutU],
  );
  // cut open in this step of a guide (e.g. the jaw joint seen from the side)
  const cutX = guideStep?.cut?.ids.has(entry.id) ? guideStep.cut.x : null;
  useEffect(() => {
    if (cutX === null) return;
    mat.clippingPlanes = [new THREE.Plane(new THREE.Vector3(-1, 0, 0), cutX)];
    cutU.value = insideOut(geometry) ? -1 : 1;
    mat.needsUpdate = true;
    return () => {
      mat.clippingPlanes = null;
      cutU.value = 0;
      mat.needsUpdate = true;
    };
  }, [cutX, mat, cutU, geometry]);
  // the investing fascia wraps the whole neck: keep it faint so it doesn't hide the regions
  const maxOpacity = /fascia/i.test(entry.base) && entry.system === 'regions' ? 0.22 : MAX_OPACITY[entry.system] ?? 1;

  useFrame(({ clock }, dt) => {
    const m = mesh.current;
    if (!m) return;
    // see-through neighbours: dense, large shapes (muscles, glands, bone) fainter than thin nerves/vessels
    // (muscles/soft tissue lie in several layers, so each one has to be very faint)
    const nbOpacity = LINE_SYSTEMS.has(entry.system) || entry.system === 'teeth' ? 0.6 : entry.system === 'muscles' || entry.system === 'soft' || entry.system === 'regions' ? 0.14 : 0.3;
    const target = (vis === 'on' ? (peeked ? 1 : isNb ? nbOpacity : dimForFocus ? 0.2 : 1) : vis === 'ghost' ? (state.isolate || guideStep ? 0.07 : 0.14) : 0) * (guideColor ? 1 : maxOpacity);
    if (!mat.color.equals(targetColor)) {
      mat.color.lerp(targetColor, 1 - Math.exp(-dt * 8));
      if (Math.abs(mat.color.r - targetColor.r) + Math.abs(mat.color.g - targetColor.g) + Math.abs(mat.color.b - targetColor.b) < 0.01) mat.color.copy(targetColor);
    }
    mat.opacity += (target - mat.opacity) * (1 - Math.exp(-dt * 10));
    if (Math.abs(mat.opacity - target) < 0.004) mat.opacity = target;
    const transparent = mat.opacity < 0.995 * maxOpacity || maxOpacity < 1;
    if (transparent !== mat.transparent) {
      mat.transparent = transparent;
      mat.depthWrite = !transparent;
      mat.needsUpdate = true;
    }
    m.visible = mat.opacity > 0.01;
    // selected: soft pulse so the structure is easy to spot; hover: light tint
    const pulse = 0.5 + 0.5 * Math.sin(clock.elapsedTime * 3);
    // neighbours in "highlight" mode blink gently (slower, so they don't compete with the selection)
    const nbPulse = 0.5 + 0.5 * Math.sin(clock.elapsedTime * 2.2);
    const glow = peeked ? 0.55 + 0.2 * pulse : selected ? 0.4 + 0.25 * pulse : hovered.current ? 0.22 : isNb && state.nb === 'highlight' ? 0.08 + 0.3 * nbPulse : 0;
    // neighbour view: the selection shows through its (see-through) neighbours more strongly
    if (selected) overlay.opacity = Math.min(1, overlayBase * (state.nb !== 'off' ? 2 : 1)) * (0.75 + 0.25 * pulse);
    if (peeked) peekOverlay.opacity = (LINE_SYSTEMS.has(entry.system) ? 0.9 : 0.35) * (0.7 + 0.3 * pulse);
    mat.emissive.copy(glow ? (peeked ? PEEK : ACCENT) : BLACK);
    mat.emissiveIntensity = glow;
  });

  const overlayBase = LINE_SYSTEMS.has(entry.system) ? 0.95 : entry.system === 'bones' || entry.system === 'muscles' || entry.system === 'soft' || entry.system === 'regions' ? 0.16 : 0.55;
  // Selected structures also draw a soft silhouette through everything in front of them,
  // so a nerve inside the mandible is still visible when picked.
  const overlay = useMemo(
    () =>
      jawPatch(new THREE.MeshBasicMaterial({
        color: LINE_SYSTEMS.has(entry.system) ? '#00a8ff' : '#2a8fb8',
        transparent: true,
        opacity: overlayBase,
        depthTest: false,
        depthWrite: false,
        forceSinglePass: true,
      }), entry.id),
    [entry.id, entry.system, overlayBase],
  );

  // neighbour chip under the pointer: drawn through everything in front of it
  const peekOverlay = useMemo(
    () => jawPatch(new THREE.MeshBasicMaterial({ color: PEEK, transparent: true, opacity: 0.4, depthTest: false, depthWrite: false, forceSinglePass: true }), entry.id),
    [entry.id],
  );
  useEffect(() => () => peekOverlay.dispose(), [peekOverlay]);

  const clickable = vis === 'on';
  // Hidden/faded structures never get a pointer-out event, so clear their hover state here
  // (otherwise the hover label and glow stay stuck on screen).
  useEffect(() => {
    if (!clickable && hovered.current) {
      hovered.current = false;
      onHover(null);
      document.body.style.cursor = '';
    }
  }, [clickable, onHover]);
  if (takenOver) return null;
  return (
    <>
    {selected && <mesh geometry={geometry} material={overlay} renderOrder={20} raycast={() => null} />}
    {peeked && <mesh geometry={geometry} material={peekOverlay} renderOrder={21} raycast={() => null} />}
    {guideColor && LINE_SYSTEMS.has(entry.system) && <GuideOutline id={entry.id} geometry={geometry} color={guideColor} faint={!!activeGuide?.surgery} />}
    <mesh
      ref={mesh}
      geometry={geometry}
      material={mat}
      raycast={
        !clickable
          ? () => null
          : isJawRigid(entry.id)
            ? function (this: THREE.Mesh, rc, hits) {
                // picked where it is drawn, also with the mouth open
                if (jawAtRest()) return THREE.Mesh.prototype.raycast.call(this, rc, hits);
                const m0 = this.matrixWorld.clone();
                this.matrixWorld.multiply(jawMatrix);
                THREE.Mesh.prototype.raycast.call(this, rc, hits);
                this.matrixWorld.copy(m0);
              }
            : THREE.Mesh.prototype.raycast
      }
      onPointerOver={(e: ThreeEvent<PointerEvent>) => {
        e.stopPropagation();
        if (e.pointerType === 'touch') return; // phones: tap selects, no hover label
        hovered.current = true;
        onHover({ id: entry.id, label: entry.name, p: e.point.clone() });
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        hovered.current = false;
        onHover(null);
        document.body.style.cursor = '';
      }}
      onClick={(e) => {
        e.stopPropagation();
        if (e.delta > 4) return; // it was a drag
        dispatch({ type: 'select', id: entry.id });
      }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        dispatch({ type: 'select', id: entry.id, focus: true });
      }}
    />
    </>
  );
});

function Landmarks({ onHover }: { onHover: (h: { id: string; label: string; p: THREE.Vector3 } | null) => void }) {
  const { manifest, state, dispatch } = useAtlas();
  const geom = useMemo(() => new THREE.SphereGeometry(0.16, 16, 12), []);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#1f8fb5', roughness: 0.3, emissive: '#0b4a60', emissiveIntensity: 0.4 }), []);
  const matSel = useMemo(
    // shot mode: a larger marker drawn on top, so landmarks on the inner side of the bone are visible
    // selected: warm orange, larger and drawn through bone, so it stands out from the other (teal) dots
    () => new THREE.MeshBasicMaterial({ color: SHOT_MODE ? '#1f8fb5' : '#f08a00', depthTest: false }),
    [],
  );
  const shown = manifest.landmarks.filter((l) => !SHOT_MODE || l.id === state.selected);
  const dot = (l: (typeof shown)[number]) => (
        <mesh
          key={l.id}
          position={l.position}
          scale={SHOT_MODE ? 2.2 : state.selected === l.id ? 1.9 : 1}
          geometry={geom}
          material={state.selected === l.id ? matSel : mat}
          renderOrder={5}
          onPointerOver={(e) => {
            e.stopPropagation();
            if (e.pointerType === 'touch') return;
            onHover({ id: l.id, label: l.name, p: e.eventObject.getWorldPosition(new THREE.Vector3()) });
            document.body.style.cursor = 'pointer';
          }}
          onPointerOut={() => {
            onHover(null);
            document.body.style.cursor = '';
          }}
          onClick={(e) => {
            e.stopPropagation();
            dispatch({ type: 'select', id: l.id });
          }}
        />
  );
  return (
    <>
      {shown.filter((l) => !isJawLandmark(l.id)).map(dot)}
      <JawGroup>{shown.filter((l) => isJawLandmark(l.id)).map(dot)}</JawGroup>
    </>
  );
}

/** Measures what the selected structure touches / runs inside / lies close to (off the render path). */
function NeighbourFinder({ nodes }: { nodes: Record<string, THREE.Mesh> }) {
  const { state, dispatch, byId, manifest } = useAtlas();
  useEffect(() => {
    const sel = state.selected ? byId[state.selected] : undefined;
    if (!sel) return;
    // let the selection animate first; the measurement takes ~50–300 ms
    const t = setTimeout(() => {
      try {
        const data = computeNeighbours(sel, manifest.structures, (id) => nodes[id]?.geometry);
        // read by pipeline/seo_snapshots.mjs to list neighbours on the static pages
        (window as unknown as { __odontNeighbours?: unknown }).__odontNeighbours = data;
        dispatch({ type: 'neighbours', data });
      } catch (e) {
        console.error('neighbour search failed', e);
        dispatch({ type: 'neighbours', data: { forId: sel.id, inside: [], touches: [], near: [] } });
      }
    }, 350);
    return () => clearTimeout(t);
  }, [state.selected, byId, manifest, nodes, dispatch]);
  return null;
}

const DIRS: Record<Exclude<ViewName, 'home'>, THREE.Vector3> = {
  front: new THREE.Vector3(0, 0.08, 1),
  left: new THREE.Vector3(1, 0.08, 0.02), // patient's left side
  right: new THREE.Vector3(-1, 0.08, 0.02),
  top: new THREE.Vector3(0, 1, 0.25),
  bottom: new THREE.Vector3(0, -1, 0.35),
};
const HOME_DIR = new THREE.Vector3(0.62, 0.2, 0.76);
/** Shot mode: small structures get more surrounding context, large ones (mandible, skull bones) less. */
const shotZoom = (radius: number) => 1.15 + 0.75 * THREE.MathUtils.clamp((4.5 - radius) / 2.9, 0, 1);

function CameraRig({ frames }: { frames: { all: THREE.Box3; teeth: THREE.Box3 } }) {
  const { state } = useAtlas();
  const { nodes } = useGLTF(MODEL_URL, DRACO_URL) as unknown as { nodes: Record<string, THREE.Mesh> };
  const { landmarkById, guideStep, byId, manifest, activeGuide } = useAtlas();
  // a surgery's kit carries the camera its visibility check chose for every step and screen type
  const kit = useSurgeryKit(activeGuide?.surgery?.kit);
  const kitView = state.guide && kit?.kit.views ? kit.kit.views[state.guide.step] : undefined;
  // measuring aid: a runner-up camera on request (window.__odontSurgery.view)
  const [pickN, setPickN] = useState(0);
  useEffect(() => {
    const f = () => setPickN((n) => n + 1);
    window.addEventListener('odont-view', f);
    return () => window.removeEventListener('odont-view', f);
  }, []);
  // centre of each tooth by FDI number: the dental frame for "buccal@38"-style camera directions
  const toothCentres = useMemo(() => {
    const out: Record<number, Vec3> = {};
    for (const s of manifest.structures) {
      const g = s.fdi ? nodes[s.id]?.geometry : undefined;
      if (!g) continue;
      g.computeBoundingBox();
      const c = g.boundingBox!.getCenter(new THREE.Vector3());
      out[s.fdi!] = [c.x, c.y, c.z];
    }
    return out;
  }, [manifest, nodes]);
  const pl = usePlayer();
  const looking = pl.seeThrough && pl.canSee;
  const controls = useRef<OrbitControlsImpl>(null);
  const { camera, size } = useThree();
  const anim = useRef<{ t: number; fp: THREE.Vector3; ft: THREE.Vector3; tp: THREE.Vector3; tt: THREE.Vector3 } | null>(null);

  // Floating panels cover part of the canvas on desktop: shift the projection centre into the
  // free space between them and fit to that width.
  const layout: Layout = useMemo(() => {
    const none = { left: 0, right: 0, top: 0, bottom: 0 };
    const plain = (covered: Layout['covered']): Layout => ({ name: 'live', width: size.width, height: size.height, covered });
    if (SHOT_MODE) return plain(none);
    const l = document.querySelector('.atlas-panel-left')?.getBoundingClientRect();
    const r = document.querySelector('.atlas-panel-right')?.getBoundingClientRect();
    // guide on a phone: its card covers the lower part — keep the subject above it (same rule as the
    // visibility checks in tools/surgery, src/anatomy/camera.ts LAYOUTS)
    // guide running: the card covers the bottom (phone) or the left (desktop: fixed 400 px at 16 px) — the same
    // numbers the surgery visibility checks use (no DOM lookup: the card may not be on the page yet)
    if (state.guide) return guideLayout(size, window.innerHeight);
    if (window.innerWidth <= 1100) return plain(none);
    if (!l?.width || !r?.width) return plain(none);
    return plain({ ...none, left: l.right, right: size.width - r.left });
  }, [size.width, size.height, state.guide !== null]);
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    const s = viewShift(layout);
    // (the canvas may be only the top part of the layout: phone guides)
    if (Math.abs(s.x) > 1 || Math.abs(s.y) > 1 || layout.height !== size.height) cam.setViewOffset(layout.width, layout.height, -s.x, -s.y, size.width, size.height);
    else {
      cam.clearViewOffset();
      cam.aspect = size.width / size.height;
    }
    cam.updateProjectionMatrix();
  }, [layout, size, camera]);

  const fitDistance = (radius: number) => fitLayout(radius, layout, (camera as THREE.PerspectiveCamera).fov);

  useEffect(() => {
    const c = controls.current;
    if (!c) return;
    const cmd = state.camera;
    let target: THREE.Vector3, pos: THREE.Vector3;
    if (cmd.kind === 'view') {
      // Frame the jaws: centre on the teeth, distance from a sphere around jaws + lower skull.
      const centre = frames.teeth.getCenter(new THREE.Vector3()).add(new THREE.Vector3(0, -0.5, -1.5));
      const phone = size.width <= 1100;
      // Phones have a short, wide stage: step back a little more and aim slightly higher (whole skull).
      const radius = frames.teeth.getSize(new THREE.Vector3()).length() * (phone ? 1.45 : 1.25);
      if (phone) centre.y += 1.5;
      const dir = cmd.view === 'home' ? HOME_DIR : DIRS[cmd.view];
      target = centre;
      pos = centre.clone().addScaledVector(dir.clone().normalize(), fitDistance(radius));
    } else if (cmd.kind === 'pose') {
      target = new THREE.Vector3(...cmd.t);
      pos = new THREE.Vector3(...cmd.p);
    } else if (cmd.kind === 'guide' && kitView && cmd.group === undefined) {
      const cls = layoutClass(size.width);
      const ov = viewOverride.step === state.guide?.step && viewOverride.layout === cls ? viewOverride.index : -1;
      const v = viewPose((ov >= 0 ? kitView.alt?.[cls]?.[ov] : undefined) ?? kitView[cls], layout);
      target = new THREE.Vector3(...v.target);
      pos = new THREE.Vector3(...v.position);
      if (looking && kit?.kit.inside) {
        const w = viewPose(kit.kit.inside[cls], layout);
        target.set(...w.target);
        pos.set(...w.position);
      } else if (looking && kit?.kit.measures) {
        // looking through the bone: the same direction, moved and stepped back so that what is measured is in the picture too
        const box = new THREE.Box3().setFromPoints([target, ...kit.kit.measures.filter((x) => !x.planOnly).flatMap((x) => [new THREE.Vector3(...x.a), new THREE.Vector3(...x.b)])]);
        const back = pos.clone().sub(target), centre = box.getCenter(new THREE.Vector3());
        back.setLength(Math.max(back.length(), fitDistance(box.getSize(new THREE.Vector3()).length() * 0.62)));
        target = centre;
        pos = centre.clone().add(back);
      }
    } else if (cmd.kind === 'guide' && guideStep?.camera && cmd.group === undefined) {
      // exact camera from the step (e.g. computed with `npm run scene -- frame`)
      target = new THREE.Vector3(...guideStep.camera.target);
      pos = new THREE.Vector3(...guideStep.camera.position);
      if (guideStep.camera.fit) pos.sub(target).setLength(fitDistance(guideStep.camera.fit)).add(target);
    } else if (cmd.kind === 'guide') {
      if (!guideStep) return;
      // frame the step's highlighted structures (or one colour group when its legend chip is tapped)
      const groups = cmd.group !== undefined ? [guideStep.groups[cmd.group]].filter(Boolean) : guideStep.frameOn ? guideStep.frameOn.map((i) => guideStep.groups[i]) : guideStep.groups;
      const box = new THREE.Box3();
      for (const g of groups) {
        for (const id of g.ids) {
          const geo = nodes[id]?.geometry;
          if (!geo) continue;
          geo.computeBoundingBox();
          box.union(geo.boundingBox!);
        }
        for (const id of g.landmarks) {
          const lm = landmarkById[id];
          if (lm) box.expandByPoint(new THREE.Vector3(...lm.position));
        }
      }
      if (box.isEmpty()) return;
      const centre = box.getCenter(new THREE.Vector3());
      const radius = Math.max(box.getSize(new THREE.Vector3()).length() / 2, guideStep.radius ?? 4);
      target = centre;
      // an anatomical direction ("buccal@38") from the real tooth positions, else the named view
      const look = guideStep.look ? parseDir(guideStep.look, toothCentres) : null;
      if (guideStep.look && !look) console.error(`unknown look direction "${guideStep.look}"`);
      pos = centre.clone().addScaledVector(new THREE.Vector3(...(look ?? GUIDE_DIRS[guideStep.view])).normalize(), fitDistance(radius) * 1.08);
    } else {
      const geo = nodes[cmd.id]?.geometry;
      const lm = landmarkById[cmd.id];
      let centre: THREE.Vector3, radius: number;
      if (geo) {
        geo.computeBoundingSphere();
        centre = geo.boundingSphere!.center.clone();
        // thin nerves/vessels: keep enough jaw and teeth in view to know where you are
        radius = Math.max(geo.boundingSphere!.radius, LINE_SYSTEMS.has(byId[cmd.id]?.system ?? '') ? 3.5 : 1.6);
      } else if (lm) {
        centre = new THREE.Vector3(...lm.position);
        radius = 4.5; // enough jaw around the point to know where you are
      } else return;
      let dir = camera.position.clone().sub(c.target).normalize();
      // Shot mode: look from the structure's own side (left/right, front/back), so it isn't hidden behind the skull.
      if (SHOT_MODE || lm)
        dir = new THREE.Vector3(Math.abs(centre.x) < 0.5 ? 0.3 : Math.sign(centre.x) * 0.8, 0.15, centre.z < -2 ? -0.6 : 0.75).normalize();
      target = centre;
      pos = centre.clone().addScaledVector(dir, fitDistance(radius) * (SHOT_MODE ? shotZoom(radius) : 1.15));
    }
    anim.current = { t: 0, fp: camera.position.clone(), ft: c.target.clone(), tp: pos, tt: target };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.camera.n, !!kitView, pickN, looking]);

  useEffect(() => {
    cameraPose.get = () => {
      const t = controls.current?.target ?? new THREE.Vector3();
      return { p: camera.position.toArray() as [number, number, number], t: t.toArray() as [number, number, number] };
    };
    return () => {
      cameraPose.get = undefined;
    };
  }, [camera]);

  // First frame: jump straight to home without animation.
  const first = useRef(true);
  useFrame((_, dt) => {
    const a = anim.current;
    const c = controls.current;
    if (!a || !c) return;
    if (first.current) {
      first.current = false;
      a.t = 1;
    }
    a.t = Math.min(1, a.t + dt / 0.9);
    const k = ease(a.t);
    camera.position.lerpVectors(a.fp, a.tp, k);
    c.target.lerpVectors(a.ft, a.tt, k);
    c.update();
    if (a.t >= 1) anim.current = null;
  });

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enableDamping
      dampingFactor={0.12}
      minDistance={activeGuide?.surgery ? MIN_DISTANCE_SURGERY : 3}
      maxDistance={120}
      onStart={() => (anim.current = null)}
    />
  );
}

useGLTF.preload(MODEL_URL, DRACO_URL);

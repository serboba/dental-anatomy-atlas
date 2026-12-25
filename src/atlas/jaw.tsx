// The moving lower jaw: every structure's shader gets the jaw's matrix and moves with it by its own weight
// (public/models/jaw.bin: 0 = hangs on the skull … 1 = part of the mandible), so the mandible and lower teeth move as
// one, muscles stretch between their attachments, and the discs glide on their own. Motion and checks: jawMotion.ts,
// tools/jaw/build.ts, docs/JAW.md. A guide step says how the jaw moves (guides.ts `jaw`); JawControls lets you do it.
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import * as THREE from 'three';
import data from './jaw.json';
import { JAW_REST, discMatrix, incisorAt, jawMotion, type JawAxis, type JawData, type JawPose, type JawStep } from './jawMotion';
import { SHOT_MODE, useAtlas } from './store';

const JAW = data as unknown as JawData & { weights: { id: string; offset: number; count: number }[] };

// ---------------------------------------------------------------- shared state (one jaw on the page)
const uJaw = { value: new THREE.Matrix4() };
const uDisc = { left: { value: new THREE.Matrix4() }, right: { value: new THREE.Matrix4() } };
const cur: JawPose = { ...JAW_REST };
const ctl = { playing: false, manual: null as Partial<JawPose> | null, t: 0 };
let version = 0;
const subs = new Set<() => void>();
const bump = () => {
  version++;
  subs.forEach((f) => f());
};
const useJawVersion = () => useSyncExternalStore((f) => (subs.add(f), () => void subs.delete(f)), () => version, () => 0);
export const jawMatrix = uJaw.value;
export const jawAtRest = () => cur.open < 1e-4 && cur.forward < 1e-4 && Math.abs(cur.side) < 1e-4;
const RIGID = /^(mandible$|lower_)/;
/** Structures that move as one piece with the mandible (picked with the mouse where they are drawn). */
export const isJawRigid = (id: string) => RIGID.test(id);

/** Adds the jaw's motion to a material (before anything else changes its shader). Meshes without weights stay put. */
export function jawPatch<T extends THREE.Material>(mat: T, id: string, cut?: { value: number }): T {
  const disc = /^articular_disc/.test(id) ? (/_right$/.test(id) ? uDisc.right : uDisc.left) : null;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uJaw = disc ?? uJaw;
    sh.vertexShader =
      'attribute float aJaw;\nuniform mat4 uJaw;\n' +
      sh.vertexShader
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = mix(objectNormal, mat3(uJaw) * objectNormal, aJaw);')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = mix(transformed, (uJaw * vec4(transformed, 1.0)).xyz, aJaw);');
    if (!cut) return;
    // cut open (guides.ts `cut`): what is seen of the inside is the cut surface — one flat, slightly darker colour.
    // cut: 0 = whole, 1 = cut, −1 = cut, and the mesh winds its triangles inwards
    sh.uniforms.uCut = cut;
    sh.fragmentShader =
      'uniform float uCut;\n' +
      sh.fragmentShader.replace('#include <opaque_fragment>', 'if (uCut != 0.0 && gl_FrontFacing == (uCut < 0.0)) outgoingLight = diffuseColor.rgb * 0.78;\n#include <opaque_fragment>');
  };
  mat.customProgramCacheKey = () => (cut ? 'jaw-cut' : 'jaw');
  return mat;
}

let weights: Promise<Uint8Array> | null = null;
function attach(nodes: Record<string, THREE.Mesh>, w: Uint8Array) {
  for (const s of JAW.weights) {
    const g = nodes[s.id]?.geometry;
    if (!g || g.getAttribute('aJaw')) continue;
    if (g.getAttribute('position').count !== s.count) {
      console.error(`jaw.bin does not fit ${s.id}: run npm run jaw`);
      continue;
    }
    g.setAttribute('aJaw', new THREE.BufferAttribute(w.slice(s.offset, s.offset + s.count), 1, true));
  }
}

/** The "Open mouth" button: as far as a patient opens for an examination. */
const MOUTH_OPEN: JawPose = { open: 0.8, forward: 0, side: 0 };
const full = (p?: Partial<JawPose>): JawPose => ({ ...JAW_REST, ...p });
const mix = (a: JawPose, b: JawPose, t: number): JawPose => ({ open: a.open + (b.open - a.open) * t, forward: a.forward + (b.forward - a.forward) * t, side: a.side + (b.side - a.side) * t });
const hump = (t: number) => 0.5 - 0.5 * Math.cos(2 * Math.PI * t);

/** The pose at time t (s) of a step's loop. */
function loopPose(j: JawStep, t: number): JawPose {
  const to = full(j.pose), from = full(j.from);
  if (j.play === 'both-sides') return mix(from, { ...to, side: to.side * Math.sin((2 * Math.PI * t) / 5) }, 1);
  if (j.play === 'chew') {
    // a chewing cycle seen from the front is a drop: down, out to the working side, and back up onto the teeth
    const p = (t / 1.15) % 1;
    const down = Math.pow(hump(p), 0.8);
    return { open: to.open * down, forward: 0, side: to.side * Math.sin(Math.PI * Math.min(1, Math.max(0, (p - 0.25) / 0.72))) * (p > 0.25 ? 1 : 0) };
  }
  // to and fro, with a short rest at both ends
  const T = 4.6, p = (t % T) / T;
  const e = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
  return mix(from, to, p < 0.5 ? e((p - 0.06) / 0.36) : 1 - e((p - 0.56) / 0.36));
}

/** Drives the jaw from the current guide step, and draws its traces. Rendered once inside the scene. */
export function JawDriver({ nodes }: { nodes: Record<string, THREE.Mesh> }) {
  const { state, guideStep, activeGuide } = useAtlas();
  const step = guideStep?.jaw;
  const mouth = state.mouth && !state.guide;
  const wanted = mouth || !!activeGuide?.steps.some((s) => s.jaw);
  useEffect(() => {
    if (!wanted) return;
    weights ??= fetch(`${import.meta.env.BASE_URL}models/jaw.bin`)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error('jaw.bin'))))
      .then((b) => new Uint8Array(b));
    let live = true;
    weights.then((w) => live && attach(nodes, w)).catch(() => (weights = null));
    return () => {
      live = false;
    };
  }, [wanted, nodes]);
  useEffect(() => {
    ctl.playing = !!step?.play && !SHOT_MODE && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    ctl.manual = null;
    ctl.t = 0;
    bump();
  }, [step]);
  useEffect(() => {
    // for recordings and checks
    (window as unknown as { __odontJaw?: unknown }).__odontJaw = {
      pose: (p: Partial<JawPose>) => {
        ctl.playing = false;
        ctl.manual = full(p);
        Object.assign(cur, ctl.manual);
        bump();
      },
      state: () => ({ ...cur }),
    };
  }, []);
  const last = useRef(0);
  useFrame((_, dt) => {
    const d = Math.min(dt, 0.1);
    let target: JawPose = JAW_REST;
    if (step) {
      if (ctl.playing) {
        ctl.t += d;
        target = loopPose(step, ctl.t);
      } else target = ctl.manual ? { ...full(step.pose), ...ctl.manual } : full(step.pose);
    } else if (mouth) target = MOUTH_OPEN;
    const k = SHOT_MODE ? 1 : 1 - Math.exp(-d * (ctl.playing ? 14 : 9));
    if (jawAtRest() && target === JAW_REST && uJaw.value.elements[13] === 0 && uJaw.value.elements[14] === 0) return;
    for (const a of ['open', 'forward', 'side'] as const) {
      cur[a] += (target[a] - cur[a]) * k;
      if (Math.abs(cur[a] - target[a]) < 1e-4) cur[a] = target[a];
    }
    const mo = jawMotion(JAW, cur);
    uJaw.value.copy(mo.matrix);
    uDisc.left.value.copy(discMatrix(JAW, mo.glideL, 'left'));
    uDisc.right.value.copy(discMatrix(JAW, mo.glideR, 'right'));
    // the read-out and the sliders follow, a few times a second
    last.current += d;
    if (last.current > 0.08) {
      last.current = 0;
      bump();
    }
  });
  if (!step?.trace) return null;
  return (
    <>
      {step.trace.includes('incisor') && <IncisorTrace step={step} />}
      {step.trace.includes('condyle') && <CondyleTrace />}
    </>
  );
}

const STILL = new THREE.Matrix4();
/** The matrix that moves a (rigid) structure with the jaw; live — it changes from frame to frame. */
export function jawMatrixOf(id: string): THREE.Matrix4 {
  if (/^articular_disc/.test(id)) return (/_right$/.test(id) ? uDisc.right : uDisc.left).value;
  return isJawRigid(id) ? uJaw.value : STILL;
}

const LM_JAW = /^lm_(mandib|base_of_mand|body_of_mand|digastric_fossa|gnathion|inferior_mental|superior_mental|mental_|mylohyoid_line|oblique_line|sublingual_fossa|coronoid|condylar_process|angle_of_mand|retromolar|lingula)/;
/** Landmarks on the mandible. */
export const isJawLandmark = (id: string) => LM_JAW.test(id);
/** What is inside moves with the mandible. */
export function JawGroup({ children }: { children: ReactNode }) {
  const g = useRef<THREE.Group>(null);
  useFrame(() => {
    if (!g.current) return;
    g.current.matrixAutoUpdate = false;
    g.current.matrix.copy(uJaw.value);
    g.current.matrixWorldNeedsUpdate = true;
  });
  return <group ref={g}>{children}</group>;
}

/** A label's anchor carried along with the jaw. */
export function carryPoint(p: THREE.Vector3, weight: number, out: THREE.Vector3): THREE.Vector3 {
  return out.copy(p).applyMatrix4(uJaw.value).lerp(p, 1 - weight);
}

const TRACE = '#d55e00';
const line = (pts: THREE.Vector3[], r: number) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), Math.max(8, pts.length * 4), r, 8, false);
/** The limits of the movement of the lower front teeth (Posselt's envelope, side view), and the point itself. */
function IncisorTrace({ step }: { step: JawStep }) {
  const dot = useRef<THREE.Mesh>(null);
  const geo = useMemo(() => {
    const N = 24, at = (o: number, f: number, s = 0) => incisorAt(JAW, { open: o, forward: f, side: s });
    const seq = (f: (t: number) => THREE.Vector3) => Array.from({ length: N + 1 }, (_, i) => f(i / N));
    const lines = [seq((t) => at(t, 0))]; // opening and closing
    if (step.controls?.includes('forward')) lines.push(seq((t) => at(0, t)), seq((t) => at(t, 1)));
    if (step.controls?.includes('side')) lines.push(seq((t) => at(0, 0, -1 + 2 * t)), seq((t) => at(t, 0, 1)), seq((t) => at(t, 0, -1)));
    return lines.map((l) => line(l, 0.035));
  }, [step]);
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ color: TRACE, transparent: true, opacity: 0.55, depthTest: false }), []);
  const dotMat = useMemo(() => new THREE.MeshBasicMaterial({ color: TRACE, depthTest: false }), []);
  const ball = useMemo(() => new THREE.SphereGeometry(0.13, 20, 14), []);
  useEffect(() => () => geo.forEach((g) => g.dispose()), [geo]);
  useEffect(() => () => [mat, dotMat, ball].forEach((x) => x.dispose()), [mat, dotMat, ball]);
  useFrame(() => void dot.current?.position.copy(incisorAt(JAW, cur)));
  return (
    <>
      {geo.map((g, i) => (
        <mesh key={i} geometry={g} material={mat} renderOrder={22} raycast={() => null} />
      ))}
      <mesh ref={dot} geometry={ball} material={dotMat} renderOrder={23} raycast={() => null} />
    </>
  );
}
/** The way of the left condyle along the eminence, and its centre. */
function CondyleTrace() {
  const dot = useRef<THREE.Mesh>(null);
  const geo = useMemo(() => line(Array.from({ length: 21 }, (_, i) => jawMotion(JAW, { open: i / 20, forward: 0, side: 0 }).left), 0.022), []);
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ color: TRACE, transparent: true, opacity: 0.75, depthTest: false }), []);
  const ball = useMemo(() => new THREE.SphereGeometry(0.075, 20, 14), []);
  useEffect(() => () => [geo, mat, ball].forEach((x) => x.dispose()), [geo, mat, ball]);
  useFrame(() => void dot.current?.position.copy(jawMotion(JAW, cur).left));
  return (
    <>
      <mesh geometry={geo} material={mat} renderOrder={22} raycast={() => null} />
      <mesh ref={dot} geometry={ball} material={mat} renderOrder={23} raycast={() => null} />
    </>
  );
}

// ---------------------------------------------------------------- controls in the step card
const REST_TIP = incisorAt(JAW, JAW_REST);
/** What is measured in the mouth: between the front teeth, forwards, to the side (mm). */
export function jawReadout(p: JawPose) {
  const q = incisorAt(JAW, p), overbite = 1.1;
  return {
    open: Math.max(0, Math.round(q.distanceTo(REST_TIP) * 10 - (p.open > 0.04 ? overbite : 0))),
    forward: Math.round(Math.max(0, incisorAt(JAW, { ...JAW_REST, forward: p.forward }).z - REST_TIP.z) * 10),
    side: Math.round((q.x - REST_TIP.x) * 10),
  };
}
const NAMES: Record<JawAxis, string> = { open: 'Open', forward: 'Forwards', side: 'Side to side' };

export function JawControls({ step }: { step: JawStep }) {
  useJawVersion();
  const [, setTick] = useState(0);
  const set = (a: JawAxis, v: number) => {
    ctl.playing = false;
    ctl.manual = { ...cur, [a]: v };
    bump();
    setTick((n) => n + 1);
  };
  const r = jawReadout(cur);
  const text: Record<JawAxis, string> = { open: `${r.open} mm`, forward: `${r.forward} mm`, side: r.side === 0 ? 'centre' : `${Math.abs(r.side)} mm ${r.side > 0 ? 'left' : 'right'}` };
  return (
    <div className="atlas-jaw" onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
      {(step.controls ?? ['open']).map((a) => (
        <label key={a} className="atlas-jaw-row">
          <span className="atlas-jaw-name">{NAMES[a]}</span>
          <input type="range" min={a === 'side' ? -1 : 0} max={1} step={0.01} value={cur[a]} onChange={(e) => set(a, Number(e.target.value))} aria-valuetext={text[a]} />
          <output>{text[a]}</output>
        </label>
      ))}
      {step.play && (
        <button
          className="atlas-btn-tonal atlas-jaw-play"
          aria-pressed={ctl.playing}
          onClick={() => {
            ctl.playing = !ctl.playing;
            if (ctl.playing) ctl.manual = null;
            else ctl.manual = { ...cur };
            bump();
          }}
        >
          {ctl.playing ? 'Pause' : 'Play'}
        </button>
      )}
    </div>
  );
}

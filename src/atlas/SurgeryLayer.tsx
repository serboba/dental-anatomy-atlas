// Surgery walkthroughs in 3D, drawn from the surgery's kit (src/surgery/kit.ts, built and checked by
// `npm run surgery -- kit`): the bone with its refined window, the soft-tissue shell with its flap (split along
// the incision, so it lifts cleanly), the tooth in pieces moving along their collision-checked paths, the needle
// of the nerve block, the bur, the incision and the sutures. Each effect animates from the visual state of the
// previous step to the current one; every visual state comes from a checked surgery state.
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import type { BinRef, SurgeryKit, VisualState } from '../surgery/kit';
import { VISUAL_ORDER, VISUAL_ZERO, seenScore } from '../surgery/kit';
import { guideCovered, layoutClass } from '../anatomy/camera';
import { measureProbe, probeObject, uiRects, type SeenPart } from './seen';
import { poseAt } from '../surgery/motion';
import { SHOT_MODE, useAtlas } from './store';
import { SURGERY_COLORS, colorOf } from './systems';
import type { StructureEntry } from './types';

type Key = keyof VisualState;
/** A measuring aid: show runner-up camera `index` of the kit for the current step (−1 = the chosen one). */
export const viewOverride = { step: -1, layout: '', index: -1 };
const SEEN_OVERLAY = typeof location !== 'undefined' && new URLSearchParams(location.search).has('seen');

export interface SeenScore {
  key: string;
  what: string;
  kind: 'action' | 'orientation';
  shape: 'surface' | 'curve';
  seen: number;
  size: number;
  score: number;
}
interface SurgeryHooks {
  busy: () => boolean;
  state: () => VisualState;
  pose: (s: Partial<VisualState>) => void;
  seen: () => Promise<SeenScore[]>;
  view: (index: number) => number;
  camera: () => { position: number[]; look: number[] };
  checks: SurgeryKit['checks'];
}

/** The app's own objects that draw a target (tagged with userData.seen by the components below); `flap` is the
 *  flap part of the tissue shell. They are left out of what can hide the target. */
function ownParts(scene: THREE.Scene, tags: string[]): SeenPart[] {
  const out: SeenPart[] = [];
  scene.traverse((o) => {
    const tag = o.userData?.seen as string | undefined;
    if (!tag) return;
    if (tag === 'tissue' && tags.includes('flap')) out.push({ obj: o, part: o.userData.part });
    else if (tags.includes(tag)) out.push({ obj: o });
  });
  return out;
}
/** effects animate one after another in this order (forward steps); seconds each */
const ORDER = VISUAL_ORDER;
const ease = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const V = (a: readonly number[]) => new THREE.Vector3(a[0], a[1], a[2]);
const GHOST = 0.07;
const DEBUG = typeof location !== 'undefined' && new URLSearchParams(location.search).has('kitdebug');

export interface LoadedKit {
  kit: SurgeryKit;
  arr: (r: BinRef) => Float32Array | Uint32Array;
}

const kitCache = new Map<string, Promise<LoadedKit>>();
/** Load a surgery kit (public/models/surgery/<id>.json + .bin). */
export function useSurgeryKit(id: string | undefined): LoadedKit | null {
  const [kit, setKit] = useState<LoadedKit | null>(null);
  useEffect(() => {
    if (!id) return setKit(null);
    let live = true;
    const base = `${import.meta.env.BASE_URL}models/surgery/`;
    if (!kitCache.has(id))
      kitCache.set(
        id,
        fetch(`${base}${id}.json`)
          .then((r) => r.json() as Promise<SurgeryKit>)
          .then(async (k) => {
            if (k.version !== 2) throw new Error('old kit');
            const buf = await (await fetch(`${base}${k.bin}`)).arrayBuffer();
            return { kit: k, arr: (r: BinRef) => (r.type === 'f32' ? new Float32Array(buf, r.offset, r.length) : new Uint32Array(buf, r.offset, r.length)) };
          }),
      );
    kitCache.get(id)!.then((k) => live && setKit(k)).catch(() => live && setKit(null));
    return () => {
      live = false;
    };
  }, [id]);
  return kit && kit.kit.id === id ? kit : null;
}

/** Some source meshes (the left side: mirrored in the source data) wind their triangles inwards. */
const flipCache = new WeakMap<THREE.BufferGeometry, boolean>();
function insideOut(g: THREE.BufferGeometry): boolean {
  let r = flipCache.get(g);
  if (r !== undefined) return r;
  const p = g.getAttribute('position');
  const ix = g.getIndex();
  let v = 0;
  const n = ix ? ix.count : p.count;
  const at = (i: number) => (ix ? ix.getX(i) : i);
  for (let i = 0; i < n; i += 3) {
    const a = at(i), b = at(i + 1), c = at(i + 2);
    const ax = p.getX(a), ay = p.getY(a), az = p.getZ(a), bx = p.getX(b), by = p.getY(b), bz = p.getZ(b), cx = p.getX(c), cy = p.getY(c), cz = p.getZ(c);
    v += ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx);
  }
  r = v < 0;
  flipCache.set(g, r);
  return r;
}

/** Shader patch: a flat colour for back faces (cut surfaces), and optionally per-vertex removal (bone window:
 *  `aRemove` < uBone is drilled away), the flap motion (flap vertices turn about the hinge by `aTurn`, the free edge first) and a raw
 *  colour for the tissue's inner layer and cut walls. */
function patch(mat: THREE.MeshStandardMaterial, opts: { back: string; flip?: boolean; remove?: boolean; flap?: boolean; raw?: boolean }) {
  const u = {
    uBack: { value: new THREE.Color(opts.back) },
    uBone: { value: 0 },
    uF: { value: 0 },
    uHinge: { value: new THREE.Vector3() },
    uAxis: { value: new THREE.Vector3(1, 0, 0) },
    uPart: { value: 0 },
    uRaw: { value: new THREE.Color(SURGERY_COLORS.mucosaUnder) },
  };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    let vs = sh.vertexShader;
    let fs = sh.fragmentShader;
    const vHead: string[] = [];
    const fHead = ['uniform vec3 uBack;'];
    if (opts.remove) {
      vHead.push('attribute float aRemove;', 'varying float vRemove;');
      fHead.push('uniform float uBone;', 'varying float vRemove;');
      vs = vs.replace('#include <begin_vertex>', '#include <begin_vertex>\nvRemove = aRemove;');
      fs = fs.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vRemove < uBone) discard;');
    }
    if (opts.flap) {
      vHead.push(
        'attribute float aFlap;',
        'attribute float aBend;',
        'attribute float aTurn;',
        'uniform vec3 uHinge;',
        'uniform vec3 uAxis;',
        'uniform float uF;',
        'vec3 surgRot(vec3 v, float a) { return v * cos(a) + cross(uAxis, v) * sin(a) + uAxis * dot(uAxis, v) * (1.0 - cos(a)); }',
        'varying float vSurgFlap;',
      );
      // uPart (visibility measurement only): 1 = everything but the flap, 2 = only the flap
      fHead.push('uniform float uPart;', 'varying float vSurgFlap;');
      fs = fs.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif ((uPart > 0.5 && uPart < 1.5 && vSurgFlap > 0.5) || (uPart > 1.5 && vSurgFlap < 0.5)) discard;');
      // same formula as flapPoint() in tools/surgery/visibility.ts
      vs = vs
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nfloat surgAmt = smoothstep(0.0, 1.0, clamp((uF - (1.0 - aBend) * 0.3) / 0.7, 0.0, 1.0)) * aFlap;\nfloat surgA = aTurn * surgAmt;\nobjectNormal = surgRot(objectNormal, surgA);')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = uHinge + surgRot(transformed - uHinge, surgA);\nvSurgFlap = aFlap;');
    }
    if (opts.raw) {
      vHead.push('attribute float aRaw;', 'varying float vRaw;');
      fHead.push('uniform vec3 uRaw;', 'varying float vRaw;');
      vs = vs.replace('#include <begin_vertex>', '#include <begin_vertex>\nvRaw = aRaw;');
      fs = fs.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, uRaw, clamp(vRaw, 0.0, 1.0));');
    }
    fs = fs.replace('#include <color_fragment>', `#include <color_fragment>\nif (${opts.flip ? '' : '!'}gl_FrontFacing) diffuseColor.rgb = uBack;`);
    sh.vertexShader = vHead.join('\n') + '\n' + vs;
    sh.fragmentShader = fHead.join('\n') + '\n' + fs;
  };
  mat.customProgramCacheKey = () => `surg-${!!opts.flip}-${!!opts.remove}-${!!opts.flap}-${!!opts.raw}`;
  return u;
}

function setOpacity(mat: THREE.Material, o: number) {
  mat.opacity = o;
  const t = o < 0.995;
  if (t !== mat.transparent) {
    mat.transparent = t;
    mat.depthWrite = !t;
    mat.needsUpdate = true;
  }
}

export function SurgeryLayer({ kit: loaded, nodes, byId }: { kit: LoadedKit; nodes: Record<string, THREE.Mesh>; byId: Record<string, StructureEntry> }) {
  const { kit, arr } = loaded;
  const { activeGuide, state, guideStep } = useAtlas();
  const { gl, invalidate } = useThree();
  useEffect(() => {
    const was = gl.localClippingEnabled;
    gl.localClippingEnabled = true;
    return () => void (gl.localClippingEnabled = was);
  }, [gl]);

  const visuals = activeGuide?.surgery?.visual ?? [];
  const step = Math.min(state.guide?.step ?? 0, visuals.length - 1);
  const target = visuals[step] ?? VISUAL_ZERO;
  const cur = useRef<VisualState>({ ...VISUAL_ZERO, ...target });
  const prevStep = useRef(step);
  const queue = useRef<{ key: Key; from: number; to: number; dur: number; t: number }[]>([]);

  // a new step: forward by one → each changed effect in turn; any other jump → quick cross-fade
  useEffect(() => {
    const forward = step === prevStep.current + 1;
    prevStep.current = step;
    const changed = ORDER.filter(([k]) => (cur.current[k] ?? 0) !== (target[k] ?? 0));
    if (SHOT_MODE && !new URLSearchParams(location.search).has('anim')) {
      cur.current = { ...VISUAL_ZERO, ...target };
      queue.current = [];
      return;
    }
    queue.current = changed.map(([k, dur]) => ({ key: k, from: cur.current[k] ?? 0, to: target[k] ?? 0, dur: forward ? dur : 0.35, t: 0 }));
  }, [step, target]);

  useFrame((_, dt) => {
    const q = queue.current;
    if (!q.length) return;
    const forward = q.some((x) => x.dur > 0.35);
    const active = forward ? [q[0]] : q;
    for (const a of active) {
      a.t = Math.min(1, a.t + dt / a.dur);
      cur.current[a.key] = a.from + (a.to - a.from) * ease(a.t);
    }
    queue.current = q.filter((x) => x.t < 1);
  });

  // for recorders and agents: is an animation running, and where is it?
  useEffect(() => {
    // pose(): freeze any in-between state (e.g. the needle half in) to photograph or check it
    // seen(): the exact visibility score of what this step must show, measured in the live view (src/atlas/seen.ts)
    const w = window as unknown as { __odontSurgery?: SurgeryHooks };
    w.__odontSurgery = {
      busy: () => queue.current.length > 0,
      state: () => ({ ...cur.current }),
      pose: (s) => {
        queue.current = [];
        Object.assign(cur.current, s);
        invalidate();
      },
      seen: () => seenNow(),
      // show runner-up camera `index` (−1: the chosen one); returns how many there are
      view: (index) => {
        viewOverride.step = stepRef.current;
        viewOverride.layout = layoutClass(three.size.width);
        viewOverride.index = index;
        window.dispatchEvent(new Event('odont-view'));
        return kit.views?.[stepRef.current]?.alt?.[layoutClass(three.size.width)]?.length ?? 0;
      },
      camera: () => ({ position: three.camera.position.toArray(), look: three.camera.getWorldDirection(new THREE.Vector3()).toArray() }),
      checks: kit.checks,
    };
    return () => void delete w.__odontSurgery;
  }, [kit, invalidate]);

  const three = useThree();
  const stepRef = useRef(step);
  stepRef.current = step;
  /** Pose each target's moment, measure it, then return to the step's end state. */
  async function seenNow(): Promise<SeenScore[]> {
    const spec = kit.views?.[stepRef.current];
    if (!spec) return [];
    const end = { ...cur.current };
    const frames = () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
    const canvas = three.gl.domElement;
    const W = canvas.clientWidth, H = canvas.clientHeight;
    const card = document.querySelector('.atlas-guide')?.getBoundingClientRect();
    const cov = guideCovered(W, H, card?.width ? card.right - canvas.getBoundingClientRect().left : null);
    const free = { x: cov.left, y: cov.top, w: W - cov.left - cov.right, h: H - cov.top - cov.bottom };
    const out: SeenScore[] = [];
    for (const t of spec.targets) {
      queue.current = [];
      Object.assign(cur.current, t.at);
      await frames();
      const pr = t.probe;
      let geometry: THREE.BufferGeometry | null = null;
      if ('mesh' in pr) geometry = nodes[pr.mesh]?.geometry ?? null;
      else if ('pos' in pr) {
        geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(arr(pr.pos) as Float32Array, 3));
        geometry.setIndex(new THREE.BufferAttribute(arr(pr.tris) as Uint32Array, 1));
      }
      const probe = probeObject('pts' in pr ? { pts: pr.pts } : { geometry: geometry! });
      const r = measureProbe(three.gl, three.scene, three.camera, probe, ownParts(three.scene, t.hide), uiRects(canvas), free, t.shape);
      if ('pos' in pr) geometry?.dispose();
      out.push({ key: t.key, what: t.what, kind: t.kind, shape: t.shape, seen: r.seen, size: r.size, score: seenScore(t.kind, t.shape, r.seen, r.size) });
    }
    Object.assign(cur.current, end);
    await frames();
    return out;
  }

  // ?seen: show the live scores of each step once it has settled
  useEffect(() => {
    if (!SEEN_OVERLAY) return;
    let live = true;
    const box = document.querySelector('.atlas-seen') ?? document.body.appendChild(Object.assign(document.createElement('div'), { className: 'atlas-seen' }));
    box.textContent = 'measuring…';
    const run = async () => {
      while (live && queue.current.length) await new Promise((r) => setTimeout(r, 200));
      await new Promise((r) => setTimeout(r, 1600)); // the camera's move
      if (!live) return;
      const res = await seenNow();
      if (!live) return;
      box.innerHTML = res.map((x) => `<div class="${x.score >= 1 ? 'ok' : 'bad'}">${x.score >= 1 ? '✓' : '✗'} ${x.what}: seen ${Math.round(x.seen * 100)}%, size ${Math.round(x.size * 100)}%</div>`).join('');
      box.setAttribute('data-done', String(stepRef.current));
    };
    void run();
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  const colors = guideStep?.colorOf ?? {};
  const numb = useMemo(() => new Set(kit.numb), [kit]);
  return (
    <>
      {kit.solid.map((id) =>
        nodes[id] && byId[id] ? <SolidPart key={id} entry={byId[id]} geometry={nodes[id].geometry} loaded={loaded} cur={cur} highlight={colors[id]} numb={numb.has(id)} /> : null,
      )}
      <BonePatch loaded={loaded} cur={cur} />
      <TissueShell loaded={loaded} cur={cur} />
      {nodes[kit.tooth.id] && <ToothPieces kit={kit} geometry={nodes[kit.tooth.id].geometry} cur={cur} color={colors[kit.tooth.id] ?? colorOf(byId[kit.tooth.id])} />}
      <Incision kit={kit} cur={cur} />
      <Sutures kit={kit} cur={cur} />
      <Bur loaded={loaded} cur={cur} />
      {kit.needle && <Needle needle={kit.needle} cur={cur} />}
    </>
  );
}

type Cur = React.MutableRefObject<VisualState>;

/** Bone, gingiva and the lower teeth: see-through before the surgery starts, solid in the surgical view. The
 *  mandible leaves out the triangles the refined bone patch replaces; the gingiva leaves out the field. */
function SolidPart({ entry, geometry, loaded, cur, highlight, numb }: { entry: StructureEntry; geometry: THREE.BufferGeometry; loaded: LoadedKit; cur: Cur; highlight?: string; numb: boolean }) {
  const { kit, arr } = loaded;
  const drop = entry.id === kit.bone.source ? kit.bone : entry.id === kit.gingiva.source ? kit.gingiva : null;
  const base = entry.id === kit.gingiva.source ? SURGERY_COLORS.mucosa : colorOf(entry);
  const geo = useMemo(() => {
    const ix = geometry.getIndex();
    if (!drop || !ix || ix.count / 3 !== drop.sourceTris) return geometry;
    const gone = new Set(arr(drop.drop));
    const keep: number[] = [];
    for (let t = 0; t < ix.count / 3; t++) if (!gone.has(t)) keep.push(ix.getX(3 * t), ix.getX(3 * t + 1), ix.getX(3 * t + 2));
    const g = geometry.clone();
    g.setIndex(keep);
    return g;
  }, [geometry, drop, arr]);
  useEffect(() => () => void (geo !== geometry && geo.dispose()), [geo, geometry]);
  const mat = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ color: base, roughness: entry.system === 'teeth' ? 0.32 : 0.7, side: THREE.DoubleSide, forceSinglePass: true });
    // the gingiva's inside shows at the edge of the field: draw it in its own colour, not as a cut
    patch(m, { back: entry.id === kit.gingiva.source ? SURGERY_COLORS.mucosa : SURGERY_COLORS.boneCut, flip: insideOut(geometry) });
    return m;
  }, [entry, geometry, base, kit]);
  useEffect(() => () => mat.dispose(), [mat]);
  // highlighted teeth (e.g. 37 at risk) are tinted, not painted over; numb teeth turn faintly blue
  const target = useMemo(() => (highlight && entry.system === 'teeth' ? new THREE.Color(base).lerp(new THREE.Color(highlight), 0.45) : new THREE.Color(highlight ?? base)), [highlight, base, entry.system]);
  const numbC = useMemo(() => new THREE.Color(SURGERY_COLORS.numb), []);
  const mesh = useRef<THREE.Mesh>(null);
  useFrame(() => {
    const c = cur.current;
    mat.color.copy(target);
    if (numb) mat.color.lerp(numbC, 0.35 * c.numb);
    setOpacity(mat, highlight ? 1 : GHOST + (1 - GHOST) * c.solid);
    if (mesh.current) mesh.current.visible = mat.opacity > 0.01;
  });
  if (DEBUG && entry.id === kit.gingiva.source) return null; // ?kitdebug: only the field's own tissue
  return <mesh ref={mesh} geometry={geo} material={mat} raycast={() => null} userData={{ seen: entry.fdi ? `tooth:${entry.fdi}` : entry.id }} />;
}

/** The refined bone over the tooth: its triangles are drilled away in order as the bone effect runs. */
function BonePatch({ loaded, cur }: { loaded: LoadedKit; cur: Cur }) {
  const { kit, arr } = loaded;
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(arr(kit.bone.patchPos) as Float32Array, 3));
    g.setAttribute('aRemove', new THREE.BufferAttribute(arr(kit.bone.patchRemoveAt) as Float32Array, 1));
    g.computeVertexNormals();
    return g;
  }, [kit, arr]);
  const { mat, u } = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ color: SURGERY_COLORS.bone, roughness: 0.7, side: THREE.DoubleSide, forceSinglePass: true });
    return { mat: m, u: patch(m, { back: SURGERY_COLORS.boneCut, remove: true }) };
  }, []);
  useEffect(
    () => () => {
      geo.dispose();
      mat.dispose();
    },
    [geo, mat],
  );
  const mesh = useRef<THREE.Mesh>(null);
  useFrame(() => {
    const c = cur.current;
    setOpacity(mat, GHOST + (1 - GHOST) * c.solid);
    u.uBone.value = c.bone <= 0 ? -1 : c.bone * 1.0001;
    if (mesh.current) mesh.current.visible = mat.opacity > 0.01;
  });
  return <mesh ref={mesh} geometry={geo} material={mat} raycast={() => null} userData={{ seen: 'window' }} />;
}

/** The soft tissue of the field: outer surface (mucosa), inner surface and walls (raw); the flap part peels
 *  off the bone when raised. `?kitdebug` colours it by the tooth each part belongs to. */
function TissueShell({ loaded, cur }: { loaded: LoadedKit; cur: Cur }) {
  const { kit, arr } = loaded;
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(arr(kit.tissue.pos) as Float32Array, 3));
    g.setIndex(new THREE.BufferAttribute(arr(kit.tissue.tris) as Uint32Array, 1));
    g.setAttribute('aFlap', new THREE.BufferAttribute(arr(kit.tissue.flap) as Float32Array, 1));
    g.setAttribute('aBend', new THREE.BufferAttribute(arr(kit.tissue.bend) as Float32Array, 1));
    g.setAttribute('aRaw', new THREE.BufferAttribute(arr(kit.tissue.raw) as Float32Array, 1));
    g.setAttribute('aTurn', new THREE.BufferAttribute(arr(kit.tissue.turn) as Float32Array, 1));
    if (DEBUG) {
      const own = arr(kit.tissue.owner);
      const pal = [SURGERY_COLORS.debugOwn, SURGERY_COLORS.debugNb1, SURGERY_COLORS.debugNb2];
      const col = new Float32Array(own.length * 3);
      own.forEach((o, i) => new THREE.Color(o === 9 ? SURGERY_COLORS.debug : o >= 10 ? SURGERY_COLORS.debugPart2 : pal[o] ?? SURGERY_COLORS.debugNone).toArray(col, 3 * i));
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    }
    g.computeVertexNormals();
    return g;
  }, [kit, arr]);
  const { mat, u } = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ color: DEBUG ? 'white' : SURGERY_COLORS.mucosa, vertexColors: DEBUG, roughness: 0.55, side: THREE.DoubleSide, forceSinglePass: true });
    const u = patch(m, { back: SURGERY_COLORS.mucosaUnder, flap: true, raw: !DEBUG });
    // every flap vertex turns about the hinge (the flap's base) by its own angle (aTurn), as the kit planned it
    const h0 = V(kit.flap.hinge[0]);
    u.uHinge.value.copy(h0);
    u.uAxis.value.copy(V(kit.flap.hinge[1]).sub(h0).normalize());
    return { mat: m, u };
  }, [kit]);
  useEffect(
    () => () => {
      geo.dispose();
      mat.dispose();
    },
    [geo, mat],
  );
  const mesh = useRef<THREE.Mesh>(null);
  useFrame(() => {
    const c = cur.current;
    setOpacity(mat, GHOST + (1 - GHOST) * c.solid);
    u.uF.value = c.flap;
    if (mesh.current) mesh.current.visible = mat.opacity > 0.01;
  });
  const part = useMemo(() => ({ seen: 'tissue', part: (mode: 0 | 1 | 2) => void (u.uPart.value = mode) }), [u]);
  return <mesh ref={mesh} geometry={geo} material={mat} raycast={() => null} userData={part} />;
}

/** The tooth: whole until sectioned, then crown and roots as two clipped copies, each moving along the path
 *  the mechanics check proved collision-free. */
function ToothPieces({ kit, geometry, cur, color }: { kit: SurgeryKit; geometry: THREE.BufferGeometry; cur: Cur; color: string }) {
  const n = useMemo(() => V(kit.section.normal), [kit]);
  const p = useMemo(() => V(kit.section.point), [kit]);
  const make = () => {
    const m = new THREE.MeshStandardMaterial({ color, roughness: 0.32, side: THREE.DoubleSide, forceSinglePass: true });
    patch(m, { back: SURGERY_COLORS.toothCut, flip: insideOut(geometry) });
    return m;
  };
  const crownMat = useMemo(make, [color, geometry]);
  const rootsMat = useMemo(make, [color, geometry]);
  const crownPlane = useMemo(() => new THREE.Plane(), []);
  const rootsPlane = useMemo(() => new THREE.Plane(), []);
  const crown = useRef<THREE.Mesh>(null);
  const roots = useRef<THREE.Mesh>(null);
  useEffect(
    () => () => {
      crownMat.dispose();
      rootsMat.dispose();
    },
    [crownMat, rootsMat],
  );
  useFrame(() => {
    const c = cur.current;
    const cut = c.cut > 0.001;
    const whole = c.wholeOut ?? 0;
    const mC = whole > 0 && kit.whole ? poseAt(kit.whole, kit.whole.pivot, whole) : kit.crown ? poseAt(kit.crown, kit.crown.pivot, c.crownOut) : new THREE.Matrix4();
    const mR = whole > 0 && kit.whole ? poseAt(kit.whole, kit.whole.pivot, whole) : kit.roots ? poseAt(kit.roots, kit.roots.pivot, c.rootsOut) : new THREE.Matrix4();
    // a thin kerf opens while the bur cuts
    const kerf = new THREE.Matrix4().makeTranslation(n.x * 0.012 * c.cut, n.y * 0.012 * c.cut, n.z * 0.012 * c.cut);
    const mCk = kerf.clone().multiply(mC);
    if (crown.current) {
      crown.current.matrixAutoUpdate = false;
      crown.current.matrix.copy(mCk);
    }
    if (roots.current) {
      roots.current.matrixAutoUpdate = false;
      roots.current.matrix.copy(mR);
    }
    crownPlane.setFromNormalAndCoplanarPoint(n, p).applyMatrix4(mCk);
    rootsPlane.setFromNormalAndCoplanarPoint(n.clone().negate(), p).applyMatrix4(mR);
    crownMat.clippingPlanes = cut && whole <= 0 ? [crownPlane] : null;
    rootsMat.clippingPlanes = cut && whole <= 0 ? [rootsPlane] : [];
    if (roots.current) roots.current.visible = cut && whole <= 0 && c.rootsOut < 0.999;
    if (crown.current) crown.current.visible = c.crownOut < 0.999 && whole < 0.999;
    setOpacity(crownMat, c.crownOut > 0.85 ? (1 - c.crownOut) / 0.15 : whole > 0.85 ? (1 - whole) / 0.15 : 1);
    setOpacity(rootsMat, c.rootsOut > 0.85 ? (1 - c.rootsOut) / 0.15 : 1);
  });
  return (
    <>
      <mesh ref={crown} geometry={geometry} material={crownMat} raycast={() => null} userData={{ seen: 'crown' }} />
      <mesh ref={roots} geometry={geometry} material={rootsMat} raycast={() => null} visible={false} userData={{ seen: 'roots' }} />
    </>
  );
}

/** The incision: drawn as the blade moves along it; hidden while the flap is up (its edges are the cut). */
function Incision({ kit, cur }: { kit: SurgeryKit; cur: Cur }) {
  const TUB = 300, RAD = 6;
  const { geo, curve } = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3(kit.incision.map(V), false, 'centripetal');
    return { geo: new THREE.TubeGeometry(curve, TUB, 0.012, RAD, false), curve };
  }, [kit]);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: SURGERY_COLORS.incision, roughness: 0.6 }), []);
  const blade = useMemo(() => new THREE.ConeGeometry(0.05, 0.45, 4).translate(0, 0.225, 0), []);
  const handle = useMemo(() => new THREE.CylinderGeometry(0.07, 0.07, 1.6, 10).translate(0, 1.25, 0), []);
  const steel = useMemo(() => new THREE.MeshStandardMaterial({ color: SURGERY_COLORS.steel, metalness: 0.7, roughness: 0.25 }), []);
  const mesh = useRef<THREE.Mesh>(null);
  const tool = useRef<THREE.Group>(null);
  useEffect(
    () => () => {
      for (const x of [geo, mat, blade, handle, steel]) x.dispose();
    },
    [geo, mat, blade, handle, steel],
  );
  useFrame(() => {
    const c = cur.current;
    if (mesh.current) mesh.current.visible = c.incision > 0.001 && c.flap < 0.02;
    geo.setDrawRange(0, Math.floor(c.incision * TUB) * RAD * 6);
    const cutting = c.incision > 0.001 && c.incision < 0.999;
    if (tool.current) {
      tool.current.visible = cutting;
      if (cutting) {
        tool.current.position.copy(curve.getPointAt(c.incision));
        // blade tip on the line, handle up and towards the cheek
        tool.current.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0.35, 1, 0.25).normalize());
      }
    }
  });
  return (
    <group userData={{ seen: 'incision' }}>
      <mesh ref={mesh} geometry={geo} material={mat} raycast={() => null} renderOrder={3} />
      <group ref={tool} visible={false}>
        <mesh geometry={blade} material={steel} raycast={() => null} />
        <mesh geometry={handle} material={steel} raycast={() => null} />
      </group>
    </group>
  );
}

/** Interrupted sutures across the incision, placed one after another. */
function Sutures({ kit, cur }: { kit: SurgeryKit; cur: Cur }) {
  const geo = useMemo(() => new THREE.TorusGeometry(0.07, 0.009, 6, 16, Math.PI), []);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: SURGERY_COLORS.suture, roughness: 0.5 }), []);
  const refs = useRef<(THREE.Mesh | null)[]>([]);
  const poses = useMemo(
    () =>
      kit.sutures.map((s) => {
        const n = V(s.n).normalize();
        const t = V(s.t).normalize();
        const across = new THREE.Vector3().crossVectors(n, t).normalize();
        const m = new THREE.Matrix4().makeBasis(across, n, t);
        return { p: V(s.p), q: new THREE.Quaternion().setFromRotationMatrix(m) };
      }),
    [kit],
  );
  useEffect(
    () => () => {
      geo.dispose();
      mat.dispose();
    },
    [geo, mat],
  );
  useFrame(() => {
    const s = cur.current.sutures;
    refs.current.forEach((m, i) => {
      if (!m) return;
      const k = Math.min(1, Math.max(0, s * poses.length - i));
      m.visible = k > 0.01;
      m.scale.setScalar(ease(k));
    });
  });
  return (
    <group userData={{ seen: 'sutures' }}>
      {poses.map((x, i) => (
        <mesh key={i} ref={(el) => void (refs.current[i] = el)} geometry={geo} material={mat} position={x.p} quaternion={x.q} raycast={() => null} visible={false} />
      ))}
    </group>
  );
}

/** Surgical bur: follows the drilling front of the bone window, then crosses the tooth along the section. */
function Bur({ loaded, cur }: { loaded: LoadedKit; cur: Cur }) {
  const { kit, arr } = loaded;
  // the drilling front: removed patch triangles in removal order
  const front = useMemo(() => {
    const pos = arr(kit.bone.patchPos), at = arr(kit.bone.patchRemoveAt);
    const pts: { t: number; p: THREE.Vector3 }[] = [];
    for (let k = 0; k < at.length; k += 3) if (at[k] <= 1) pts.push({ t: at[k], p: new THREE.Vector3(pos[3 * k], pos[3 * k + 1], pos[3 * k + 2]) });
    pts.sort((a, b) => a.t - b.t);
    return pts;
  }, [kit, arr]);
  const group = useRef<THREE.Group>(null);
  const head = useMemo(() => new THREE.CylinderGeometry(0.05, 0.05, 0.3, 12).translate(0, 0.15, 0), []);
  const shank = useMemo(() => new THREE.CylinderGeometry(0.035, 0.035, 1.2, 10).translate(0, 0.9, 0), []);
  const hand = useMemo(() => new THREE.CylinderGeometry(0.14, 0.12, 1.6, 16).translate(0, 2.3, 0), []);
  const steel = useMemo(() => new THREE.MeshStandardMaterial({ color: SURGERY_COLORS.steel, metalness: 0.75, roughness: 0.25 }), []);
  const gold = useMemo(() => new THREE.MeshStandardMaterial({ color: SURGERY_COLORS.bur, metalness: 0.6, roughness: 0.35 }), []);
  useEffect(
    () => () => {
      for (const x of [head, shank, hand, steel, gold]) x.dispose();
    },
    [head, shank, hand, steel, gold],
  );
  const n = useMemo(() => V(kit.section.normal), [kit]);
  const sp = useMemo(() => V(kit.section.point), [kit]);
  useFrame(({ clock }) => {
    const c = cur.current;
    const g = group.current;
    if (!g) return;
    const drilling = c.bone > 0.001 && c.bone < 0.999 && front.length > 0;
    const sectioning = c.cut > 0.001 && c.cut < 0.999;
    g.visible = drilling || sectioning;
    if (!g.visible) return;
    let tip: THREE.Vector3;
    if (drilling) {
      const i = front.findIndex((x) => x.t >= c.bone);
      tip = front[i < 0 ? front.length - 1 : i].p.clone();
    } else {
      // across the tooth in the section plane, from the cheek side inwards
      const across = new THREE.Vector3(0.9, 0.1, 0.4).projectOnPlane(n).normalize();
      tip = sp.clone().addScaledVector(across, 0.35 - 0.6 * c.cut);
    }
    g.position.copy(tip);
    g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0.8, 0.6, 0.15).normalize());
    g.rotateY(clock.elapsedTime * 20);
  });
  return (
    <group ref={group} visible={false} userData={{ seen: 'bur' }}>
      <mesh geometry={head} material={gold} raycast={() => null} />
      <mesh geometry={shank} material={steel} raycast={() => null} />
      <mesh geometry={hand} material={steel} raycast={() => null} />
    </group>
  );
}

/** Nerve block: the needle advances from the insertion point to the target over the opposite premolars,
 *  stays while the anaesthetic is given, and is withdrawn as the area goes numb. */
function Needle({ needle, cur }: { needle: NonNullable<SurgeryKit['needle']>; cur: Cur }) {
  const entry = useMemo(() => V(needle.entry), [needle]);
  const tip = useMemo(() => V(needle.tip), [needle]);
  const dir = useMemo(() => tip.clone().sub(entry).normalize(), [entry, tip]);
  const len = useMemo(() => tip.distanceTo(entry), [entry, tip]);
  const group = useRef<THREE.Group>(null);
  // needle (shaft along -y from the tip), then the syringe barrel behind it
  const shaft = useMemo(() => new THREE.CylinderGeometry(0.012, 0.012, len + 0.8, 8).translate(0, -(len + 0.8) / 2, 0), [len]);
  const barrel = useMemo(() => new THREE.CylinderGeometry(0.22, 0.22, 3.2, 20).translate(0, -(len + 0.8) - 1.6, 0), [len]);
  const steel = useMemo(() => new THREE.MeshStandardMaterial({ color: SURGERY_COLORS.steel, metalness: 0.8, roughness: 0.2 }), []);
  const glass = useMemo(() => new THREE.MeshStandardMaterial({ color: SURGERY_COLORS.syringe, roughness: 0.2, transparent: true, opacity: 0.55 }), []);
  useEffect(
    () => () => {
      for (const x of [shaft, barrel, steel, glass]) x.dispose();
    },
    [shaft, barrel, steel, glass],
  );
  useFrame(() => {
    const c = cur.current;
    const g = group.current;
    if (!g) return;
    g.visible = c.needle > 0.001 && c.numb < 0.999;
    if (!g.visible) return;
    // the tip enters at the insertion point, advances to the target, and comes back out as the area goes numb
    const depth = c.needle * (1 - c.numb);
    g.position.copy(entry.clone().addScaledVector(dir, len * depth));
    g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  });
  return (
    <group ref={group} visible={false} userData={{ seen: 'needle' }}>
      <mesh geometry={shaft} material={steel} raycast={() => null} />
      <mesh geometry={barrel} material={glass} raycast={() => null} />
    </group>
  );
}

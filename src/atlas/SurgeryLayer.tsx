// Surgery walkthroughs in 3D, drawn from the surgery's kit (src/surgery/kit.ts, built and checked by
// `npm run surgery -- kit`): the bone with its refined window, the soft-tissue shell with its flap (split along
// the incision, so it lifts cleanly), the tooth in pieces moving along their collision-checked paths, the needle
// of the nerve block, the bur, the incision and the sutures. Each effect animates from the visual state of the
// previous step to the current one; every visual state comes from a checked surgery state.
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import type { Vec3 } from '../anatomy/frame';
import type { BinRef, SurgeryKit, VisualState } from '../surgery/kit';
import { VISUAL_ORDER, VISUAL_ZERO, seenScore } from '../surgery/kit';
import { AbscessParts } from './AbscessLayer';
import { ClosureParts } from './ClosureLayer';
import { bump, ease, inside as insideOf, player, usePlayer, inside, solidity, stateAt, timeline } from './player';
import { guideLayout, layoutClass } from '../anatomy/camera';
import { measureProbe, probeObject, uiRects, type SeenPart } from './seen';
import { LIFT_OFF, PEEL_BEND, SPLIT_AT, bedAt, bladeAt, extractionPose, fixtureAt, kerfPass, liftAt, poseAt, sectionedPose } from '../surgery/motion';
import { Part, Tool, preloadInstruments, toolQuat, useStudio } from './instruments';
import { socketShape, trimGum, type SocketShape } from './socket';
import { accessCavity, fillingCavity, glass } from './access';
import { SHOT_MODE, useAtlas } from './store';
import { GUIDE_COLORS } from './guides';
import { SURGERY_COLORS, colorOf } from './systems';
import type { StructureEntry } from './types';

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
  /** put the camera somewhere (debugging views): eye and the point it looks at */
  lookAt: (eye: number[], target: number[], near?: number) => void;
  /** what is drawn (visible, not see-through) along the ray from the camera to a point: for debugging views */
  along: (p: number[]) => { name: string; seen?: string; distance: number; opacity: number }[];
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
    preloadInstruments();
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

/** The model's meshes as this procedure draws them (kit.trim: one of them without some triangles). */
export function useTrimmed(nodes: Record<string, THREE.Mesh>, loaded: LoadedKit | null): Record<string, THREE.Mesh> {
  const out = useMemo(() => {
    if (!loaded) return nodes;
    const { trim: t, tooth } = loaded.kit, next: Record<string, THREE.Mesh> = {};
    const src = t && nodes[t.id]?.geometry, ix = src?.getIndex();
    if (t && src && ix && ix.count / 3 === t.sourceTris) {
      const drop = new Set(loaded.arr(t.drop));
      const keep = Array.from(ix.array).filter((_, i) => !drop.has(Math.floor(i / 3)));
      const g = src.clone();
      g.setIndex(keep);
      next[t.id] = new THREE.Mesh(g);
    }
    // the tooth in the position this surgery needs (its vertices, in their own order)
    const was = tooth.pos && nodes[tooth.id]?.geometry;
    if (was && was.getAttribute('position').count * 3 === tooth.pos!.length) {
      const g = was.clone();
      g.setAttribute('position', new THREE.BufferAttribute((loaded.arr(tooth.pos!) as Float32Array).slice(), 3));
      g.computeVertexNormals();
      g.computeBoundingBox();
      g.computeBoundingSphere();
      next[tooth.id] = new THREE.Mesh(g);
    }
    return Object.keys(next).length ? { ...nodes, ...next } : nodes;
  }, [nodes, loaded]);
  useEffect(
    () => () => {
      if (out !== nodes) for (const id of Object.keys(out)) if (out[id] !== nodes[id]) out[id].geometry.dispose();
    },
    [out, nodes],
  );
  return out;
}

/** Some source meshes (the left side: mirrored in the source data) wind their triangles inwards. */
const flipCache = new WeakMap<THREE.BufferGeometry, boolean>();
export function insideOut(g: THREE.BufferGeometry): boolean {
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
function patch(mat: THREE.MeshStandardMaterial, opts: { /** null: the same on both sides */ back: string | null; flip?: boolean; remove?: boolean; flap?: boolean; raw?: boolean; localHinge?: boolean; seeOuter?: boolean; hole?: boolean; kerf?: 'open' | 'face' | 'strokes' | 'strokesFace' }) {
  const u = {
    uBack: { value: new THREE.Color(opts.back ?? SURGERY_COLORS.dentin) },
    uBone: { value: 0 },
    uF: { value: 0 },
    uHinge: { value: new THREE.Vector3() },
    uAxis: { value: new THREE.Vector3(1, 0, 0) },
    uPart: { value: 0 },
    uGlow: { value: 0 },
    uGlowC: { value: new THREE.Color(SURGERY_COLORS.spot) },
    uLift: { value: new THREE.Vector3() },
    uRaw: { value: new THREE.Color(SURGERY_COLORS.mucosaUnder) },
    uSee: { value: 0 },
    uHoleP: { value: new THREE.Vector3() },
    uHoleD: { value: new THREE.Vector3(0, 1, 0) },
    uHoles: { value: new THREE.Vector4() },
    uKerfP: { value: new THREE.Vector3() },
    uKerfN: { value: new THREE.Vector3(0, 1, 0) },
    uKerfX: { value: new THREE.Vector3(1, 0, 0) },
    uKerfF: { value: new THREE.Vector3(0, 0, 1) },
    uKerf: { value: new THREE.Vector3(0, -9, 0) },
    uStroke: { value: [0, 1, 2].map(() => new THREE.Vector3(0, -9, 0)) },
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
    if (opts.hole) {
      // drilled holes on one axis: radius and depth of up to two (the finished one, and the wider one on its way down)
      vHead.push('varying vec3 vHoleQ;');
      fHead.push('uniform vec3 uHoleP;', 'uniform vec3 uHoleD;', 'uniform vec4 uHoles;', 'varying vec3 vHoleQ;');
      vs = vs.replace('#include <begin_vertex>', '#include <begin_vertex>\nvHoleQ = position;');
      fs = fs.replace(
        '#include <clipping_planes_fragment>',
        '#include <clipping_planes_fragment>\nvec3 hq = vHoleQ - uHoleP; float hy = dot(hq, uHoleD); float hr = length(hq - uHoleD * hy);\nif (hy < 0.5 && ((hr < uHoles.x && hy > -uHoles.y) || (hr < uHoles.z && hy > -uHoles.w))) discard;',
      );
    }
    if (opts.kerf) {
      // a saw cut across a tooth, open as far as the bur has come: half its width, how far across, how deep
      vHead.push('varying vec3 vKerfQ;');
      fHead.push('uniform vec3 uKerfP;', 'uniform vec3 uKerfN;', 'uniform vec3 uKerfX;', 'uniform vec3 uKerfF;', 'uniform vec3 uKerf;', 'varying vec3 vKerfQ;');
      vs = vs.replace('#include <begin_vertex>', '#include <begin_vertex>\nvKerfQ = position;');
      // (strokes: up to three, each from x to y across, down to z)
      const strokes = opts.kerf.startsWith('strokes');
      if (strokes) fHead.push('uniform vec3 uStroke[3];', 'bool inStroke(vec3 q, vec3 s) { float a = dot(q, uKerfX); return a > s.x && a < s.y && dot(q, uKerfF) > s.z; }');
      const inCut = strokes ? '(inStroke(kq, uStroke[0]) || inStroke(kq, uStroke[1]) || inStroke(kq, uStroke[2]))' : 'dot(kq, uKerfX) < uKerf.y && dot(kq, uKerfF) > uKerf.z';
      fs = fs.replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>\nvec3 kq = vKerfQ - uKerfP;\n${opts.kerf === 'open' || opts.kerf === 'strokes' ? `if (abs(dot(kq, uKerfN)) < uKerf.x && ${inCut}) discard;` : `if (!(${inCut})) discard;`}`,
      );
    }
    if (opts.flap) {
      vHead.push(
        'attribute float aFlap;',
        'attribute float aBend;',
        'attribute float aTurn;',
        'uniform vec3 uHinge;',
        'uniform vec3 uAxis;',
        'uniform float uF;',
        'uniform vec3 uLift;',
        ...(opts.localHinge ? ['attribute vec3 aHingeP;', 'attribute vec3 aHingeA;', 'attribute vec4 aHingeD;', 'attribute float aFade;', 'varying float vFade;'] : []),
        `vec3 surgRot(vec3 v, float a) { vec3 ax = ${opts.localHinge ? 'aHingeA' : 'uAxis'}; return v * cos(a) + cross(ax, v) * sin(a) + ax * dot(ax, v) * (1.0 - cos(a)); }`,
        'varying float vSurgFlap;',
      );
      // uPart (visibility measurement only): 1 = everything but the flap, 2 = only the flap
      fHead.push('uniform float uPart;', 'varying float vSurgFlap;', 'uniform float uF;', 'uniform float uGlow;', 'uniform vec3 uGlowC;');
      fs = fs.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif ((uPart > 0.5 && uPart < 1.5 && vSurgFlap > 0.5) || (uPart > 1.5 && vSurgFlap < 0.5)) discard;');
      if (opts.localHinge) {
        // the flap peels off the bone and rolls outwards: the same as peelPoint() in src/surgery/motion.ts
        fHead.push('varying float vFade;');
        fs = fs.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= vFade;\nif (diffuseColor.a < 0.012) discard;');
        // where it fades only its outer surface is drawn (the layer below would show through in stripes)
        fs = fs.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif ((vFade < 0.985 && (vRaw > 0.5 || !gl_FrontFacing)) || (vRaw > 0.999 && vSurgFlap < 0.5)) discard;\n// (closed: the walls of the cut lie face to face; edge-on they would show as a dotted line)\nif (uF < 0.01 && vRaw > 0.03 && vRaw < 0.97) discard;');
        vs = vs
          .replace(
            '#include <beginnormal_vertex>',
            `#include <beginnormal_vertex>
vec3 pv = position - aHingeP;
float ps = dot(pv, aHingeD.xyz);
float pf = aHingeD.w * (1.0 - smoothstep(0.0, 0.85, uF));
float pt = (ps - pf) * aFlap;
float pk = max(1e-4, aTurn * smoothstep(0.0, 0.75, uF)) / ${PEEL_BEND.toFixed(4)};
float surgA = pt > 0.0 && uF > 0.0 ? pk * min(pt, ${PEEL_BEND.toFixed(4)}) : 0.0;
objectNormal = surgRot(objectNormal, surgA);`,
          )
          .replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
vFade = aFade;
if (surgA > 0.0) {
  float pr = max(0.0, pt - ${PEEL_BEND.toFixed(4)});
  vec3 pe = cross(aHingeA, aHingeD.xyz);
  transformed = aHingeP + aHingeD.xyz * (pf + sin(surgA) / pk + pr * cos(surgA)) + pe * ((1.0 - cos(surgA)) / pk + pr * sin(surgA)) + surgRot(pv - aHingeD.xyz * ps, surgA) + uLift * (aBend * smoothstep(0.0, ${(0.5 * PEEL_BEND).toFixed(4)}, pt) * (1.0 - ${LIFT_OFF.toFixed(2)} * smoothstep(0.6, 1.0, uF)));
}
vSurgFlap = aFlap;`,
          );
      } else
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
      if (opts.seeOuter) {
        // see-through: only the outer surface (the two layers 1 mm apart would show as stripes)
        fHead.push('uniform float uSee;');
        fs = fs.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (uSee > 0.5 && (vRaw > 0.5 || !gl_FrontFacing)) discard;');
      }
    }
    // the word "flap" is open in the text (Spotlight.tsx)
    if (opts.flap) fs = fs.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, uGlowC, uGlow * step(0.5, vSurgFlap));');
    if (opts.back) fs = fs.replace('#include <color_fragment>', `#include <color_fragment>\nif (${opts.flip ? '' : '!'}gl_FrontFacing) diffuseColor.rgb = uBack;`);
    sh.vertexShader = vHead.join('\n') + '\n' + vs;
    sh.fragmentShader = fHead.join('\n') + '\n' + fs;
  };
  mat.customProgramCacheKey = () => `surg-${!!opts.flip}-${!!opts.remove}-${!!opts.flap}-${!!opts.raw}-${!!opts.localHinge}-${!!opts.seeOuter}-${!!opts.hole}-${opts.kerf ?? ''}-${opts.back === null}`;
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
  const prev = step > 0 ? visuals[step - 1] : VISUAL_ZERO;
  /** a quick cross-fade to a state (jumps, and back to a step's start before it plays) */
  const fade = useRef<{ from: VisualState; to: VisualState; t: number } | null>(null);
  const fadeTo = (to: VisualState) => {
    const full = { ...VISUAL_ZERO, ...to };
    const same = VISUAL_ORDER.every(([k]) => (cur.current[k] ?? 0) === (full[k] ?? 0));
    fade.current = same ? null : { from: { ...cur.current }, to: full, t: 0 };
  };
  const stop = () => {
    fade.current = null;
    player.playing = false;
    player.moved = false;
  };

  // a new step: forward by one → each changed effect in turn (the player's timeline); any other jump → quick
  // cross-fade to the step's end, ready to be played
  useEffect(() => {
    const forward = step === prevStep.current + 1;
    prevStep.current = step;
    Object.assign(player, timeline(prev, target), { moved: false, shot: null, canSee: target.solid > 0.5 || (!!kit.endo && (target.dam ?? 0) > 0.5 && Math.min(prev.xray ?? 0, target.xray ?? 0) < 0.5) });
    // steps that happen behind the bone open looking through it (not while the pictures are measured: ?seen)
    const ins = activeGuide?.surgery?.inside;
    if (ins && !new URLSearchParams(location.search).has('seen')) player.seeThrough = ins[step];
    const still = SHOT_MODE && !new URLSearchParams(location.search).has('anim');
    const play = forward && player.total > 0 && !still && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    player.playing = play;
    player.t = play ? 0 : player.total;
    if (still) {
      cur.current = { ...VISUAL_ZERO, ...target };
      fade.current = null;
    } else fadeTo(play ? prev : target);
    bump();
  }, [step, target, prev, kit]);
  // closed: nothing to play, nothing to look through
  useEffect(
    () => () => {
      Object.assign(player, { phases: [], total: 0, t: 0, playing: false, moved: false, canSee: false, seeThrough: false, see: 0, shot: null });
      bump();
    },
    [],
  );

  const shownAt = useRef(0);
  useFrame(({ clock }, dt) => {
    const want = player.seeThrough && player.canSee ? 1 : 0;
    if (player.see !== want) player.see = want ? Math.min(1, player.see + dt / 0.45) : Math.max(0, player.see - dt / 0.45);
    const f = fade.current;
    if (f && !player.moved) {
      f.t = Math.min(1, f.t + dt / 0.35);
      for (const [k] of VISUAL_ORDER) cur.current[k] = (f.from[k] ?? 0) + ((f.to[k] ?? 0) - (f.from[k] ?? 0)) * ease(f.t);
      if (f.t >= 1) fade.current = null;
      return;
    }
    if (!player.playing && !player.moved) return;
    fade.current = null;
    if (player.playing) {
      player.t = Math.min(player.total, player.t + dt);
      if (player.t >= player.total) player.playing = false;
      // the card follows about ten times a second
      if (!player.playing || clock.elapsedTime - shownAt.current > 0.1) {
        shownAt.current = clock.elapsedTime;
        bump();
      }
    }
    player.moved = false;
    Object.assign(cur.current, stateAt(player.phases, target, player.t));
  });

  // for recorders and agents: is an animation running, and where is it?
  useEffect(() => {
    // pose(): freeze any in-between state (e.g. the needle half in) to photograph or check it
    // seen(): the exact visibility score of what this step must show, measured in the live view (src/atlas/seen.ts)
    const w = window as unknown as { __odontSurgery?: SurgeryHooks };
    w.__odontSurgery = {
      busy: () => fade.current !== null || player.playing,
      state: () => ({ ...cur.current }),
      pose: (s) => {
        stop();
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
      lookAt: (eye, target, near) => {
        // recordings: `near` cuts away what stands between the camera and the subject (the other jaw)
        const pc = three.camera as THREE.PerspectiveCamera;
        baseNear.current ??= pc.near;
        if (pc.near !== (near ?? baseNear.current)) {
          pc.near = near ?? baseNear.current;
          pc.updateProjectionMatrix();
        }
        const c = three.controls as unknown as { target: THREE.Vector3; update: () => void } | null;
        three.camera.position.set(eye[0], eye[1], eye[2]);
        c?.target.set(target[0], target[1], target[2]);
        c?.update();
        invalidate();
      },
      along: (p) => {
        const eye = three.camera.position.clone();
        const dir = new THREE.Vector3(p[0], p[1], p[2]).sub(eye);
        const rc = new THREE.Raycaster(eye, dir.clone().normalize(), 0, dir.length());
        const out: { name: string; seen?: string; distance: number; opacity: number }[] = [];
        three.scene.traverseVisible((o) => {
          const mesh = o as THREE.Mesh;
          if (!mesh.isMesh || !mesh.geometry) return;
          const mat = mesh.material as THREE.Material;
          const hits: THREE.Intersection[] = [];
          THREE.Mesh.prototype.raycast.call(mesh, rc, hits);
          if (hits.length) out.push({ name: o.name || o.parent?.name || '?', seen: o.userData?.seen, distance: hits[0].distance, opacity: mat.opacity });
        });
        return out.sort((a, b) => a.distance - b.distance);
      },
      checks: kit.checks,
    };
    return () => void delete w.__odontSurgery;
  }, [kit, invalidate]);

  const three = useThree();
  const baseNear = useRef<number | null>(null);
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
    const screen = guideLayout({ width: W, height: H }, window.innerHeight, card?.width ? card.right - canvas.getBoundingClientRect().left : null), cov = screen.covered;
    const free = { x: cov.left, y: cov.top, w: W - cov.left - cov.right, h: Math.min(H, screen.height - cov.bottom) - cov.top };
    const out: SeenScore[] = [];
    for (const t of spec.targets) {
      stop();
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
      const probe = probeObject('pts' in pr ? { pts: pr.pts } : { geometry: geometry! }, t.oneSided);
      const r = measureProbe(three.gl, three.scene, three.camera, probe, ownParts(three.scene, t.hide), uiRects(canvas), free, t.shape);
      if ('pos' in pr) geometry?.dispose();
      out.push({ key: t.key, what: t.what, kind: t.kind, shape: t.shape, seen: r.seen, size: r.size, score: seenScore(t.kind, t.shape, r.seen, r.size, /^(needle|numb)/.test(t.key)) });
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
      while (live && (fade.current || player.playing)) await new Promise((r) => setTimeout(r, 200));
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
      {/* (the model's wisdom teeth reach a little through the side of the jaw: left out where they play no part) */}
      {kit.solid.map((id) =>
        nodes[id] && byId[id] && (![38, 48].includes(byId[id].fdi ?? 0) || byId[kit.tooth.id]?.fdi === 38) ? <SolidPart key={id} entry={byId[id]} geometry={nodes[id].geometry} loaded={loaded} cur={cur} highlight={colors[id]} numb={numb.has(id)} socket={(kit.extraction || kit.sectioned) && nodes[kit.tooth.id] ? socketOf(loaded, nodes) : undefined} /> : null,
      )}
      {kit.bone && <BonePatch loaded={loaded} cur={cur} />}
      {kit.tissue && kit.flap && <TissueShell loaded={loaded} cur={cur} />}
      {nodes[kit.tooth.id] && kit.section && <ToothPieces loaded={loaded} geometry={nodes[kit.tooth.id].geometry} cur={cur} color={colors[kit.tooth.id] ?? colorOf(byId[kit.tooth.id])} />}
      {nodes[kit.tooth.id] && kit.extraction && kit.whole && <ExtractedTooth kit={kit} geometry={nodes[kit.tooth.id].geometry} cur={cur} color={colors[kit.tooth.id] ?? colorOf(byId[kit.tooth.id])} />}
      {kit.incision.length >= 2 && <Incision kit={kit} cur={cur} rim={(kit.extraction || kit.sectioned) && nodes[kit.tooth.id] ? socketOf(loaded, nodes).rim : undefined} />}
      {kit.sutures.length > 0 && <Sutures kit={kit} cur={cur} />}
      {kit.bone && kit.section && !kit.wisdom && <Bur loaded={loaded} cur={cur} />}
      {kit.wisdom && <WisdomParts loaded={loaded} cur={cur} />}
      {(kit.gauze ?? kit.extraction?.gauze) && <Gauze gauze={(kit.gauze ?? kit.extraction?.gauze)!} cur={cur} />}
      {(kit.extraction || kit.sectioned) && nodes[kit.tooth.id] && <SocketLining loaded={loaded} nodes={nodes} cur={cur} />}
      {kit.sectioned && nodes[kit.tooth.id] && <HalvedTooth loaded={loaded} geometry={nodes[kit.tooth.id].geometry} cur={cur} color={colors[kit.tooth.id] ?? colorOf(byId[kit.tooth.id])} />}
      {kit.restoration && nodes[kit.tooth.id] && <RestoredTooth loaded={loaded} geometry={nodes[kit.tooth.id].geometry} cur={cur} color={colorOf(byId[kit.tooth.id])} />}
      {kit.endo && nodes[kit.tooth.id] && <EndoTooth loaded={loaded} geometry={nodes[kit.tooth.id].geometry} cur={cur} color={colorOf(byId[kit.tooth.id])} />}
      {kit.antrum && <Antrum loaded={loaded} cur={cur} />}
      {kit.lift && <LiftParts loaded={loaded} cur={cur} />}
      {kit.implant && <ImplantParts loaded={loaded} cur={cur} />}
      {kit.apical && nodes[kit.tooth.id] && <ApicalParts loaded={loaded} geometry={nodes[kit.tooth.id].geometry} cur={cur} color={colorOf(byId[kit.tooth.id])} />}
      {kit.measures && <Measures kit={kit} cur={cur} />}
      {kit.abscess && nodes[kit.tooth.id] && <AbscessParts loaded={loaded} tooth={nodes[kit.tooth.id].geometry} cur={cur} />}
      {kit.closure && <ClosureParts loaded={loaded} cur={cur} />}
      <SeeNerves nodes={nodes} fdi={byId[kit.tooth.id]?.fdi ?? 36} drawn={colors} />
      <InjectionPoints loaded={loaded} nodes={nodes} cur={cur} />
      {kit.needle && <Needle needle={kit.needle} cur={cur} />}
      {kit.needles?.map((n, k) => <Needle key={k} needle={n} cur={cur} slot={[k, kit.needles!.length]} />)}
    </>
  );
}

type Cur = React.MutableRefObject<VisualState>;

/** The nerves a look through the bone must show (left side: where the procedures are), by jaw. */
export const nervesOf = (fdi: number): string[] =>
  fdi >= 30
    ? ['inferior_alveolar_nerve_left', 'mental_nerve_left', 'lingual_nerve_left', 'incisive_nerve_left']
    : ['infra_orbital_nerve_left', 'anterior_superior_alveolar_nerve_left', 'middle_superior_alveolar_nerve_left', 'posterior_superior_alveolar_nerve_left'];
/** The two big nerves of the lower jaw keep the colour they have in the steps. */
export const nerveColor = (id: string) => (id.startsWith('lingual_nerve') ? GUIDE_COLORS.green : id.startsWith('inferior_alveolar') ? GUIDE_COLORS.red : SURGERY_COLORS.nerve);
function SeeNerves({ nodes, fdi, drawn }: { nodes: Record<string, THREE.Mesh>; fdi: number; drawn: Record<string, string> }) {
  const mats = useMemo(() => Object.fromEntries(nervesOf(fdi).map((id) => [id, new THREE.MeshStandardMaterial({ color: nerveColor(id), roughness: 0.5, transparent: true, opacity: 0, side: THREE.DoubleSide, forceSinglePass: true })])), [fdi]);
  useEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats]);
  const group = useRef<THREE.Group>(null);
  useFrame(() => {
    if (!group.current) return;
    group.current.visible = player.see > 0.01;
    for (const m of Object.values(mats)) setOpacity(m, player.see);
  });
  return (
    <group ref={group} visible={false}>
      {nervesOf(fdi).map((id) => nodes[id] && !drawn[id] && <mesh key={id} geometry={nodes[id].geometry} material={mats[id]} raycast={() => null} />)}
    </group>
  );
}

/** How blue numb teeth are drawn: only in the step that numbs them; later the colours belong to the work. */
const numbTint = (c: VisualState) => c.numb * (1 - Math.min(1, Math.max(c.incision, c.isolate ?? 0, c.dam ?? 0, c.luxate ?? 0)));
const NUMB = new THREE.Color(SURGERY_COLORS.numb);
/** A numb tooth turns faintly blue, the treated one like its neighbours (`k`: stronger where those carry a guide colour too). */
const numbed = (out: THREE.Color, base: THREE.Color, c: VisualState, k = 0.35) => out.copy(base).lerp(NUMB, k * numbTint(c));

/** The bone window of root-end surgery while it is drilled (0 → 1). */
const windowAt = (t: number, w: { radius: number; depth: number }) => ({ r: t <= 0 ? 0 : w.radius * (0.25 + 0.75 * Math.min(1, t * 1.05)), depth: w.depth * Math.min(1, t * 1.15) });

/** The implant's drilled bed (or the round bone window), as the bone's shader needs it. */
function setHoles(u: ReturnType<typeof patch>, kit: SurgeryKit, c: VisualState) {
  const im = kit.implant, ap = kit.apical;
  if (ap) {
    // the round window: it grows from its middle, wide and deep at once
    const w = windowAt(c.bone, ap.window);
    u.uHoleP.value.set(...ap.window.centre);
    u.uHoleD.value.set(...ap.window.dir);
    u.uHoles.value.set(w.r, Math.max(0.001, w.depth), 0, 0);
  }
  if (!im) return;
  u.uHoleP.value.set(...im.top);
  u.uHoleD.value.set(...im.dir);
  const [a, b] = bedAt(im.drills, c).holes;
  const d = (h?: { k: number; depth: number }) => (h ? [im.drills[h.k], Math.max(0.001, h.depth * im.length)] : [0, 0]);
  u.uHoles.value.set(d(a)[0], d(a)[1], d(b)[0], d(b)[1]);
  // the implant's shoulder is a little wider than the last drill and level with the ridge: it cuts its own rim
  if (im.wall && (c.fixture ?? 0) > 0.9) u.uHoles.value.set(im.radius - 0.002, 0.06, d(a)[0], d(a)[1]);
}

/** Bone, gingiva and the lower teeth: see-through before the surgery starts, solid in the surgical view. The
 *  mandible leaves out the triangles the refined bone patch replaces; the gingiva leaves out the field. */
function SolidPart({ entry, geometry, loaded, cur, highlight, numb, socket }: { entry: StructureEntry; geometry: THREE.BufferGeometry; loaded: LoadedKit; cur: Cur; highlight?: string; numb: boolean; socket?: SocketShape }) {
  const { kit, arr } = loaded;
  const drop = entry.id === kit.bone?.source ? kit.bone : entry.id === kit.closure?.bone.source ? kit.closure.bone : entry.id === kit.gingiva?.source ? kit.gingiva : null;
  const isGum = entry.id === (kit.gingiva?.source ?? 'gingiva');
  const base = isGum ? SURGERY_COLORS.mucosa : colorOf(entry);
  const geo = useMemo(() => {
    const ix = geometry.getIndex();
    if (!drop || !ix || ix.count / 3 !== drop.sourceTris) return geometry;
    const gone = new Set(arr(drop.drop));
    const keep: number[] = [];
    for (let t = 0; t < ix.count / 3; t++) if (!gone.has(t)) keep.push(ix.getX(3 * t), ix.getX(3 * t + 1), ix.getX(3 * t + 2));
    if (isGum && socket) return trimGum(geometry, socket.tooth, (t) => !gone.has(t), socket);
    const g = geometry.clone();
    g.setIndex(keep);
    return g;
  }, [geometry, drop, arr, isGum, socket]);
  useEffect(() => () => void (geo !== geometry && geo.dispose()), [geo, geometry]);
  const drilled = (!!kit.implant && entry.id === kit.bone?.source) || entry.id === kit.apical?.bone;
  const { mat, u } = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ color: base, roughness: entry.system === 'teeth' ? 0.32 : 0.7, side: THREE.DoubleSide, forceSinglePass: true });
    // the gingiva's inside shows at the edge of the field: draw it in its own colour, not as a cut
    const u = patch(m, { back: isGum ? SURGERY_COLORS.mucosa : SURGERY_COLORS.boneCut, flip: insideOut(geometry), hole: drilled });
    return { mat: m, u };
  }, [entry, geometry, base, isGum, drilled]);
  useEffect(() => () => mat.dispose(), [mat]);
  // highlighted teeth (e.g. 37 at risk) are tinted, not painted over; numb teeth turn faintly blue
  const target = useMemo(() => (highlight && entry.system === 'teeth' ? new THREE.Color(base).lerp(new THREE.Color(highlight), 0.45) : new THREE.Color(highlight ?? base)), [highlight, base, entry.system]);
  const numbC = useMemo(() => new THREE.Color(SURGERY_COLORS.numb), []);
  const mesh = useRef<THREE.Mesh>(null);
  useFrame(() => {
    const c = cur.current;
    mat.color.copy(target);
    if (drilled) setHoles(u, kit, c);
    if (numb) mat.color.lerp(numbC, 0.35 * numbTint(c));
    // (the teeth stay solid while the user looks through bone and gum: their roots are what there is to see)
    setOpacity(mat, highlight && entry.system === 'teeth' ? (kit.sectioned ? 1 - 0.8 * player.see * c.solid : kit.abscess && entry.id === kit.tooth.id ? 1 - 0.72 * insideOf(c) : 1) : highlight ? 1 - 0.8 * player.see : GHOST + (1 - GHOST) * (entry.system === 'teeth' ? c.solid : solidity(c)));
    if (mesh.current) mesh.current.visible = mat.opacity > 0.01;
  });
  if (DEBUG && isGum) return null; // ?kitdebug: only the field's own tissue
  return <mesh ref={mesh} geometry={geo} material={mat} raycast={() => null} userData={{ seen: entry.fdi ? `tooth:${entry.fdi}` : entry.id }} />;
}

/** The refined bone over the tooth: its triangles are drilled away in order as the bone effect runs. */
function BonePatch({ loaded, cur }: { loaded: LoadedKit; cur: Cur }) {
  const { kit, arr } = loaded;
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(arr(kit.bone!.patchPos) as Float32Array, 3));
    g.setAttribute('aRemove', new THREE.BufferAttribute(arr(kit.bone!.patchRemoveAt) as Float32Array, 1));
    if (kit.bone!.patchIdx) g.setIndex(new THREE.BufferAttribute(arr(kit.bone!.patchIdx) as Uint32Array, 1));
    if (kit.bone!.patchNrm) g.setAttribute('normal', new THREE.BufferAttribute(arr(kit.bone!.patchNrm) as Float32Array, 3));
    else g.computeVertexNormals();
    return g;
  }, [kit, arr]);
  const { mat, u } = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ color: SURGERY_COLORS.bone, roughness: 0.7, side: THREE.DoubleSide, forceSinglePass: true });
    return { mat: m, u: patch(m, { back: SURGERY_COLORS.boneCut, remove: true, hole: !!kit.implant }) };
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
    setOpacity(mat, GHOST + (1 - GHOST) * solidity(c));
    setHoles(u, kit, c);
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
    g.setAttribute('position', new THREE.BufferAttribute(arr(kit.tissue!.pos) as Float32Array, 3));
    g.setIndex(new THREE.BufferAttribute(arr(kit.tissue!.tris) as Uint32Array, 1));
    g.setAttribute('aFlap', new THREE.BufferAttribute(arr(kit.tissue!.flap) as Float32Array, 1));
    g.setAttribute('aBend', new THREE.BufferAttribute(arr(kit.tissue!.bend) as Float32Array, 1));
    g.setAttribute('aRaw', new THREE.BufferAttribute(arr(kit.tissue!.raw) as Float32Array, 1));
    g.setAttribute('aTurn', new THREE.BufferAttribute(arr(kit.tissue!.turn) as Float32Array, 1));
    if (kit.tissue!.hingeP && kit.tissue!.hingeA) {
      g.setAttribute('aHingeP', new THREE.BufferAttribute(arr(kit.tissue!.hingeP) as Float32Array, 3));
      g.setAttribute('aHingeA', new THREE.BufferAttribute(arr(kit.tissue!.hingeA) as Float32Array, 3));
      g.setAttribute('aHingeD', new THREE.BufferAttribute(arr(kit.tissue!.hingeD!) as Float32Array, 4));
      g.setAttribute('aFade', new THREE.BufferAttribute(arr(kit.tissue!.fade!) as Float32Array, 1));
    }
    if (DEBUG) {
      const own = arr(kit.tissue!.owner);
      const pal = [SURGERY_COLORS.debugOwn, SURGERY_COLORS.debugNb1, SURGERY_COLORS.debugNb2];
      const col = new Float32Array(own.length * 3);
      own.forEach((o, i) => new THREE.Color(o === 9 ? SURGERY_COLORS.debug : o >= 10 ? SURGERY_COLORS.debugPart2 : pal[o] ?? SURGERY_COLORS.debugNone).toArray(col, 3 * i));
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    }
    if (kit.tissue!.nrm) g.setAttribute('normal', new THREE.BufferAttribute(arr(kit.tissue!.nrm) as Float32Array, 3));
    else g.computeVertexNormals();
    return g;
  }, [kit, arr]);
  const { mat, u } = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ color: DEBUG ? 'white' : SURGERY_COLORS.mucosa, vertexColors: DEBUG, roughness: 0.55, side: THREE.DoubleSide, forceSinglePass: true });
    const u = patch(m, { back: SURGERY_COLORS.mucosaUnder, flap: true, raw: !DEBUG, localHinge: !!kit.tissue!.hingeP, seeOuter: !!kit.antrum || !!kit.implant || !!kit.apical || !!kit.wisdom, hole: !!kit.implant });
    // every flap vertex turns about the hinge (the flap's base) by its own angle (aTurn), as the kit planned it
    const h0 = V(kit.flap!.hinge[0]);
    u.uHinge.value.copy(h0);
    u.uAxis.value.copy(V(kit.flap!.hinge[1]).sub(h0).normalize());
    if (kit.wisdom) u.uLift.value.set(...kit.wisdom.out);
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
    const o = GHOST + (1 - GHOST) * solidity(c);
    if (kit.tissue!.fade) {
      // its border fades out into the face: always blended, but solid (depth and all) in the surgical view
      mat.opacity = o;
      const solid = o >= 0.995;
      if (!mat.transparent || mat.depthWrite !== solid) {
        mat.transparent = true;
        mat.depthWrite = solid;
        mat.needsUpdate = true;
      }
      u.uSee.value = solid ? 0 : 1;
    } else {
      setOpacity(mat, o);
      u.uSee.value = mat.transparent ? 1 : 0;
    }
    u.uF.value = c.flap;
    if (kit.implant) {
      // the gum heals round the healing cap: a round opening is left where it stood
      u.uHoleP.value.set(...kit.implant.top);
      u.uHoleD.value.set(...kit.implant.dir);
      u.uHoles.value.set((c.cap ?? 0) > 0.5 && !kit.implant.wall && c.flap < 0.02 ? GUM_RING : 0, 1, 0, 0);
    }
    if (mesh.current) mesh.current.visible = mat.opacity > 0.01;
  });
  const part = useMemo(() => ({ seen: 'tissue', part: (mode: 0 | 1 | 2) => void (u.uPart.value = mode), glow: (x: number) => void (u.uGlow.value = x) }), [u]);
  return <mesh ref={mesh} geometry={geo} material={mat} raycast={() => null} userData={part} />;
}

/** How a cut across a tooth goes on: the bur comes from the cheek and stops short of the tongue side, about three quarters
 *  through; the rest breaks when the elevator twists. */
const kerfAt = (t: number, r: number) => ({ x: t <= 0 ? -9 : t >= 0.86 ? 9 : -1.05 * r + 1.55 * r * smooth01(0.1, 0.68, t), z: t >= 0.86 ? -9 : -0.5 * r });
const KERF = 0.03;

/** Coronectomy: how far the stump has been ground down (0 → 1) while `trim` runs 0 → 1 (the bur comes, grinds, leaves). */
const ground = (trim: number) => Math.min(1, Math.max(0, (trim - 0.1) / 0.78));
/** The stump's upper face at that moment: its middle and its radii. */
function stumpFace(st: NonNullable<NonNullable<SurgeryKit['wisdom']>['stump']>, g: number) {
  const x = g * (st.slices.length - 1), i = Math.min(st.slices.length - 2, Math.floor(x)), f = x - i, a = st.slices[i], b = st.slices[i + 1];
  return { c: V(a.c).lerp(V(b.c), f), r: a.r.map((v, k) => v + (b.r[k] - v) * f) };
}

/** The tooth: whole until sectioned, then crown and roots as two clipped copies, each moving along the path
 *  the mechanics check proved collision-free. */
function ToothPieces({ loaded, geometry, cur, color }: { loaded: LoadedKit; geometry: THREE.BufferGeometry; cur: Cur; color: string }) {
  const { kit, arr } = loaded;
  const ws = kit.wisdom;
  const n = useMemo(() => V(kit.section!.normal), [kit]);
  const p = useMemo(() => V(kit.section!.point), [kit]);
  const faces = useMemo(() => {
    if (!ws) return null;
    // the cut faces (towards the cut on both pieces), with the pulp in the middle
    const make = (up: number, k: number) => {
      const a = (arr(ws.cap.pos) as Float32Array).slice(), v = new THREE.Vector3();
      for (let i = 0; i < a.length; i += 3) v.set(a[i], a[i + 1], a[i + 2]).sub(p).multiplyScalar(k).add(p).addScaledVector(n, up).toArray(a, i);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(a, 3));
      g.setIndex(new THREE.BufferAttribute((arr(ws.cap.tris) as Uint32Array).slice(), 1));
      g.computeVertexNormals();
      return g;
    };
    return { crown: make(KERF, 1), roots: make(-KERF, 1), crownPulp: make(KERF - 0.003, 0.3), rootsPulp: make(-KERF + 0.003, 0.3) };
  }, [ws, arr, n, p]);
  const st = ws?.stump;
  const { crownMat, rootsMat, faceMat, pulpMat, rootFaceMat, rootPulpMat, stumpMat, us } = useMemo(() => {
    const us: ReturnType<typeof patch>[] = [];
    const make = () => {
      const m = new THREE.MeshStandardMaterial({ color, roughness: 0.32, side: THREE.DoubleSide, forceSinglePass: true });
      us.push(patch(m, { back: SURGERY_COLORS.toothCut, flip: insideOut(geometry), kerf: ws ? 'open' : undefined }));
      return m;
    };
    const face = (c: string) => {
      const m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, side: THREE.DoubleSide, forceSinglePass: true });
      us.push(patch(m, { back: c, kerf: 'face' }));
      return m;
    };
    return { crownMat: make(), rootsMat: make(), faceMat: face(SURGERY_COLORS.dentin), pulpMat: face(SURGERY_COLORS.pulp), rootFaceMat: face(SURGERY_COLORS.dentin), rootPulpMat: face(SURGERY_COLORS.pulp), stumpMat: [SURGERY_COLORS.dentin, SURGERY_COLORS.pulp].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, side: THREE.DoubleSide, forceSinglePass: true })), us };
  }, [color, geometry, ws]);
  const stump = useMemo(() => {
    if (!st) return null;
    const N = st.slices[0].r.length, ix: number[] = [];
    for (let k = 0; k < N; k++) ix.push(0, 1 + k, 1 + ((k + 1) % N));
    return [1, 0.26].map((k) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * (N + 1)), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(3 * (N + 1)).map((_, i) => st.dir[i % 3]), 3));
      g.setIndex(ix);
      return { g, k };
    });
  }, [st]);
  const trimPlane = useMemo(() => new THREE.Plane(), []);
  const stumpMesh = useRef<THREE.Group>(null);
  const crownPlane = useMemo(() => new THREE.Plane(), []);
  const rootsPlane = useMemo(() => new THREE.Plane(), []);
  const crown = useRef<THREE.Group>(null);
  const roots = useRef<THREE.Group>(null);
  useEffect(
    () => () => {
      for (const x of [crownMat, rootsMat, faceMat, pulpMat, rootFaceMat, rootPulpMat, ...stumpMat]) x.dispose();
      stump?.forEach((x) => x.g.dispose());
      if (faces) for (const g of Object.values(faces)) g.dispose();
    },
    [crownMat, rootsMat, faceMat, pulpMat, rootFaceMat, rootPulpMat, stumpMat, stump, faces],
  );
  const own = useMemo(() => new THREE.Color(color), [color]);
  useFrame(() => {
    const c = cur.current;
    numbed(crownMat.color, own, c);
    numbed(rootsMat.color, own, c);
    const cut = c.cut > 0.001;
    const whole = c.wholeOut ?? 0;
    const mC = whole > 0 && kit.whole ? poseAt(kit.whole, kit.whole.pivot, whole) : kit.crown ? poseAt(kit.crown, kit.crown.pivot, c.crownOut) : new THREE.Matrix4();
    const mR = whole > 0 && kit.whole ? poseAt(kit.whole, kit.whole.pivot, whole) : kit.roots ? poseAt(kit.roots, kit.roots.pivot, c.rootsOut) : new THREE.Matrix4();
    // a thin kerf opens while the bur cuts
    const k = ws ? 0 : 0.012 * c.cut;
    const mCk = new THREE.Matrix4().makeTranslation(n.x * k, n.y * k, n.z * k).multiply(mC);
    if (ws) {
      const kf = kerfAt(c.cut, ws.kerf.radius);
      for (const u of us) {
        u.uKerfP.value.copy(p);
        u.uKerfN.value.copy(n);
        u.uKerfX.value.set(...ws.kerf.across);
        u.uKerfF.value.set(...ws.kerf.from);
        u.uKerf.value.set(KERF, kf.x, kf.z);
      }
    }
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
    if (st && stump && stumpMesh.current) {
      const gr = ground(c.trim ?? 0), on = gr > 0.001;
      stumpMesh.current.visible = on;
      rootFaceMat.clippingPlanes = rootPulpMat.clippingPlanes = on ? [trimPlane] : null;
      if (on) {
        const { c: mid, r } = stumpFace(st, gr), up = V(st.dir), u = V(st.u), w = new THREE.Vector3().crossVectors(up, u), v = new THREE.Vector3();
        trimPlane.setFromNormalAndCoplanarPoint(up.clone().negate(), mid);
        rootsMat.clippingPlanes = [rootsPlane, trimPlane];
        for (const { g, k } of stump) {
          const p = g.getAttribute('position') as THREE.BufferAttribute, lift = k < 1 ? 0.004 : 0.001;
          v.copy(mid).addScaledVector(up, lift).toArray(p.array, 0);
          r.forEach((x, i) => v.copy(mid).addScaledVector(up, lift).addScaledVector(u, k * x * Math.cos((i / r.length) * 2 * Math.PI)).addScaledVector(w, k * x * Math.sin((i / r.length) * 2 * Math.PI)).toArray(p.array, 3 * i + 3));
          p.needsUpdate = true;
        }
      }
    }
    if (roots.current) roots.current.visible = cut && whole <= 0 && c.rootsOut < 0.999;
    if (crown.current) crown.current.visible = c.crownOut < 0.999 && whole < 0.999;
    setOpacity(crownMat, c.crownOut > 0.85 ? (1 - c.crownOut) / 0.15 : whole > 0.85 ? (1 - whole) / 0.15 : 1);
    setOpacity(rootsMat, c.rootsOut > 0.85 ? (1 - c.rootsOut) / 0.15 : 1);
  });
  return (
    <>
      <group ref={crown}>
        <mesh geometry={geometry} material={crownMat} raycast={() => null} userData={{ seen: 'crown' }} />
        {faces && <mesh geometry={faces.crown} material={faceMat} raycast={() => null} userData={{ seen: 'crown' }} />}
        {faces && <mesh geometry={faces.crownPulp} material={pulpMat} raycast={() => null} userData={{ seen: 'crown' }} />}
      </group>
      <group ref={roots} visible={false}>
        <mesh geometry={geometry} material={rootsMat} raycast={() => null} userData={{ seen: 'roots' }} />
        {faces && <mesh geometry={faces.roots} material={rootFaceMat} raycast={() => null} userData={{ seen: 'roots' }} />}
        {faces && <mesh geometry={faces.rootsPulp} material={rootPulpMat} raycast={() => null} userData={{ seen: 'roots' }} />}
        {stump && (
          <group ref={stumpMesh} visible={false}>
            {stump.map((x, i) => (
              <mesh key={i} geometry={x.g} material={stumpMat[i]} frustumCulled={false} raycast={() => null} userData={{ seen: 'roots' }} />
            ))}
          </group>
        )}
      </group>
    </>
  );
}

/** The incision: drawn as the blade moves along it; hidden while the flap is up (its edges are the cut). */
function Incision({ kit, cur, rim }: { kit: SurgeryKit; cur: Cur; rim?: THREE.Vector3[] }) {
  const TUB = 300, RAD = 6;
  const { geo, curve } = useMemo(() => {
    // round a tooth: the gum margin itself (smooth), from the same place on and the same way round as the kit's
    let pts = kit.incision.map(V);
    if (rim) {
      const near = (p: THREE.Vector3) => rim.reduce((b, q, i) => (q.distanceTo(p) < rim[b].distanceTo(p) ? i : b), 0);
      const a = near(pts[0]), quarter = near(pts[pts.length >> 2]), n = rim.length;
      const step = (quarter - a + n) % n < n / 2 ? 1 : -1;
      pts = Array.from({ length: n + 1 }, (_, i) => rim[(a + step * i + n * 2) % n]);
    }
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    return { geo: new THREE.TubeGeometry(curve, TUB, rim ? 0.014 : kit.wisdom ? 0.017 : 0.012, RAD, false), curve };
  }, [kit, rim]);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: SURGERY_COLORS.incision, roughness: 0.6 }), []);
  const mesh = useRef<THREE.Mesh>(null);
  const tool = useRef<THREE.Group>(null);
  // the handle points up and towards the cheek (lower jaw) — for an upper vestibule, down and out of the mouth
  const handleDir = useMemo(() => (kit.antrum || kit.apical || kit.closure ? V(kit.antrum?.window.normal ?? kit.apical?.window.dir ?? kit.closure!.out).add(new THREE.Vector3(0, -1.2, 0)).normalize() : kit.abscess ? V(kit.abscess.out).multiplyScalar(0.7).add(new THREE.Vector3(0, 0.25, 1.3)).normalize() : kit.wisdom ? new THREE.Vector3(-0.1, 0.75, 0.9).normalize() : new THREE.Vector3(0.35, 1, 0.25).normalize()), [kit]);
  useEffect(
    () => () => {
      for (const x of [geo, mat]) x.dispose();
    },
    [geo, mat],
  );
  useFrame(() => {
    const c = cur.current;
    if (mesh.current) mesh.current.visible = c.incision > 0.001 && c.flap < 0.02 && (c.wholeOut ?? 0) < 0.3 && (c.healed ?? 0) < 0.3 && !(kit.abscess && c.incision > 0.985);
    geo.setDrawRange(0, Math.floor(c.incision * TUB) * RAD * 6);
    const cutting = c.incision > 0.001 && c.incision < 0.999;
    if (tool.current) {
      const appears = cutting && !tool.current.visible;
      tool.current.visible = cutting;
      if (cutting) {
        tool.current.position.copy(curve.getPointAt(c.incision));
        // blade tip on the line, the handle leaning the way the cut runs (the knife is drawn), its edge into the tissue
        const t = curve.getTangentAt(Math.min(0.99, Math.max(0.01, c.incision)));
        const b = kit.blade ? bladeAt(kit.blade, c.incision) : null;
        if (b) tool.current.position.addScaledVector(b.dir, b.back);
        const y = b ? b.dir : handleDir.clone().addScaledVector(t, 0.45).normalize();
        // it starts in its place (swinging in from anywhere else, it would pass through the bone)
        tool.current.quaternion.slerp(toolQuat(y, t.addScaledVector(b ? y : handleDir, -0.4)), appears || b ? 1 : 0.25);
      }
    }
  });
  return (
    <group userData={{ seen: 'incision' }}>
      <mesh ref={mesh} geometry={geo} material={mat} raycast={() => null} renderOrder={3} />
      <Tool ref={tool} seen="incision">
        <Part name="scalpel.blade" />
        <Part name="scalpel.handle" />
      </Tool>
    </group>
  );
}

/** Distance of the forceps' joint from its beaks (pipeline/build_instruments.py). */
const FORCEPS_JOINT = 1.28;

/** Where instruments leave the mouth: forwards; angled ones over a back tooth come across from the other side, over
 *  the front teeth (so they do not stand between the viewer and the tooth). */
const OUT_OF_MOUTH = new THREE.Vector3(0.25, 0, 1);
const across = (at: THREE.Vector3) => new THREE.Vector3(at.x > 0 ? -1 : 1, 0, 0.5);

/** A tooth's long axis (first principal axis of its surface), towards the crown of a lower tooth (up). */
function longAxis(g: THREE.BufferGeometry): THREE.Vector3 {
  const p = g.getAttribute('position'), c = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) c.add(v.fromBufferAttribute(p, i));
  c.divideScalar(p.count);
  const a = new THREE.Vector3(0.1, 1, 0.1), n = new THREE.Vector3();
  for (let it = 0; it < 30; it++) {
    n.set(0, 0, 0);
    for (let i = 0; i < p.count; i++) n.addScaledVector(v.fromBufferAttribute(p, i).sub(c), v.dot(a));
    a.copy(n).normalize();
  }
  return a.y < 0 ? a.negate() : a;
}

/** High-speed handpiece over a (spinning) round bur, drawn a little smaller than life so the tooth stays in view. */
function Highspeed({ spin }: { spin: React.RefObject<THREE.Group> }) {
  return (
    <group scale={0.8}>
      <group ref={spin} scale={[0.75, 1, 0.75]}>
        <Part name="bur.round" />
      </group>
      <Part name="highspeed.body" ghost />
    </group>
  );
}

/** Simple extraction: the whole tooth — rocked loose (with the elevator between it and the bone), lifted out along
 *  its checked way in the forceps, turned to show its root, then put away. Pose: extractionPose (src/surgery/motion). */
function ExtractedTooth({ kit, geometry, cur, color }: { kit: SurgeryKit; geometry: THREE.BufferGeometry; cur: Cur; color: string }) {
  const ex = kit.extraction!;
  const whole = kit.whole! as SurgeryKit['whole'] & { pivot: [number, number, number] };
  const mat = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ color, roughness: 0.32, side: THREE.DoubleSide, forceSinglePass: true });
    patch(m, { back: SURGERY_COLORS.toothCut, flip: insideOut(geometry) });
    return m;
  }, [color, geometry]);
  // elevator: its hollow blade side against the tooth
  const ePts = useMemo(() => {
    const tip = V(ex.elevator.tip);
    return { tip, q: toolQuat(V(ex.elevator.dir), V(whole.pivot).sub(tip)) };
  }, [ex, whole]);
  // forceps: beaks on the cheek and tongue side of the root, handles out of the mouth; the halves turn about their
  // joint until the beaks touch
  const f = useMemo(() => {
    const b = V(ex.forceps.buccal), l = V(ex.forceps.lingual);
    // along the tooth's own long axis (forceps go on in line with the root), at the height the kit planned
    const up = longAxis(geometry);
    const pos = geometry.getAttribute('position');
    const mid = b.clone().add(l).multiplyScalar(0.5);
    const ring: THREE.Vector3[] = [];
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) if (Math.abs(v.fromBufferAttribute(pos, i).sub(mid).dot(up)) < 0.06) ring.push(v.clone());
    const acrossT = b.clone().sub(l);
    acrossT.addScaledVector(up, -acrossT.dot(up)).normalize();
    const out = new THREE.Vector3().crossVectors(acrossT, up);
    if (out.z < 0) out.negate();
    // the beaks touch the tooth on both sides: its width there, and its middle
    const span = (d: THREE.Vector3) => ring.reduce((r, x) => [Math.min(r[0], x.dot(d)), Math.max(r[1], x.dot(d))], [Infinity, -Infinity]);
    const [a0, a1] = span(acrossT), [o0, o1] = span(out);
    if (ring.length > 6) mid.addScaledVector(acrossT, (a0 + a1) / 2).addScaledVector(out, (o0 + o1) / 2);
    const gap = ring.length > 6 ? (a1 - a0) / 2 : 0.35;
    return { p: mid, q: toolQuat(up, out), grip: Math.atan2(gap + 0.025 - 0.3, FORCEPS_JOINT) };
  }, [ex, geometry]);
  const halfA = useRef<THREE.Group>(null);
  const halfB = useRef<THREE.Group>(null);
  const tooth = useRef<THREE.Mesh>(null);
  const forceps = useRef<THREE.Group>(null);
  const elevator = useRef<THREE.Group>(null);
  useEffect(
    () => () => {
      mat.dispose();
    },
    [mat],
  );
  const own = useMemo(() => new THREE.Color(color), [color]);
  useFrame(() => {
    const c = cur.current;
    numbed(mat.color, own, c);
    const m = extractionPose(whole, ex.luxate, ex.inspect, c);
    const away = c.away ?? 0;
    if (tooth.current) {
      tooth.current.matrixAutoUpdate = false;
      tooth.current.matrix.copy(m);
      tooth.current.visible = away < 0.999;
    }
    setOpacity(mat, 1 - away);
    // the forceps hold the tooth from when it is lifted until it is put away
    const w = c.wholeOut ?? 0;
    if (forceps.current) {
      forceps.current.visible = w > 0.001 && away < 0.5;
      forceps.current.matrixAutoUpdate = false;
      forceps.current.matrix.copy(m);
      // closing onto the root as it takes hold, opening again as the tooth is put away
      const open = 0.16 * (1 - ease(Math.min(1, w / 0.06))) + 0.2 * ease(away * 2);
      halfA.current?.rotation.set(0, -(f.grip + open), 0);
      halfB.current?.rotation.set(0, f.grip + open, 0);
    }
    const l = c.luxate ?? 0;
    if (elevator.current) {
      elevator.current.visible = l > 0.001 && l < 0.999;
      elevator.current.position.copy(ePts.tip);
      // turned a little about its own axis, to and fro: the wedge that loosens the tooth
      elevator.current.quaternion.copy(ePts.q);
      elevator.current.rotateY(0.28 * Math.sin(Math.PI * l) * Math.sin(4 * Math.PI * l));
    }
  });
  return (
    <>
      <mesh ref={tooth} geometry={geometry} material={mat} raycast={() => null} userData={{ seen: 'crown' }} />
      <Tool ref={forceps} seen="forceps">
        <group position={f.p} quaternion={f.q}>
          <group position={[0, 0, FORCEPS_JOINT]}>
            {(['a', 'b'] as const).map((h) => (
              <group key={h} ref={h === 'a' ? halfA : halfB}>
                <group position={[0, 0, -FORCEPS_JOINT]}>
                  <Part name={`forceps.${h}`} />
                </group>
              </group>
            ))}
            <group position={[0, 0, -FORCEPS_JOINT]}>
              <Part name="forceps.joint" />
            </group>
          </group>
        </group>
      </Tool>
      <Tool ref={elevator} seen="elevator">
        <Part name="elevator.body" />
      </Tool>
    </>
  );
}

/** Socket shapes, made once per kit (from the tooth and the gum of the model). */
const socketCache = new WeakMap<SurgeryKit, SocketShape>();
function socketOf({ kit, arr }: LoadedKit, nodes: Record<string, THREE.Mesh>): SocketShape {
  let s = socketCache.get(kit);
  if (!s) {
    const t = nodes[kit.tooth.id].geometry, g = kit.sectioned ? outerOf(t, arr(kit.sectioned.outer)) : t;
    s = socketShape(g, nodes.gingiva.geometry, longAxis(t), { gum: SURGERY_COLORS.mucosa, raw: SURGERY_COLORS.raw, deep: SURGERY_COLORS.deep }, kit.sectioned ? 4 : 0);
    socketCache.set(kit, s);
  }
  return s;
}
/** Only the outer surface of a tooth (the model's teeth hold their dentin and pulp surfaces inside). */
function outerOf(g: THREE.BufferGeometry, tris: ArrayLike<number>): THREE.BufferGeometry {
  const o = new THREE.BufferGeometry();
  for (const k of ['position', 'normal']) if (g.getAttribute(k)) o.setAttribute(k, g.getAttribute(k));
  o.setIndex(Array.from(tris));
  return o;
}

/** The socket left by an extraction (src/atlas/socket.ts): gum cuff and walls, seen once the tooth is out; it fills
 *  with blood, which clots. After a divided molar the walls are the kit's: a hole for each root, the bone between them. */
function SocketLining({ loaded, nodes, cur }: { loaded: LoadedKit; nodes: Record<string, THREE.Mesh>; cur: Cur }) {
  const { kit, arr } = loaded;
  const shape = useMemo(() => socketOf(loaded, nodes), [loaded, nodes]);
  const env = useStudio();
  const wall = useMemo(() => {
    const w = kit.sectioned?.socket;
    if (!w) return null;
    const pos = arr(w.pos) as Float32Array, tone = arr(w.tone), g = new THREE.BufferGeometry(), col = new Float32Array(pos.length);
    const raw = new THREE.Color(SURGERY_COLORS.raw), deep = new THREE.Color(SURGERY_COLORS.deep), bone = new THREE.Color(SURGERY_COLORS.boneCut), c = new THREE.Color(), v = new THREE.Vector3();
    const hs = Array.from({ length: tone.length }, (_, i) => v.fromArray(pos, 3 * i).dot(shape.axis)), top = Math.max(...hs), low = Math.min(...hs);
    for (let i = 0; i < tone.length; i++) c.copy(raw).lerp(deep, Math.min(1, Math.max(0, (top - hs[i]) / (top - low) - 0.12) / 0.6)).lerp(bone, 0.75 * smooth01(0.15, 0.7, tone[i])).toArray(col, 3 * i);
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(arr(w.nrm) as Float32Array, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(new THREE.BufferAttribute(arr(w.tris) as Uint32Array, 1));
    return g;
  }, [kit, arr, shape]);
  const mats = useMemo(
    () => ({
      wall: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide, forceSinglePass: true }),
      clot: new THREE.MeshStandardMaterial({ color: SURGERY_COLORS.clot, roughness: 0.34, side: THREE.DoubleSide, envMap: env, envMapIntensity: 0.22 }),
    }),
    [env],
  );
  useEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats]);
  useEffect(() => () => wall?.dispose(), [wall]);
  const mesh = useRef<THREE.Group>(null);
  const clot = useRef<THREE.Mesh>(null);
  useFrame(() => {
    const c = cur.current;
    setOpacity(mats.wall, GHOST + (1 - GHOST) * solidity(c));
    if (mesh.current) mesh.current.visible = mats.wall.opacity > 0.01;
    if (clot.current) {
      // it wells up once the tooth has left the socket (a molar: under the gauze, so that both holes can be seen before)
      const f = kit.sectioned ? (c.gauze ?? 0) : Math.min(1, Math.max(0, ((c.wholeOut ?? 0) - 0.45) / 0.55)) * 0.45 + 0.55 * (c.inspect ?? 0);
      clot.current.visible = f > 0.01;
      clot.current.position.copy(shape.axis).multiplyScalar((kit.sectioned ? -0.95 : -0.45) * (1 - ease(f)));
    }
  });
  return (
    <group userData={{ seen: 'socket' }}>
      <group ref={mesh}>
        <mesh geometry={shape.surface} material={mats.wall} raycast={() => null} renderOrder={1} />
        {wall && <mesh geometry={wall} material={mats.wall} raycast={() => null} renderOrder={1} />}
      </group>
      <mesh ref={clot} geometry={shape.clot} material={mats.clot} raycast={() => null} visible={false} />
    </group>
  );
}

/** A molar cut in two between its roots: the bur's strokes open the cut (enamel, dentin and pulp on its faces), the
 *  elevator splits it, the forceps lift out one half after the other, and both are held up to look at the roots. */
function HalvedTooth({ loaded, geometry, cur, color }: { loaded: LoadedKit; geometry: THREE.BufferGeometry; cur: Cur; color: string }) {
  const { kit, arr } = loaded;
  const sx = kit.sectioned!;
  const f = useMemo(() => {
    const P = V(sx.kerf.point), N = V(sx.kerf.normal), X = V(sx.kerf.across), F = V(sx.kerf.from);
    const face = sx.faces.map((q) => {
      const g = new THREE.BufferGeometry(), layer = arr(q.layer), col = new Float32Array(layer.length * 3), c = [SURGERY_COLORS.toothEnamel, SURGERY_COLORS.dentin, SURGERY_COLORS.pulp].map((x) => new THREE.Color(x));
      for (let i = 0; i < layer.length; i++) c[Math.round(layer[i])].toArray(col, 3 * i);
      g.setAttribute('position', new THREE.BufferAttribute(arr(q.pos) as Float32Array, 3));
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.setIndex(new THREE.BufferAttribute(arr(q.tris) as Uint32Array, 1));
      g.computeVertexNormals();
      return g;
    });
    // the forceps on each half: beaks on its cheek and tongue side, handles out of the mouth
    const grip = sx.grips.map((g) => {
      const b = V(g.buccal), l = V(g.lingual), up = V(g.dir), a = b.clone().sub(l), w = a.length() / 2;
      a.addScaledVector(up, -a.dot(up)).normalize();
      const out = new THREE.Vector3().crossVectors(a, up);
      if (out.z < 0) out.negate();
      return { p: b.add(l).multiplyScalar(0.5), q: toolQuat(up, out), grip: Math.atan2(w + 0.025 - 0.3, FORCEPS_JOINT) };
    });
    return { P, N, X, F, face, grip, outer: outerOf(geometry, arr(sx.outer)) };
  }, [sx, arr, geometry]);
  const m = useMemo(() => {
    const us: ReturnType<typeof patch>[] = [];
    const body = [0, 1].map(() => {
      const x = new THREE.MeshStandardMaterial({ color, roughness: 0.32, side: THREE.DoubleSide, forceSinglePass: true });
      us.push(patch(x, { back: SURGERY_COLORS.dentin, flip: insideOut(geometry), kerf: 'strokes' }));
      return x;
    });
    const face = [0, 1].map(() => {
      const x = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide, forceSinglePass: true });
      us.push(patch(x, { back: null, kerf: 'strokesFace' }));
      return x;
    });
    for (const u of us) {
      u.uKerfP.value.copy(f.P);
      u.uKerfN.value.copy(f.N);
      u.uKerfX.value.copy(f.X);
      u.uKerfF.value.copy(f.F);
      u.uKerf.value.x = sx.kerf.half;
    }
    return { body, face, us, planes: [0, 1].map(() => new THREE.Plane()), shank: new THREE.CylinderGeometry(0.036, 0.036, 1.05, 12).translate(0, 0.9, 0), steel: new THREE.MeshStandardMaterial({ color: SURGERY_COLORS.steel, metalness: 0.8, roughness: 0.25 }) };
  }, [color, geometry, f, sx]);
  useEffect(
    () => () => {
      for (const x of [...m.body, ...m.face, m.shank, m.steel, ...f.face, f.outer]) x.dispose();
    },
    [m, f],
  );
  const half = useRef<(THREE.Group | null)[]>([]), forceps = useRef<(THREE.Group | null)[]>([]), jaws = useRef<(THREE.Group | null)[]>([]);
  const bur = useRef<THREE.Group>(null), spin = useRef<THREE.Group>(null), lever = useRef<THREE.Group>(null);
  const own = useMemo(() => new THREE.Color(color), [color]);
  useFrame(({ clock }) => {
    const c = cur.current, lux = c.luxate ?? 0, split = lux >= SPLIT_AT;
    for (const x of m.body) numbed(x.color, own, c);
    const pass = kerfPass(sx.kerf, c.cut);
    m.us.forEach((u) =>
      u.uStroke.value.forEach((s, j) => {
        if (split) s.set(-9, 9, -9);
        else if (c.cut >= 0.999) s.set(sx.kerf.x0[j], sx.kerf.x1[j], sx.kerf.z[j]);
        else s.set(sx.kerf.x0[j], c.cut > 0.001 ? (pass.cut[j] ?? -9) : -9, sx.kerf.z[j]);
      }),
    );
    (['mesial', 'distal'] as const).forEach((name, i) => {
      const g = half.current[i];
      if (!g) return;
      const M = sectionedPose(kit, name, c), out = name === sx.first ? c.crownOut : c.rootsOut, insp = c.inspect ?? 0;
      g.matrixAutoUpdate = false;
      g.matrix.copy(M);
      m.planes[i].setFromNormalAndCoplanarPoint(i ? f.N.clone().negate() : f.N, f.P).applyMatrix4(M);
      m.body[i].clippingPlanes = c.cut > 0.001 ? [m.planes[i]] : null;
      const o = insp > 0 ? smooth01(0, 0.35, insp) * (1 - (c.away ?? 0)) : 1 - smooth01(0.85, 1, out);
      // (uncut, one copy is enough)
      g.visible = o > 0.01 && (c.cut > 0.001 || i === 0);
      for (const x of [m.body[i], m.face[i]]) setOpacity(x, o * (insp > 0 || out > 0.02 || c.solid < 0.5 ? 1 : 1 - 0.55 * player.see));
      const t = forceps.current[i];
      if (!t) return;
      t.visible = out > 0.001 && out < 0.97 && insp <= 0;
      t.matrixAutoUpdate = false;
      t.matrix.copy(M);
      const open = 0.16 * (1 - ease(Math.min(1, out / 0.08))) + 0.2 * smooth01(0.88, 0.97, out);
      jaws.current[2 * i]?.rotation.set(0, -(f.grip[i].grip + open), 0);
      jaws.current[2 * i + 1]?.rotation.set(0, f.grip[i].grip + open, 0);
    });
    if (bur.current) {
      bur.current.visible = c.cut > 0.001 && c.cut < 0.99;
      if (bur.current.visible) {
        bur.current.position.copy(f.P).addScaledVector(f.X, pass.x).addScaledVector(f.F, pass.z + pass.lift);
        const out = OUT_OF_MOUTH.clone().addScaledVector(f.F, -OUT_OF_MOUTH.dot(f.F)).normalize();
        bur.current.quaternion.copy(toolQuat(f.F, out));
        spin.current?.rotation.set(0, clock.elapsedTime * 20, 0);
      }
    }
    if (lever.current) {
      lever.current.visible = lux > 0.001 && lux < 0.999;
      if (lever.current.visible) {
        const inn = smooth01(0, 0.2, lux) * (1 - smooth01(0.88, 1, lux)), u = Math.max(0, (lux - SPLIT_AT) / (1 - SPLIT_AT));
        const y = f.F.clone().addScaledVector(f.X, -0.3).normalize();
        lever.current.position.copy(f.P).addScaledVector(f.F, sx.kerf.z[2] + 0.42).addScaledVector(f.X, 0.02).addScaledVector(y, 1.2 * (1 - inn));
        const turn = 0.32 * smooth01(0.22, SPLIT_AT, lux) * (1 - smooth01(0.8, 0.9, lux)) * (u > 0 ? Math.cos(2 * Math.PI * u) : 1);
        lever.current.quaternion.copy(toolQuat(y, f.N)).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn));
      }
    }
  });
  return (
    <>
      {[0, 1].map((i) => (
        <group key={i} ref={(el) => void (half.current[i] = el)} userData={{ seen: (i === 0 ? 'mesial' : 'distal') === sx.first ? 'crown' : 'roots' }}>
          <mesh geometry={f.outer} material={m.body[i]} raycast={() => null} userData={{ seen: (i === 0 ? 'mesial' : 'distal') === sx.first ? 'crown' : 'roots' }} />
          <mesh geometry={f.face[i]} material={m.face[i]} raycast={() => null} userData={{ seen: (i === 0 ? 'mesial' : 'distal') === sx.first ? 'crown' : 'roots' }} />
        </group>
      ))}
      {[0, 1].map((i) => (
        <Tool key={i} ref={(el: THREE.Group | null) => void (forceps.current[i] = el)} seen="forceps">
          <group position={f.grip[i].p} quaternion={f.grip[i].q}>
            <group position={[0, 0, FORCEPS_JOINT]}>
              {(['a', 'b'] as const).map((h, j) => (
                <group key={h} ref={(el) => void (jaws.current[2 * i + j] = el)}>
                  <group position={[0, 0, -FORCEPS_JOINT]}>
                    <Part name={`forceps.${h}`} />
                  </group>
                </group>
              ))}
              <group position={[0, 0, -FORCEPS_JOINT]}>
                <Part name="forceps.joint" />
              </group>
            </group>
          </group>
        </Tool>
      ))}
      <Tool ref={bur} seen="bur">
        <group ref={spin} scale={[0.85, 1, 0.85]}>
          <Part name="bur.fissure" />
        </group>
        <mesh geometry={m.shank} material={m.steel} raycast={() => null} />
        <group position={[0, 0.4, 0]}>
          <Part name="highspeed.body" ghost />
        </group>
      </Tool>
      <Tool ref={lever} seen="lever">
        <Part name="elevator.body" />
      </Tool>
    </>
  );
}

/** A filling: the tooth with its biting surface as a finely stained patch, the cavity cut out of it as the caries is
 *  removed (clean walls: enamel at the rim, dentin deeper), etched (blue gel, then frosty), bonded, filled with composite in three cured
 *  layers and polished; with the cotton rolls, the bur and the curing light. */
function RestoredTooth({ loaded, geometry, cur, color }: { loaded: LoadedKit; geometry: THREE.BufferGeometry; cur: Cur; color: string }) {
  const { kit, arr } = loaded;
  const r = kit.restoration!;
  const data = useMemo(
    () => ({
      orig: arr(r.pos) as Float32Array,
      cav: arr(r.cav) as Float32Array,
      caries: arr(r.caries) as Float32Array,
      depth: arr(r.depth) as Float32Array,
      nrm: arr(r.nrm) as Float32Array,
      tris: arr(r.tris) as Uint32Array,
    }),
    [r, arr],
  );
  // the rest of the tooth
  const rest = useMemo(() => {
    const ix = geometry.getIndex()!;
    const gone = new Set(arr(r.drop));
    const keep: number[] = [];
    for (let t = 0; t < ix.count / 3; t++) if (!gone.has(t)) keep.push(ix.getX(3 * t), ix.getX(3 * t + 1), ix.getX(3 * t + 2));
    const g = geometry.clone();
    g.setIndex(keep);
    return g;
  }, [geometry, r, arr]);
  // the biting surface (with the tooth's own shading; the caries as a stain) and the cavity cut into it
  const { patchGeo, hole } = useMemo(() => {
    const n = data.orig.length / 3;
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(data.orig, 3));
    const base = new THREE.Color(color), stain = new THREE.Color(SURGERY_COLORS.caries), t = new THREE.Color();
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) t.copy(base).lerp(stain, data.caries[i] * 0.85).toArray(col, 3 * i);
    pg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    pg.setAttribute('normal', new THREE.BufferAttribute(data.nrm, 3));
    pg.setIndex(new THREE.BufferAttribute(data.tris, 1));
    // the floor's height, from the kit's carved floor (raised over the pulp horns)
    const o = r.outline;
    const bottom = V(o.bottom), up = V(o.top).sub(bottom).normalize(), m = V(o.mesial), b = V(o.buccal);
    const pts: [number, number, number][] = [];
    const p = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      if (data.depth[i] < 0.01) continue;
      p.set(data.cav[3 * i], data.cav[3 * i + 1], data.cav[3 * i + 2]).sub(bottom);
      const x = p.dot(m), y = p.dot(b);
      if (Math.hypot(x / o.half[0], y / o.half[1]) < o.foot - 0.02) pts.push([x, y, p.dot(up)]);
    }
    const some = pts.filter((_, i) => i % Math.max(1, Math.floor(pts.length / 700)) === 0);
    const floorAt = (q: THREE.Vector3) => {
      p.copy(q).sub(bottom);
      const x = p.dot(m), y = p.dot(b);
      let w = 1e-9, h = 0;
      for (const [px, py, ph] of some) {
        const g = Math.exp(-((px - x) ** 2 + (py - y) ** 2) / 0.0008);
        w += g;
        h += g * ph;
      }
      return Math.max(0, h / w);
    };
    // the whole outer surface: the patch and the rest of the tooth (fissure walls reach into the outline)
    const outer = new THREE.BufferGeometry();
    const rp = rest.getAttribute('position').array as Float32Array, ri = rest.getIndex()!.array;
    const all = new Float32Array(data.orig.length + rp.length);
    all.set(data.orig);
    all.set(rp, data.orig.length);
    outer.setAttribute('position', new THREE.BufferAttribute(all, 3));
    outer.setIndex([...data.tris, ...Array.from(ri, (x) => x + n)]);
    return { patchGeo: pg, hole: fillingCavity(outer, o, floorAt) };
  }, [data, r, color, rest]);
  const planeUp = useMemo(() => new THREE.Plane(hole.up.clone(), 0), [hole]);
  const flip = insideOut(geometry);
  const mats = useMemo(() => {
    const restM = new THREE.MeshStandardMaterial({ color, roughness: 0.32, side: THREE.DoubleSide, forceSinglePass: true });
    patch(restM, { back: SURGERY_COLORS.toothCut, flip });
    hole.cut(restM);
    const patchM = hole.cut(new THREE.MeshStandardMaterial({ color: 'white', vertexColors: true, roughness: 0.35, side: THREE.DoubleSide, forceSinglePass: true }));
    const cavityM = new THREE.MeshStandardMaterial({ color: 'white', vertexColors: true, roughness: 0.5, side: THREE.DoubleSide, clippingPlanes: [planeUp] });
    const discM = new THREE.MeshStandardMaterial({ roughness: 0.6, side: THREE.DoubleSide });
    const fillM = new THREE.MeshStandardMaterial({ color: SURGERY_COLORS.composite, roughness: 0.45, side: THREE.DoubleSide });
    return { restM, patchM, cavityM, discM, fillM };
  }, [color, flip, hole, planeUp]);
  const cotton = useMemo(() => new THREE.MeshStandardMaterial({ color: SURGERY_COLORS.cotton, emissive: SURGERY_COLORS.cotton, emissiveIntensity: 0.15, roughness: 1 }), []);
  const glow = useMemo(() => new THREE.MeshBasicMaterial({ color: SURGERY_COLORS.cureLight, transparent: true, opacity: 0.85, toneMapped: false }), []);
  const rollGeos = useMemo(
    () =>
      r.rolls.map((x) => {
        const g = new THREE.CapsuleGeometry(x.r, V(x.a).distanceTo(V(x.b)), 4, 16);
        g.applyMatrix4(new THREE.Matrix4().compose(V(x.a).add(V(x.b)).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), V(x.b).sub(V(x.a)).normalize()), new THREE.Vector3(1, 1, 1)));
        return g;
      }),
    [r],
  );
  const up = useMemo(() => V(r.up).normalize(), [r]);
  const burPts = useMemo(() => r.bur.map(V), [r]);
  const toolQ = useMemo(() => toolQuat(up, across(burPts[0])), [up, burPts]);
  const spin = useRef<THREE.Group>(null);
  const beam = useMemo(() => new THREE.CylinderGeometry(0.2, 0.34, 0.5, 24, 1, true).translate(0, -0.25, 0), []);
  useEffect(
    () => () => {
      for (const x of [rest, patchGeo, hole, ...Object.values(mats), cotton, glow, ...rollGeos, beam]) x.dispose();
    },
    [rest, patchGeo, hole, mats, cotton, glow, rollGeos, beam],
  );
  const centre = useMemo(() => {
    const c = new THREE.Vector3();
    let n = 0;
    for (let i = 0; i < data.depth.length; i++)
      if (data.depth[i] > 0.01) {
        c.add(new THREE.Vector3(data.orig[3 * i], data.orig[3 * i + 1], data.orig[3 * i + 2]));
        n++;
      }
    return n ? c.divideScalar(n) : V(r.bur[0]);
  }, [data, r]);
  const last = useRef('');
  const fillMesh = useRef<THREE.Mesh>(null);
  const restMesh = useRef<THREE.Mesh>(null);
  const patchMesh = useRef<THREE.Mesh>(null);
  const cavityMesh = useRef<THREE.Mesh>(null);
  const discMesh = useRef<THREE.Mesh>(null);
  const rolls = useRef<THREE.Group>(null);
  const bur = useRef<THREE.Group>(null);
  const light = useRef<THREE.Group>(null);
  const C = useMemo(
    () => ({
      base: new THREE.Color(color),
      caries: new THREE.Color(SURGERY_COLORS.caries),
      dentin: new THREE.Color(SURGERY_COLORS.dentin),
      gel: new THREE.Color(SURGERY_COLORS.etchGel),
      frost: new THREE.Color(SURGERY_COLORS.frosted),
      composite: new THREE.Color(SURGERY_COLORS.composite),
    }),
    [color],
  );
  useFrame(({ clock }) => {
    const c = cur.current;
    const prep = c.prep ?? 0, etch = c.etch ?? 0, bond = c.bond ?? 0, fill = c.fill ?? 0, finish = c.finish ?? 0, iso = c.isolate ?? 0;
    const op = solidity(c) >= 0.999 ? 1 : GHOST + (1 - GHOST) * solidity(c);
    numbed(mats.restM.color, C.base, c, 0.62);
    // (the patch carries its colours in its points: the material only shifts them by as much)
    const b = C.base, m = mats.restM.color;
    mats.patchM.color.setRGB(m.r / b.r, m.g / b.g, m.b / b.b);
    setOpacity(mats.restM, op);
    setOpacity(mats.patchM, op);
    // the cavity: cut downwards from the surface to the floor
    const drill = hole.depth * (1 - prep);
    hole.uniforms.uTo.value = prep > 0.001 ? drill : 1e3;
    planeUp.constant = -(hole.up.dot(hole.bottom) + drill);
    if (cavityMesh.current) cavityMesh.current.visible = prep > 0.001;
    if (discMesh.current) {
      discMesh.current.visible = prep > 0.001 && prep < 0.999;
      hole.discAt(drill, discMesh.current.matrix);
      // stained tooth at first, sound dentin at the end
      mats.discM.color.copy(C.base).lerp(C.caries, 0.6).lerp(C.dentin, prep);
    }
    // what lies on the walls: etching gel, then the frosted enamel, then bond
    const key = `${etch.toFixed(3)}/${bond.toFixed(3)}`;
    if (key !== last.current) {
      last.current = key;
      const col = hole.cavity.getAttribute('color') as THREE.BufferAttribute;
      const gelOn = etch <= 0.5 ? etch * 2 : Math.max(0, 1 - (etch - 0.5) * 4);
      const frost = etch > 0.5 ? Math.min(1, (etch - 0.5) * 2) * (1 - bond) : 0;
      const t = new THREE.Color();
      for (let i = 0; i < col.count; i++) {
        const d = hole.dentin[i];
        t.copy(C.base).lerp(C.dentin, 0.9 * d);
        t.lerp(C.gel, gelOn * 0.75);
        t.lerp(C.frost, (0.8 - 0.5 * d) * frost);
        if (bond > 0) t.lerp(C.composite, 0.15 * bond);
        col.setXYZ(i, t.r, t.g, t.b);
      }
      col.needsUpdate = true;
    }
    mats.cavityM.roughness = 0.5 - 0.3 * bond * (1 - fill);
    // composite: three layers, each rising then cured
    const layers = 3;
    const f = Math.min(layers - 1e-6, fill * layers);
    const done = Math.floor(f), part = f - done;
    const level = fill >= 0.999 ? 1 : (done + Math.min(1, part / 0.6)) / layers;
    const curing = fill > 0 && fill < 0.999 && part > 0.6;
    if (fillMesh.current) {
      fillMesh.current.visible = fill > 0.01;
      if (fill > 0.01 && fillMesh.current.userData.level !== level) {
        fillMesh.current.userData.level = level;
        hole.setLevel(level);
      }
      // polished: the composite blends with the tooth (a hint of the margin stays visible)
      mats.fillM.color.copy(C.composite).lerp(C.base, 0.55 * finish);
      mats.fillM.roughness = 0.45 - 0.25 * finish;
    }
    if (rolls.current) {
      rolls.current.visible = iso > 0.01;
      rolls.current.scale.setScalar(1);
      rolls.current.position.copy(up).multiplyScalar(2 * (1 - ease(iso)));
    }
    if (bur.current) {
      const on = prep > 0.001 && prep < 0.999;
      bur.current.visible = on;
      if (on) {
        const p = burPts[Math.min(burPts.length - 1, Math.floor(prep * burPts.length))];
        // sweeping over the floor of the hole as it stands
        bur.current.position.copy(p).addScaledVector(up, Math.max(0, drill - p.clone().sub(hole.bottom).dot(hole.up)));
        bur.current.quaternion.copy(toolQ);
        spin.current?.rotation.set(0, clock.elapsedTime * 25, 0);
      }
    }
    if (light.current) {
      const on = curing || (bond > 0.4 && bond < 0.98);
      light.current.visible = on;
      if (on) {
        light.current.position.copy(centre).addScaledVector(up, 0.42);
        light.current.quaternion.copy(toolQ);
        glow.opacity = 0.42 + 0.08 * Math.sin(clock.elapsedTime * 12);
      }
    }
    if (restMesh.current) restMesh.current.visible = op > 0.01;
    if (patchMesh.current) patchMesh.current.visible = op > 0.01;
  });
  return (
    <>
      <mesh ref={restMesh} geometry={rest} material={mats.restM} raycast={() => null} userData={{ seen: 'crown' }} />
      <mesh ref={patchMesh} geometry={patchGeo} material={mats.patchM} raycast={() => null} userData={{ seen: 'crown' }} />
      <mesh ref={cavityMesh} geometry={hole.cavity} material={mats.cavityM} raycast={() => null} visible={false} userData={{ seen: 'crown' }} />
      <mesh ref={discMesh} geometry={hole.disc} material={mats.discM} raycast={() => null} visible={false} matrixAutoUpdate={false} userData={{ seen: 'crown' }} />
      <mesh ref={fillMesh} geometry={hole.fill} material={mats.fillM} raycast={() => null} visible={false} userData={{ seen: 'filling' }} />
      <group ref={rolls} visible={false} userData={{ seen: 'rolls' }}>
        {rollGeos.map((g, i) => (
          <mesh key={i} geometry={g} material={cotton} raycast={() => null} />
        ))}
      </group>
      <Tool ref={bur} seen="bur">
        <Highspeed spin={spin} />
      </Tool>
      <Tool ref={light} seen="light">
        <Part name="curelight.body" ghost />
        <Part name="curelight.lens" ghost />
        <mesh geometry={beam} material={glow} raycast={() => null} renderOrder={6} />
      </Tool>
    </>
  );
}

const WALL = new THREE.Color(SURGERY_COLORS.accessWall), SEAL = new THREE.Color(SURGERY_COLORS.composite);

/** Root canal treatment: the tooth (see-through while its inside is shown), the pulp (red, cleared from the top
 *  down as the canals are shaped), the files on their canal lines, gutta-percha rising from the root tips, the access
 *  cavity (opened by a bur, later sealed with composite) and the rubber dam. */
function EndoTooth({ loaded, geometry, cur, color }: { loaded: LoadedKit; geometry: THREE.BufferGeometry; cur: Cur; color: string }) {
  const { kit, arr } = loaded;
  const e = kit.endo!;
  const up = useMemo(() => V(e.up).normalize(), [e]);
  const c0 = useMemo(() => V(e.centre), [e]);
  const hAt = (h: number) => c0.dot(up) + h; // plane constant for a height along the axis
  const geos = useMemo(() => {
    const sub = (tris: ArrayLike<number>) => {
      const g = geometry.clone();
      g.setIndex(Array.from(tris));
      g.computeVertexNormals();
      return g;
    };
    const outer = sub(arr(e.outerTris));
    const pulpT = arr(e.pulpTris) as Uint32Array;
    const pulp = sub(pulpT);
    // the access cavity: a real opening (walls, floor, canal openings) and the seal that closes it
    const access = accessCavity(outer, e, { enamel: SURGERY_COLORS.toothEnamel, dentin: SURGERY_COLORS.dentin, floor: SURGERY_COLORS.chamberFloor, seal: SURGERY_COLORS.composite });
    // the dam
    const dam = new THREE.BufferGeometry();
    dam.setAttribute('position', new THREE.BufferAttribute(arr(e.dam.pos) as Float32Array, 3));
    dam.setIndex(new THREE.BufferAttribute(arr(e.dam.tris) as Uint32Array, 1));
    dam.computeVertexNormals();
    // files: a thin tapered tube along each canal line, a shank and a coloured handle above the tooth
    const files = e.canals.map((c) => {
      const pts = c.path.map(V);
      const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
      const tube = new THREE.TubeGeometry(curve, Math.max(24, pts.length * 3), 0.016, 8, false);
      // the handle continues the file's own direction where it leaves the tooth
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), pts[0].clone().sub(pts[1]).normalize());
      return { tube, top: pts[0], q, length: curve.getLength() };
    });
    return { outer, pulp, access, dam, files };
  }, [geometry, e, arr]);
  const planes = useMemo(
    () => ({
      pulpBelow: new THREE.Plane(up.clone().negate(), 0),
      guttaBelow: new THREE.Plane(up.clone().negate(), 0),
      accessAbove: new THREE.Plane(up.clone(), 0),
    }),
    [up],
  );
  const mats = useMemo(() => {
    const tooth = geos.access.cut(new THREE.MeshStandardMaterial({ color, roughness: 0.32, side: THREE.DoubleSide, forceSinglePass: true }));
    const pulp = new THREE.MeshStandardMaterial({ color: SURGERY_COLORS.pulp, roughness: 0.55, emissive: SURGERY_COLORS.pulp, emissiveIntensity: 0.25, side: THREE.DoubleSide, forceSinglePass: true, clippingPlanes: [planes.pulpBelow] });
    const empty = glass(new THREE.MeshStandardMaterial({ color: SURGERY_COLORS.canalEmpty, roughness: 0.6, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide }));
    const gutta = new THREE.MeshStandardMaterial({ color: SURGERY_COLORS.gutta, roughness: 0.45, emissive: SURGERY_COLORS.gutta, emissiveIntensity: 0.3, side: THREE.DoubleSide, clippingPlanes: [planes.guttaBelow], polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
    const access = glass(new THREE.MeshStandardMaterial({ color: SURGERY_COLORS.accessWall, roughness: 0.4, side: THREE.DoubleSide, transparent: true, opacity: 0.5, depthWrite: false, clippingPlanes: [planes.accessAbove] }));
    const walls = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide, clippingPlanes: [planes.accessAbove] });
    const floor = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide });
    const disc = new THREE.MeshStandardMaterial({ color: SURGERY_COLORS.dentin, roughness: 0.6, side: THREE.DoubleSide });
    const dots = new THREE.MeshStandardMaterial({ color: SURGERY_COLORS.pulp, roughness: 0.5, side: THREE.DoubleSide });
    const seal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, side: THREE.DoubleSide });
    const dam = new THREE.MeshStandardMaterial({ color: SURGERY_COLORS.dam, roughness: 0.55, side: THREE.DoubleSide, forceSinglePass: true });
    const steel = new THREE.MeshStandardMaterial({ color: SURGERY_COLORS.steel, metalness: 0.8, roughness: 0.22 });
    const handles = [SURGERY_COLORS.fileHandle, SURGERY_COLORS.fileHandle2].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.45 }));
    return { tooth, pulp, empty, gutta, access, walls, floor, disc, dots, seal, dam, steel, handles };
  }, [color, planes, geos]);
  const toolQ = useMemo(() => toolQuat(up, across(V(e.access.top))), [up, e]);
  const spin = useRef<THREE.Group>(null);
  useEffect(
    () => () => {
      const g = geos;
      for (const x of [g.outer, g.pulp, g.access, g.dam, ...g.files.map((f) => f.tube)]) x.dispose();
      for (const m of Object.values(mats).flat()) m.dispose();
    },
    [geos, mats],
  );
  const refs = {
    tooth: useRef<THREE.Mesh>(null),
    pulp: useRef<THREE.Mesh>(null),
    empty: useRef<THREE.Mesh>(null),
    gutta: useRef<THREE.Mesh>(null),
    access: useRef<THREE.Mesh>(null),
    cavity: useRef<THREE.Group>(null),
    floor: useRef<THREE.Group>(null),
    disc: useRef<THREE.Mesh>(null),
    seal: useRef<THREE.Mesh>(null),
    dam: useRef<THREE.Mesh>(null),
    files: useRef<THREE.Group>(null),
    bur: useRef<THREE.Group>(null),
  };
  const H = e.heights;
  const accBot = useMemo(() => V(e.access.bottom), [e]);
  const accBotH = accBot.clone().sub(c0).dot(up);
  const own = useMemo(() => new THREE.Color(color), [color]);
  useFrame(({ clock }) => {
    const c = cur.current;
    numbed(mats.tooth.color, own, c, 0.62);
    const xray = insideOf(c), dam = c.dam ?? 0, access = c.access ?? 0, files = c.files ?? 0, shape = c.shape ?? 0, obt = c.obturate ?? 0, seal = c.seal ?? 0;
    // the tooth: see-through while its inside is shown
    // (the tooth is the subject: never fainter than 0.35 in the planning view, 0.2 when see-through)
    // (with the dam on, it is drilled as a solid tooth although bone and gum are see-through already)
    const opGhost = c.solid >= 0.999 ? 1 : Math.max(GHOST + (1 - GHOST) * solidity(c), 0.35);
    const opSolid = opGhost + (1 - opGhost) * dam;
    setOpacity(mats.tooth, opSolid * (1 - xray) + 0.2 * xray);
    const inside = xray > 0.01;
    // pulp: cleared from the roof down to the root tips as the canals are shaped
    const level = H.roof + 0.01 - (H.roof - H.apex + 0.02) * shape;
    planes.pulpBelow.constant = hAt(level);
    if (refs.pulp.current) refs.pulp.current.visible = (inside || access > 0.3) && shape < 0.999;
    // the files show through the pulp while they are in it
    setOpacity(mats.pulp, 1 - 0.5 * files);
    if (refs.empty.current) refs.empty.current.visible = inside && shape > 0.001 && obt < 0.999;
    // gutta-percha: from the root tips up to the orifices
    planes.guttaBelow.constant = hAt(H.apex + (H.orifice + 0.01 - H.apex) * obt);
    if (refs.gutta.current) refs.gutta.current.visible = obt > 0.001;
    // access: drilled from the surface down to the chamber floor — a real hole in the crown
    const A = geos.access;
    const drill = A.depth * (1 - access); // height of the hole's bottom over the chamber floor
    planes.accessAbove.constant = -hAt(accBotH + drill);
    A.uniforms.uTo.value = access > 0.001 ? drill : 1e3;
    A.uniforms.uGlass.value = xray;
    if (refs.access.current) refs.access.current.visible = access > 0.001 && inside;
    setOpacity(mats.access, 0.5 + 0.2 * seal);
    mats.access.color.copy(WALL).lerp(SEAL, seal);
    if (refs.cavity.current) refs.cavity.current.visible = access > 0.001 && xray < 0.99 && seal < 0.99;
    for (const m of [mats.walls, mats.floor, mats.disc, mats.dots]) setOpacity(m, 1 - xray);
    if (refs.floor.current) refs.floor.current.visible = access > 0.995;
    if (refs.disc.current) {
      refs.disc.current.visible = access <= 0.995;
      A.discAt(drill, refs.disc.current.matrix);
    }
    mats.dots.color.set(obt > 0.5 ? SURGERY_COLORS.gutta : shape > 0.5 ? SURGERY_COLORS.canalDark : SURGERY_COLORS.pulp);
    if (refs.seal.current) {
      refs.seal.current.visible = seal > 0.001;
      setOpacity(mats.seal, Math.min(1, seal * 1.5));
    }
    if (refs.bur.current) {
      const on = access > 0.001 && access < 0.999;
      refs.bur.current.visible = on;
      if (on) {
        refs.bur.current.position.copy(accBot).addScaledVector(up, drill);
        refs.bur.current.quaternion.copy(toolQ);
        spin.current?.rotation.set(0, clock.elapsedTime * 25, 0);
      }
    }
    // dam: lowered onto the teeth
    if (refs.dam.current) {
      refs.dam.current.visible = dam > 0.001;
      refs.dam.current.position.copy(up).multiplyScalar(1.2 * (1 - ease(dam)));
      setOpacity(mats.dam, Math.min(1, dam * 1.4) * (1 - 0.6 * xray)); // see-through with the tooth
    }
    // files: lowered into the canals; while shaping they work up and down
    if (refs.files.current) {
      refs.files.current.visible = files > 0.001;
      const work = shape > 0.001 && shape < 0.999 ? 0.025 * Math.sin(clock.elapsedTime * 9) : 0;
      refs.files.current.position.copy(up).multiplyScalar(0.9 * (1 - ease(files)) + work);
    }
    if (refs.tooth.current) refs.tooth.current.visible = mats.tooth.opacity > 0.01;
  });
  return (
    <>
      <mesh ref={refs.pulp} geometry={geos.pulp} material={mats.pulp} raycast={() => null} renderOrder={1} userData={{ seen: 'pulp' }} />
      <mesh ref={refs.empty} geometry={geos.pulp} material={mats.empty} raycast={() => null} renderOrder={2} visible={false} userData={{ seen: 'pulp' }} />
      <mesh ref={refs.gutta} geometry={geos.pulp} material={mats.gutta} raycast={() => null} renderOrder={1} visible={false} userData={{ seen: 'gutta' }} />
      <mesh ref={refs.access} geometry={geos.access.walls} material={mats.access} raycast={() => null} renderOrder={2} visible={false} userData={{ seen: 'access' }} />
      <group ref={refs.cavity} visible={false} userData={{ seen: 'access' }}>
        <mesh geometry={geos.access.walls} material={mats.walls} raycast={() => null} renderOrder={1} />
        <mesh ref={refs.disc} geometry={geos.access.disc} material={mats.disc} raycast={() => null} renderOrder={1} matrixAutoUpdate={false} />
        <group ref={refs.floor} visible={false}>
          <mesh geometry={geos.access.floor} material={mats.floor} raycast={() => null} renderOrder={1} />
          {geos.access.dots.map((g, i) => (
            <mesh key={i} geometry={g} material={mats.dots} raycast={() => null} renderOrder={1} />
          ))}
        </group>
      </group>
      <group ref={refs.files} visible={false} userData={{ seen: 'files' }}>
        {geos.files.map((f, i) => (
          <group key={i}>
            <mesh geometry={f.tube} material={mats.steel} raycast={() => null} />
            <group position={f.top} quaternion={f.q}>
              <group scale={0.8}>
                <Part name="kfile.handle" tint={mats.handles[i % 2]} />
              </group>
            </group>
          </group>
        ))}
      </group>
      <Tool ref={refs.bur} seen="bur">
        <Highspeed spin={spin} />
      </Tool>
      <mesh ref={refs.tooth} geometry={geos.outer} material={mats.tooth} raycast={() => null} renderOrder={3} userData={{ seen: 'crown' }} />
      <mesh ref={refs.seal} geometry={geos.access.seal} material={mats.seal} raycast={() => null} renderOrder={4} visible={false} userData={{ seen: 'seal' }} />
      <mesh ref={refs.dam} geometry={geos.dam} material={mats.dam} raycast={() => null} renderOrder={4} visible={false} userData={{ seen: 'dam' }} />
    </>
  );
}

/** Weave of the gauze, drawn once (light threads over and under, the gaps darker). */
let weave: THREE.CanvasTexture | undefined;
function gauzeWeave() {
  if (weave) return weave;
  const N = 128, T = 16;
  const cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const c = cv.getContext('2d')!;
  const px = c.createImageData(N, N);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const a = Math.abs(((x % T) / T) * 2 - 1), b = Math.abs(((y % T) / T) * 2 - 1); // 0 = middle of a thread
      const over = (Math.floor(x / T) + Math.floor(y / T)) % 2 === 0;
      const warp = Math.max(0, 1 - (a / 0.62) ** 2) * (over ? 1 : 0.72), weft = Math.max(0, 1 - (b / 0.62) ** 2) * (over ? 0.72 : 1);
      const v = 214 + 41 * Math.sqrt(Math.max(warp, weft));
      px.data.set([v, v, v, 255], (y * N + x) * 4);
    }
  c.putImageData(px, 0, 0);
  weave = new THREE.CanvasTexture(cv);
  weave.wrapS = weave.wrapT = THREE.RepeatWrapping;
  weave.colorSpace = THREE.SRGBColorSpace;
  weave.anisotropy = 4;
  return weave;
}

/** A folded gauze pad (rounded, with the edges of its layers showing), stained where it touches the socket. */
type P3 = readonly [number, number, number];
function gauzePad(ax: readonly [P3, P3, P3], centre: P3) {
  const A = V(ax[0]), B = V(ax[1]), U = V(ax[2]); // half-axes: along the arch, across it, up
  const size = [A.length(), U.length(), B.length()];
  const LAYERS = 4, THREAD = 0.24; // cm of gauze per repeat of the weave (8 threads)
  const g = new THREE.BoxGeometry(2, 2, 2, 28, 20, 28);
  const pos = g.getAttribute('position'), nor = g.getAttribute('normal'), uv = g.getAttribute('uv');
  const clean = new THREE.Color(SURGERY_COLORS.gauze), stain = new THREE.Color(SURGERY_COLORS.raw), col = new THREE.Color();
  const colors = new Float32Array(pos.count * 3);
  const p = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    n.fromBufferAttribute(nor, i);
    const side = Math.abs(n.y) < 0.5;
    const [s, t] = Math.abs(n.x) > 0.5 ? [p.z * size[2], p.y * size[1]] : side ? [p.x * size[0], p.y * size[1]] : [p.x * size[0], p.z * size[2]];
    uv.setXY(i, s / THREAD, t / THREAD);
    // cube → rounded pillow (superellipsoid)
    const h = p.y;
    const E = 4;
    p.multiplyScalar(1 / (Math.abs(p.x) ** E + Math.abs(p.y) ** E + Math.abs(p.z) ** E) ** (1 / E));
    // folded edges: a groove between two layers, deepest at the rim; soft creases on top
    const rim = Math.min(1, Math.hypot(p.x, p.z)) ** 6;
    const groove = 1 - 0.1 * rim * Math.abs(Math.cos((h * 0.5 + 0.5) * Math.PI * LAYERS)) ** 6;
    p.x *= groove;
    p.z *= groove;
    p.y += 0.07 * Math.sin(p.x * 3.1 + 1.2 * p.z) * Math.cos(p.z * 2.3 - 0.8 * p.x) - 0.12 * (1 - rim) * Math.max(0, h);
    const wet = THREE.MathUtils.smoothstep(-h, 0.15, 1) * (1 - 0.35 * rim);
    col.copy(clean).lerp(stain, wet * 0.75).toArray(colors, i * 3);
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const m = new THREE.Matrix4().makeBasis(A, U, B);
  // a mirrored basis would turn the pad inside out (its faces wound backwards)
  if (m.determinant() < 0) m.makeBasis(A.negate(), U, B);
  g.applyMatrix4(m.setPosition(V(centre)));
  // smooth normals across the six faces of the cube (their edges are separate vertices because of the weave)
  const key = (i: number) => `${pos.getX(i).toFixed(4)},${pos.getY(i).toFixed(4)},${pos.getZ(i).toFixed(4)}`;
  g.computeVertexNormals();
  const sum = new Map<string, THREE.Vector3>();
  for (let i = 0; i < pos.count; i++) {
    const k = key(i);
    sum.set(k, (sum.get(k) ?? new THREE.Vector3()).add(n.fromBufferAttribute(nor, i)));
  }
  for (let i = 0; i < pos.count; i++) {
    n.copy(sum.get(key(i))!).normalize();
    nor.setXYZ(i, n.x, n.y, n.z);
  }
  return g;
}

/** Folded gauze pressed onto the socket. */
function Gauze({ gauze, cur }: { gauze: NonNullable<SurgeryKit['gauze']>; cur: Cur }) {
  const geo = useMemo(() => gauzePad(gauze.axes, gauze.centre), [gauze]);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, map: gauzeWeave(), bumpMap: gauzeWeave(), bumpScale: 1.5, roughness: 0.95 }), []);
  useEffect(
    () => () => {
      geo.dispose();
      mat.dispose();
    },
    [geo, mat],
  );
  const mesh = useRef<THREE.Mesh>(null);
  const up = useMemo(() => V(gauze.axes[2]), [gauze]);
  useFrame(() => {
    const g = cur.current.gauze ?? 0;
    if (!mesh.current) return;
    mesh.current.visible = g > 0.001;
    // it comes down onto the socket
    mesh.current.position.copy(up).multiplyScalar(3 * (1 - ease(g)));
    setOpacity(mat, Math.min(1, g * 3));
  });
  return <mesh ref={mesh} geometry={geo} material={mat} raycast={() => null} visible={false} userData={{ seen: 'gauze' }} />;
}

/** Interrupted sutures across the incision, placed one after another: the needle holder turns its curved needle
 *  through both edges, then the knot is there. */
function Sutures({ kit, cur }: { kit: SurgeryKit; cur: Cur }) {
  const refs = useRef<(THREE.Group | null)[]>([]);
  const holder = useRef<THREE.Group>(null);
  const poses = useMemo(
    () =>
      kit.sutures.map((s) => {
        const n = V(s.n).normalize();
        const t = V(s.t).normalize();
        const across = new THREE.Vector3().crossVectors(n, t).normalize();
        const m = new THREE.Matrix4().makeBasis(across, n, t);
        return { p: V(s.p), q: new THREE.Quaternion().setFromRotationMatrix(m), n, across, t };
      }),
    [kit],
  );
  useFrame(() => {
    const s = cur.current.sutures;
    refs.current.forEach((m, i) => {
      if (!m) return;
      const k = Math.min(1, Math.max(0, (s * poses.length - i - 0.6) / 0.4)) * (1 - Math.min(1, (cur.current.healed ?? 0) * 2));
      m.visible = k > 0.01;
      m.scale.setScalar(ease(k));
    });
    const h = holder.current;
    if (!h) return;
    const f = s * poses.length, i = Math.min(poses.length - 1, Math.floor(f)), k = f - i;
    h.visible = s > 0.001 && s < 0.999;
    if (!h.visible) return;
    const x = poses[i];
    // the handle comes in from the front of the mouth; the wrist turns the needle through (first 60 %), then lets go
    const a = -0.7 + 1.5 * ease(Math.min(1, k / 0.6));
    const y = x.n.clone().addScaledVector(OUT_OF_MOUTH, 0.5).normalize();
    toolQuat(y, x.across, h.quaternion);
    h.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(x.t, a));
    h.position.copy(x.p).addScaledVector(x.n, 0.1 + 0.35 * ease(Math.max(0, (k - 0.6) / 0.4))).addScaledVector(x.across, -0.16 + 0.3 * ease(Math.min(1, k / 0.6)));
  });
  return (
    <group userData={{ seen: 'sutures' }}>
      {poses.map((x, i) => (
        <group key={i} ref={(el) => void (refs.current[i] = el)} position={x.p} quaternion={x.q} visible={false}>
          <Part name="suture.stitch" />
        </group>
      ))}
      <Tool ref={holder} seen="needleholder">
        <Part name="needleholder.body" />
        <Part name="needleholder.needle" />
      </Tool>
    </group>
  );
}

/** Surgical bur: follows the drilling front of the bone window, then crosses the tooth along the section. */
function Bur({ loaded, cur }: { loaded: LoadedKit; cur: Cur }) {
  const { kit, arr } = loaded;
  // the drilling front: removed patch triangles in removal order
  const front = useMemo(() => {
    const pos = arr(kit.bone!.patchPos), at = arr(kit.bone!.patchRemoveAt);
    const pts: { t: number; p: THREE.Vector3 }[] = [];
    for (let k = 0; k < at.length; k += 3) if (at[k] <= 1) pts.push({ t: at[k], p: new THREE.Vector3(pos[3 * k], pos[3 * k + 1], pos[3 * k + 2]) });
    pts.sort((a, b) => a.t - b.t);
    return pts;
  }, [kit, arr]);
  const group = useRef<THREE.Group>(null);
  const spin = useRef<THREE.Group>(null);
  const n = useMemo(() => V(kit.section!.normal), [kit]);
  const sp = useMemo(() => V(kit.section!.point), [kit]);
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
    spin.current?.rotation.set(0, clock.elapsedTime * 20, 0);
  });
  return (
    <Tool ref={group} seen="bur">
      <group ref={spin}>
        <Part name="bur.fissure" />
      </group>
      <Part name="straight.body" />
    </Tool>
  );
}

/** How much of the solution of injection k of n has been given. */
const givenOf = (c: VisualState, k: number, n: number) => (n === 1 ? smooth01(0, 0.5, c.numb) : smooth01(0.42, 0.75, c.needle * n - k));
let ringTex: THREE.Texture | null = null, cloudTex: THREE.Texture | null = null;
function pointTextures() {
  const draw = (f: (x: CanvasRenderingContext2D) => void) => {
    const c = Object.assign(document.createElement('canvas'), { width: 128, height: 128 });
    f(c.getContext('2d')!);
    return new THREE.CanvasTexture(c);
  };
  ringTex ??= draw((x) => {
    x.strokeStyle = '#fff';
    x.lineWidth = 9;
    x.beginPath();
    x.arc(64, 64, 52, 0, 7);
    x.stroke();
  });
  cloudTex ??= draw((x) => {
    const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.75)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 128, 128);
  });
  return { ring: ringTex, cloud: cloudTex };
}

/** Where the injections go (the step that numbs the area): for each one the point where the needle enters (dot; its
 *  number comes from GuideLabels), a dashed way in, and a ring round the place where the solution is given. The solution
 *  fills the ring, and from there the nerves it reaches turn blue. Drawn through bone: the targets lie behind it. */
function InjectionPoints({ loaded: { kit }, nodes, cur }: { loaded: LoadedKit; nodes: Record<string, THREE.Mesh>; cur: Cur }) {
  const { activeGuide } = useAtlas();
  const p = usePlayer();
  const infos = activeGuide?.surgery?.injections;
  const shots = useMemo(() => kit.needles ?? (kit.needle ? [kit.needle] : []), [kit]);
  const made = useMemo(() => {
    const tex = pointTextures();
    const blue = new THREE.Color(SURGERY_COLORS.injection);
    return shots.map((n, k) => {
      const entry = V(n.entry), tip = V(n.tip), info = infos?.[k];
      const flat = (map: THREE.Texture, color: THREE.ColorRepresentation) => new THREE.SpriteMaterial({ map, color, transparent: true, opacity: 0, depthTest: false, depthWrite: false });
      const u = { uTip: { value: tip }, uReach: { value: 0 }, uTop: { value: info?.up ? 99 : tip.y + (tip.y > 1.2 ? 1 : 0.35) } };
      const nerve = new THREE.MeshBasicMaterial({ color: SURGERY_COLORS.numb, transparent: true, opacity: 0.6, depthTest: false, depthWrite: false, forceSinglePass: true });
      nerve.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, u);
        sh.vertexShader = `varying vec3 vAt;\n${sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position;')}`;
        sh.fragmentShader = `varying vec3 vAt;\nuniform vec3 uTip;\nuniform float uReach;\nuniform float uTop;\n${sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n// fading out at the limits of the numb part\ndiffuseColor.a *= (1.0 - smoothstep(uTop - 0.4, uTop, vAt.y)) * (1.0 - smoothstep(uReach - 0.5, uReach, distance(vAt, uTip)));\nif (diffuseColor.a < 0.02) discard;')}`;
      };
      const L = entry.distanceTo(tip), dashes = Math.max(2, Math.round(L / 0.16));
      return {
        entry, tip, u, nerve, info,
        ring: flat(tex.ring, blue), cloud: flat(tex.cloud, SURGERY_COLORS.numb),
        dot: new THREE.MeshBasicMaterial({ color: blue, transparent: true, opacity: 0.74, depthTest: false, depthWrite: false }),
        way: Array.from({ length: dashes }, (_, i) => entry.clone().lerp(tip, (i + 0.5) / dashes)),
        ids: (info?.nerves ?? []).map((x) => `${x}_left`).filter((id) => nodes[id]),
      };
    });
  }, [shots, infos, nodes]);
  useEffect(() => () => made.forEach((m) => [m.ring, m.cloud, m.dot, m.nerve].forEach((x) => x.dispose())), [made]);
  const ball = useMemo(() => new THREE.SphereGeometry(1, 16, 12), []);
  useEffect(() => () => ball.dispose(), [ball]);
  const root = useRef<THREE.Group>(null);
  const here = p.phases.some((x) => x.key === 'needle' && x.to > x.from);
  useFrame(({ clock, camera }) => {
    const c = cur.current;
    root.current?.children.forEach((g, k) => {
      const m = made[k];
      if (!m) return;
      const given = givenOf(c, k, made.length), on = p.shot === null || p.shot === k ? 1 : 0.25;
      const [ring, cloud, dot, way] = g.children;
      const near = Math.min(1, camera.position.distanceTo(m.tip) / 9);
      const beat = 0.5 + 0.5 * Math.sin(clock.elapsedTime * 3.2 + k);
      ring.scale.setScalar(near * (0.62 + (given < 0.02 ? 0.14 * beat : 0)));
      m.ring.opacity = on * (given < 0.02 ? 0.95 : 0.6);
      cloud.scale.setScalar(near * 1.05 * given);
      m.cloud.opacity = 0.8 * on * given;
      dot.scale.setScalar(near * 0.075);
      way.children.forEach((w) => w.scale.setScalar(near * 0.022));
      m.dot.opacity = 0.74 * on;
      // an infiltration works as far as its solution spreads, a block on the whole nerve beyond it
      m.u.uReach.value = (m.info?.reach ?? 1.5) * given + (m.info?.reach ? 0 : 11 * c.numb);
      m.nerve.opacity = 0.6 * on;
    });
  });
  if (!here) return null;
  return (
    <group ref={root}>
      {made.map((m, k) => (
        <group key={k}>
          <sprite position={m.tip} material={m.ring} renderOrder={31} raycast={() => null} />
          <sprite position={m.tip} material={m.cloud} renderOrder={30} raycast={() => null} />
          <mesh position={m.entry} geometry={ball} material={m.dot} renderOrder={31} raycast={() => null} />
          <group>
            {m.way.map((w, i) => (
              <mesh key={i} position={w} geometry={ball} material={m.dot} renderOrder={30} raycast={() => null} />
            ))}
          </group>
          {m.ids.map((id) => (
            <mesh key={id} geometry={nodes[id].geometry} material={m.nerve} renderOrder={29} raycast={() => null} />
          ))}
        </group>
      ))}
    </group>
  );
}

/** Nerve block: the needle advances from the insertion point to the target over the opposite premolars,
 *  stays while the anaesthetic is given, and is withdrawn as the area goes numb. */
function Needle({ needle, cur, slot }: { needle: NonNullable<SurgeryKit['needle']>; cur: Cur; slot?: [number, number] }) {
  const entry = useMemo(() => V(needle.entry), [needle]);
  const tip = useMemo(() => V(needle.tip), [needle]);
  const dir = useMemo(() => tip.clone().sub(entry).normalize(), [entry, tip]);
  const len = useMemo(() => tip.distanceTo(entry), [entry, tip]);
  const group = useRef<THREE.Group>(null);
  // needle (shaft along -y from the tip), then the syringe barrel behind it
  const shaft = useMemo(() => new THREE.CylinderGeometry(0.012, 0.012, len + 0.8, 8).translate(0, -(len + 0.8) / 2, 0), [len]);
  const steel = useMemo(() => new THREE.MeshStandardMaterial({ color: SURGERY_COLORS.steel, metalness: 0.8, roughness: 0.2 }), []);
  const plunger = useRef<THREE.Group>(null);
  useEffect(
    () => () => {
      for (const x of [shaft, steel]) x.dispose();
    },
    [shaft, steel],
  );
  useFrame(() => {
    const c = cur.current;
    const g = group.current;
    if (!g) return;
    let depth: number, given: number; // how deep the needle is; how much of the cartridge is given
    const sm = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
    if (slot) {
      // one of several injections given in turn while `needle` runs 0 → 1: in, held (aspirate, inject), out
      const t = Math.min(1, Math.max(0, c.needle * slot[1] - slot[0]));
      depth = t >= 1 ? 0 : t < 0.4 ? sm(t / 0.4) : t < 0.75 ? 1 : 1 - sm((t - 0.75) / 0.25);
      given = sm((t - 0.42) / 0.33);
      g.visible = depth > 0.001;
    } else {
      g.visible = c.needle > 0.001 && c.numb < 0.999;
      // the tip enters at the insertion point and advances to the target; the anaesthetic is given as the area starts to
      // go numb, then the needle comes back out
      depth = c.needle * (1 - sm((c.numb - 0.5) / 0.5));
      given = sm(c.numb / 0.5);
    }
    if (plunger.current) plunger.current.position.y = -2.7 * given;
    if (!g.visible) return;
    g.position.copy(entry.clone().addScaledVector(dir, len * depth));
    g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  });
  return (
    <Tool ref={group} seen="needle">
      <mesh geometry={shaft} material={steel} raycast={() => null} />
      <group position={[0, -(len + 0.8), 0]} rotation={[Math.PI, 0, 0]} scale={0.7}>
        <Part name="syringe.hub" />
        <Part name="syringe.body" />
        <Part name="syringe.glass" />
        <Part name="syringe.cap" />
        <group ref={plunger}>
          <Part name="syringe.plunger" />
        </group>
      </group>
    </Tool>
  );
}

/** Caldwell-Luc: the (derived, schematic) maxillary sinus — a see-through air space in the planning view, its lining
 *  seen through the window in the surgical view — the window's bony wall, the bur, the root tip and the instrument
 *  that lifts it out along its checked way. */
function Antrum({ loaded, cur }: { loaded: LoadedKit; cur: Cur }) {
  const { kit, arr } = loaded;
  const a = kit.antrum!;
  const geos = useMemo(() => {
    const mk = (p: BinRef, t: BinRef) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(arr(p) as Float32Array, 3));
      g.setIndex(new THREE.BufferAttribute(arr(t) as Uint32Array, 1));
      g.computeVertexNormals();
      return g;
    };
    const soup = (p?: BinRef) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(p ? (arr(p) as Float32Array) : new Float32Array(0), 3));
      g.computeVertexNormals();
      return g;
    };
    return { sinus: mk(a.sinus.pos, a.sinus.tris), wall: mk(a.wall.pos, a.wall.tris), frag: mk(a.fragment.pos, a.fragment.tris), socket: soup(a.socket), roots: soup(a.roots) };
  }, [a, arr]);
  const mats = useMemo(
    () => ({
      air: new THREE.MeshStandardMaterial({ color: SURGERY_COLORS.sinusAir, roughness: 0.4, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.FrontSide }),
      lining: new THREE.MeshStandardMaterial({ color: SURGERY_COLORS.sinusLining, roughness: 0.6, side: THREE.BackSide }),
      wall: new THREE.MeshStandardMaterial({ color: SURGERY_COLORS.boneCut, roughness: 0.8, side: THREE.DoubleSide }),
      frag: new THREE.MeshStandardMaterial({ color: SURGERY_COLORS.rootTip, emissive: SURGERY_COLORS.gutta, emissiveIntensity: 0, roughness: 0.35, side: THREE.DoubleSide }),
      steel: new THREE.MeshStandardMaterial({ color: SURGERY_COLORS.steel, metalness: 0.75, roughness: 0.25 }),
      gold: new THREE.MeshStandardMaterial({ color: SURGERY_COLORS.bur, metalness: 0.6, roughness: 0.35 }),
      // the empty socket of the extracted tooth (looked into), and the neighbours' roots seen through the bone
      socket: new THREE.MeshStandardMaterial({ color: SURGERY_COLORS.socket, roughness: 0.6, side: THREE.DoubleSide, transparent: true, forceSinglePass: true }),
      roots: new THREE.MeshStandardMaterial({ color: SURGERY_COLORS.rootGhost, roughness: 0.5, transparent: true, depthTest: false, depthWrite: false, opacity: 0 }),
      plastic: new THREE.MeshStandardMaterial({ color: SURGERY_COLORS.syringe, roughness: 0.4 }),
    }),
    [],
  );
  useEffect(
    () => () => {
      for (const x of [...Object.values(geos), ...Object.values(mats)]) x.dispose();
    },
    [geos, mats],
  );
  const W = useMemo(() => ({ c: V(a.window.centre), n: V(a.window.normal), u: V(a.window.u), v: V(a.window.v) }), [a]);
  const restP = useMemo(() => V(a.fragment.rest), [a]);
  const restQ = useMemo(() => new THREE.Quaternion(...a.fragment.quat), [a]);
  const behind = useMemo(() => V(a.fragment.behind), [a]);
  const via = useMemo(() => V(a.fragment.via ?? a.fragment.rest), [a]);
  const out = useMemo(() => V(a.fragment.out), [a]);
  const air = useRef<THREE.Mesh>(null);
  const lining = useRef<THREE.Mesh>(null);
  const wall = useRef<THREE.Mesh>(null);
  const frag = useRef<THREE.Mesh>(null);
  const bur = useRef<THREE.Group>(null);
  const socket = useRef<THREE.Mesh>(null);
  const roots = useRef<THREE.Mesh>(null);
  const elev = useRef<THREE.Group>(null);
  const retr = useRef<THREE.Group>(null);
  const spin = useRef<THREE.Group>(null);
  const suc = useRef<THREE.Group>(null);
  const T = a.tools;
  const Y = useMemo(() => new THREE.Vector3(0, 1, 0), []);
  const curette = useRef<THREE.Group>(null);
  const sm = (e0: number, e1: number, x: number) => {
    const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  };
  // the same way as the kit checked (tools/surgery/antrum.ts retrievePos)
  const fragPos = (t: number) =>
    t <= 0.35 ? restP.clone().lerp(via, sm(0, 0.35, t)) : t <= 0.7 ? via.clone().lerp(behind, sm(0.35, 0.7, t)) : behind.clone().lerp(out, sm(0.7, 1, t));
  useFrame(({ clock }) => {
    const c = cur.current;
    const xr = insideOf(c), r = c.retrieve ?? 0;
    if (air.current) {
      air.current.visible = xr > 0.01;
      mats.air.opacity = 0.32 * xr;
    }
    // the lining is seen only through the window (the solid bone hides it everywhere else)
    if (lining.current) lining.current.visible = c.solid > 0.5 && c.bone > 0.001;
    if (wall.current) wall.current.visible = c.solid > 0.5 && c.bone > 0.97 && c.flap > 0.01;
    if (frag.current) {
      const f = frag.current;
      // out of the wound before it is closed (put away as the flap comes down)
      f.visible = r < 0.999 || c.flap > 0.999;
      f.position.copy(fragPos(r));
      f.quaternion.copy(restQ);
      // in the planning view (see-through bone) it glows, drawn over the see-through sinus, so the small tip is found
      mats.frag.emissiveIntensity = 1.2 * xr;
      // (drawn last — after every see-through layer — and without the depth test while the bone is see-through)
      const onTop = xr > 0.5;
      if (mats.frag.depthTest === onTop || mats.frag.transparent !== onTop) {
        mats.frag.depthTest = !onTop;
        mats.frag.transparent = onTop;
        mats.frag.needsUpdate = true;
      }
    }
    if (bur.current) {
      const g = bur.current;
      const drilling = c.bone > 0.001 && c.bone < 0.999;
      g.visible = drilling;
      if (drilling) {
        // round bur on the drilling front: a widening spiral from the centre to the window's edge
        const th = clock.elapsedTime * 7;
        const rho = c.bone;
        const p = W.c.clone().addScaledVector(W.u, a.window.a * rho * Math.cos(th)).addScaledVector(W.v, a.window.b * rho * Math.sin(th)).addScaledVector(W.n, -0.02);
        g.position.copy(p);
        g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), W.n.clone().add(new THREE.Vector3(0, -0.5, 0)).normalize());
        spin.current?.rotation.set(0, clock.elapsedTime * 20, 0);
      }
    }
    // the socket: as solid as the rest in the surgical view; in the planning view clearly seen where the tip came from
    if (socket.current) {
      const o = Math.max(GHOST + (1 - GHOST) * solidity(c), 0.8 * xr);
      setOpacity(mats.socket, o);
      socket.current.visible = o > 0.01;
    }
    // the neighbours' roots through the bone: in the planning view (their tips reach up to the sinus floor) and while
    // the window is cut (it keeps clear of them); gone once the root tip is out
    if (roots.current) {
      const o = Math.max(0.55 * xr, 0.42 * Math.min(1, c.bone * 4) * (1 - r) * (c.flap > 0.999 ? 1 : 0));
      mats.roots.opacity = o;
      roots.current.visible = o > 0.01;
    }
    if (T && elev.current) {
      // raising the flap (not when it is laid back at the end)
      const g = elev.current;
      const raising = c.flap > 0.001 && c.flap < 0.97 && r < 0.5;
      g.visible = raising;
      if (raising) {
        const x = c.flap * 10, k = Math.min(9, Math.floor(x)), f = x - k;
        g.position.copy(V(T.elevator[k].p).lerp(V(T.elevator[k + 1].p), f));
        // blade flat on the bone under the flap (its hollow side to the bone), handle down out of the mouth
        const n = V(T.elevator[k].n), d = V(T.elevator[k].d ?? [0, -1, 0]);
        g.quaternion.copy(toolQuat(d.addScaledVector(n, 0.38), n.negate()));
      }
    }
    if (T && retr.current) {
      // holding the raised flap until it is laid back
      const g = retr.current;
      const holding = c.flap > 0.999 && c.sutures < 0.001;
      g.visible = holding;
      if (holding) {
        // the blade holds the flap up against the cheek; its handle leaves from the back end, out through the corner of
        // the mouth (clear of the window)
        const n = V(T.retractor.n), fwd = V(T.retractor.along);
        if (fwd.z > 0) fwd.negate();
        fwd.addScaledVector(n, -fwd.dot(n)).normalize();
        g.position.copy(V(T.retractor.p));
        g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(fwd, new THREE.Vector3().crossVectors(n, fwd), n));
      }
    }
    if (suc.current) {
      // suction at the window's lower edge while the tip is lifted out (the bur brings its own saline)
      const g = suc.current;
      const working = r > 0.001 && r < 0.999;
      g.visible = working;
      if (working) {
        g.position.copy(W.c.clone().addScaledVector(W.v, -a.window.b * 0.75).addScaledVector(W.u, -a.window.a * 0.55).addScaledVector(W.n, 0.01));
        g.quaternion.setFromUnitVectors(Y, W.n.clone().addScaledVector(W.v, -0.7).addScaledVector(W.u, -0.4).normalize());
      }
    }
    if (curette.current) {
      const g = curette.current;
      // in the tip's way out, and holding it once out (until the flap is closed)
      const working = r > 0.001 && (r < 0.999 || c.flap > 0.999);
      g.visible = working;
      if (working) {
        const p = fragPos(r);
        g.position.copy(p);
        // the shaft leaves through the window towards the operator
        const dir = W.c.clone().addScaledVector(W.n, 2.0).sub(p).normalize();
        g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      }
    }
  });
  return (
    <group userData={{ seen: 'sinus' }}>
      <mesh ref={air} geometry={geos.sinus} material={mats.air} raycast={() => null} renderOrder={2} />
      <mesh ref={lining} geometry={geos.sinus} material={mats.lining} raycast={() => null} userData={{ seen: 'sinus' }} />
      <mesh ref={wall} geometry={geos.wall} material={mats.wall} raycast={() => null} userData={{ seen: 'wall' }} />
      <mesh ref={frag} geometry={geos.frag} material={mats.frag} raycast={() => null} renderOrder={10} userData={{ seen: 'fragment' }} />
      <Tool ref={bur} seen="bur">
        <group ref={spin}>
          <Part name="bur.round" />
        </group>
        <Part name="straight.body" />
      </Tool>
      <mesh ref={socket} geometry={geos.socket} material={mats.socket} raycast={() => null} userData={{ seen: 'socket' }} />
      <mesh ref={roots} geometry={geos.roots} material={mats.roots} raycast={() => null} renderOrder={9} userData={{ seen: 'roots' }} />
      <Tool ref={elev} seen="elevator">
        <Part name="molt.body" />
      </Tool>
      <Tool ref={retr} seen="retractor">
        <Part name="retractor.body" />
      </Tool>
      <Tool ref={suc} seen="suction">
        <Part name="suction.body" />
        <Part name="suction.hose" />
      </Tool>
      <Tool ref={curette} seen="curette">
        <Part name="curette.body" />
      </Tool>
    </group>
  );
}

const smooth01 = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

/** Dental implant: the planned implant (blue, see-through bone), the drills one after the other in the handpiece with
 *  the bed they leave (walls and floor), the implant screwed in on its driver, the healing cap, the crown; and the
 *  elevator and retractor that handle the flap. Movements: drillCycle/bedAt/fixtureAt (src/surgery/motion.ts). */
type FlapTools = { elevator: { p: Vec3; n: Vec3; d: Vec3 }[]; retractor: { p: Vec3; n: Vec3; along: Vec3; up?: boolean } };
/** The periosteal elevator under the flap while it is lifted, and the retractor that holds it up. */
function flapTools(c: VisualState, im: FlapTools, elev: THREE.Group | null, retr: THREE.Group | null, lifting: boolean) {
  if (elev) {
    elev.visible = c.flap > 0.001 && c.flap < 0.97 && lifting;
    if (elev.visible) {
      const x = c.flap * 10, k = Math.min(9, Math.floor(x)), t = x - k;
      const n = V(im.elevator[k].n), d = V(im.elevator[k].d);
      elev.position.copy(V(im.elevator[k].p).lerp(V(im.elevator[k + 1].p), t));
      elev.quaternion.copy(toolQuat(d.addScaledVector(n, 0.45), n.negate()));
    }
  }
  if (retr) {
    retr.visible = c.flap > 0.999 && player.see < 0.5; // (looking through: it would stand in front of the nerve)
    if (retr.visible) {
      const n = V(im.retractor.n), fwd = V(im.retractor.along);
      if (!im.retractor.up && fwd.z < 0) fwd.negate();
      fwd.addScaledVector(n, -fwd.dot(n)).normalize();
      retr.position.copy(V(im.retractor.p));
      retr.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(fwd, new THREE.Vector3().crossVectors(n, fwd), n));
    }
  }
}

/** Radius of the round opening the healing cap leaves in the gum. */
const GUM_RING = 0.25;

function ImplantParts({ loaded, cur }: { loaded: LoadedKit; cur: Cur }) {
  const { kit, arr } = loaded;
  const im = kit.implant!;
  const K = im.rims[0].length;
  const f = useMemo(() => {
    const top = V(im.top), dir = V(im.dir).normalize(), u = V(im.u), w = new THREE.Vector3().crossVectors(dir, u).normalize();
    return { top, dir, u, w, q: toolQuat(dir, V(im.out)) };
  }, [im]);
  // the bed: for each of the two open widths a wall from the ridge's surface down, and a pointed floor
  const geos = useMemo(() => {
    const bed = () => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * (3 * K + 1)), 3));
      const ix: number[] = [];
      for (let k = 0; k < K; k++) {
        const n = (k + 1) % K;
        ix.push(k, K + k, n, n, K + k, K + n, 2 * K + k, 3 * K, 2 * K + n);
      }
      g.setIndex(ix);
      return g;
    };
    const crown = new THREE.BufferGeometry();
    crown.setAttribute('position', new THREE.BufferAttribute(im.crown ? (arr(im.crown.pos) as Float32Array) : new Float32Array(0), 3));
    if (im.crown) crown.setIndex(new THREE.BufferAttribute(arr(im.crown.tris) as Uint32Array, 1));
    crown.computeVertexNormals();
    return { a: bed(), b: bed(), crown };
  }, [im, arr, K]);
  const mats = useMemo(
    () => ({
      wall: new THREE.MeshStandardMaterial({ color: SURGERY_COLORS.boneCut, roughness: 0.85, side: THREE.DoubleSide, forceSinglePass: true }),
      plan: new THREE.MeshStandardMaterial({ color: SURGERY_COLORS.implantPlan, roughness: 0.4, metalness: 0.1 }),
      crown: new THREE.MeshStandardMaterial({ color: SURGERY_COLORS.toothEnamel, roughness: 0.28, side: THREE.DoubleSide, forceSinglePass: true }),
      tip: new THREE.MeshStandardMaterial({ color: SURGERY_COLORS.steel, metalness: 0.8, roughness: 0.3 }),
      screw: new THREE.MeshStandardMaterial({ color: SURGERY_COLORS.steel, metalness: 0.25, roughness: 0.45 }),
      slot: new THREE.MeshStandardMaterial({ color: SURGERY_COLORS.steelDark, metalness: 0.2, roughness: 0.7 }),
      collar: new THREE.MeshStandardMaterial({ color: SURGERY_COLORS.mucosaUnder, roughness: 0.6, side: THREE.DoubleSide, forceSinglePass: true }),
    }),
    [],
  );
  useEffect(
    () => () => {
      for (const x of [...Object.values(geos), ...Object.values(mats)]) x.dispose();
    },
    [geos, mats],
  );
  const bedA = useRef<THREE.Mesh>(null), bedB = useRef<THREE.Mesh>(null), crown = useRef<THREE.Group>(null), collar = useRef<THREE.Mesh>(null);
  const plan = useRef<THREE.Group>(null), fix = useRef<THREE.Group>(null), cap = useRef<THREE.Group>(null);
  const drill = useRef<THREE.Group>(null), spin = useRef<THREE.Group>(null), driver = useRef<THREE.Group>(null), hex = useRef<THREE.Group>(null);
  const bits = useRef<(THREE.Group | null)[]>([]);
  const elev = useRef<THREE.Group>(null), retr = useRef<THREE.Group>(null);
  const last = useRef('');
  const bedC = useMemo(() => ({ bone: new THREE.Color(SURGERY_COLORS.boneCut), plan: new THREE.Color(SURGERY_COLORS.implantPlan) }), []);
  const shape = (g: THREE.BufferGeometry, k: number, depth: number) => {
    const p = g.getAttribute('position') as THREE.BufferAttribute, r = im.drills[k], v = new THREE.Vector3();
    const L = depth * im.length;
    for (let i = 0; i < K; i++) {
      const a = (i / K) * 2 * Math.PI, c = Math.cos(a) * r, s = Math.sin(a) * r;
      const at = (j: number, y: number) => p.setXYZ(j, ...v.copy(f.top).addScaledVector(f.u, c).addScaledVector(f.w, s).addScaledVector(f.dir, y).toArray());
      at(i, im.rims[k][i]);
      // (through into the sinus: no floor any more, and walls only as high as the bone)
      const thru = !!im.wall && L >= im.wall * im.length, y = thru ? -im.wall! * im.length : -L;
      at(K + i, Math.min(im.rims[k][i], y));
      if (thru) p.setXYZ(2 * K + i, ...v.copy(f.top).addScaledVector(f.dir, y).toArray());
      else at(2 * K + i, Math.min(im.rims[k][i], y));
    }
    p.setXYZ(3 * K, ...v.copy(f.top).addScaledVector(f.dir, im.wall && L >= im.wall * im.length ? -im.wall * im.length : -L - 0.05).toArray());
    p.needsUpdate = true;
    g.computeVertexNormals();
    g.computeBoundingSphere();
  };
  useFrame(({ clock }) => {
    const c = cur.current;
    const bed = bedAt(im.drills, c), fx = c.fixture ?? 0, cp = c.cap ?? 0, cr = c.crown ?? 0;
    const solid = solidity(c);
    const key = JSON.stringify(bed.holes);
    if (key !== last.current) {
      last.current = key;
      bed.holes.forEach((h, i) => shape(i ? geos.b : geos.a, h.k, h.depth));
    }
    // (looking through the bone: the bed stays faintly visible round the drill)
    setOpacity(mats.wall, Math.max(0.45, solid));
    mats.wall.color.copy(bedC.bone).lerp(bedC.plan, 0.8 * player.see);
    if (bedA.current) bedA.current.visible = bed.holes.length > 0 && c.solid > 0.3;
    if (bedB.current) bedB.current.visible = bed.holes.length > 1 && c.solid > 0.3;
    if (plan.current) plan.current.visible = (c.xray ?? 0) > 0.02 && fx <= 0 && c.solid < 0.5;
    if (drill.current) {
      drill.current.visible = !!bed.tool;
      if (bed.tool) {
        const k = bed.tool.k;
        bits.current.forEach((b, i) => b && (b.visible = i === k));
        drill.current.position.copy(f.top).addScaledVector(f.dir, -bed.tool.tip * im.length);
        if (spin.current) spin.current.rotation.y = -clock.elapsedTime * 14;
      }
    }
    if (fix.current) {
      fix.current.visible = fx > 0.001;
      const p = fixtureAt(fx, im.length);
      fix.current.position.copy(f.top).addScaledVector(f.dir, -im.length + p.up);
      fix.current.quaternion.copy(f.q).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.turn));
      if (driver.current) {
        // the driver sits in the implant's hexagon, lets go at the end and leaves
        const off = smooth01(0.93, 1, fx) * 0.8;
        driver.current.visible = fx > 0.001 && fx < 0.999;
        driver.current.position.copy(f.top).addScaledVector(f.dir, p.up - 0.2 + off);
        hex.current?.rotation.set(0, p.turn, 0);
      }
    }
    if (cap.current) {
      // on: comes down and is turned in; off again before the crown
      const off = smooth01(0, 0.4, cr), on = smooth01(0.05, 1, cp);
      const up = cr > 0 ? off * 1.3 : (1 - on) * 1.3;
      cap.current.visible = cp > 0.001 && cr < 0.4;
      cap.current.position.copy(f.top).addScaledVector(f.dir, up);
      cap.current.quaternion.copy(f.q).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), up * 14));
    }
    if (crown.current) {
      const up = (1 - smooth01(0.42, 1, cr)) * 1.4;
      crown.current.visible = cr > 0.42;
      crown.current.position.copy(f.dir).multiplyScalar(up);
      setOpacity(mats.crown, 1 - 0.55 * player.see);
    }
    if (collar.current) {
      collar.current.visible = !im.wall && (c.cap ?? 0) > 0.5 && c.flap < 0.02;
      setOpacity(mats.collar, solid);
    }
    flapTools(c, im, elev.current, retr.current, !(c.drill ?? 0));
  });
  const BITS = ['drill.a', 'drill.b', 'drill.c', 'drill.d'];
  return (
    <group>
      <mesh ref={bedA} geometry={geos.a} material={mats.wall} raycast={() => null} userData={{ seen: 'bed' }} />
      <mesh ref={bedB} geometry={geos.b} material={mats.wall} raycast={() => null} userData={{ seen: 'bed' }} />
      <group ref={plan} position={f.top.clone().addScaledVector(f.dir, -im.length)} quaternion={f.q} visible={false} userData={{ seen: 'implant' }}>
        <Part name="implant.body" tint={mats.plan} />
      </group>
      <group ref={fix} visible={false} userData={{ seen: 'implant' }}>
        <Part name="implant.body" />
      </group>
      <group ref={cap} visible={false} userData={{ seen: 'cap' }}>
        {im.wall ? (
          <group>
            <mesh position={[0, 0.01, 0]} material={mats.screw} raycast={() => null}>
              <cylinderGeometry args={[0.2, 0.215, 0.05, 40]} />
            </mesh>
            <mesh position={[0, 0.0355, 0]} material={mats.slot} raycast={() => null}>
              <cylinderGeometry args={[0.07, 0.07, 0.002, 6]} />
            </mesh>
          </group>
        ) : (
          <Part name="healingcap.body" />
        )}
      </group>
      <group ref={crown} visible={false} userData={{ seen: 'crown' }}>
        <mesh geometry={geos.crown} material={mats.crown} raycast={() => null} />
        {/* the abutment: the piece between implant and crown */}
        <mesh position={f.top.clone().addScaledVector(f.dir, 0.2)} quaternion={f.q} material={mats.tip} raycast={() => null} userData={{ seen: 'abutment' }}>
          <cylinderGeometry args={[0.13, 0.2, 0.4, 32]} />
        </mesh>
      </group>
      {/* the healed edge of the gum where the cap stood */}
      <mesh ref={collar} position={f.top.clone().addScaledVector(f.dir, 0.1)} quaternion={f.q} material={mats.collar} visible={false} raycast={() => null}>
        <cylinderGeometry args={[GUM_RING, GUM_RING, 0.2, 48, 1, true]} />
      </mesh>
      <Tool ref={drill} seen="drill">
        <group quaternion={f.q}>
          <group ref={spin}>
            {BITS.map((b, i) => (
              <group key={b} ref={(el) => void (bits.current[i] = el)} visible={false}>
                <Part name={b} />
                {/* its point: cuts a little deeper than the last mark */}
                <mesh rotation={[Math.PI, 0, 0]} position={[0, -0.024, 0]} material={mats.screw} raycast={() => null}>
                  <coneGeometry args={[im.drills[i] * 0.8, 0.05, 24, 1, true]} />
                </mesh>
              </group>
            ))}
          </group>
          <group position={[0, 1.6, 0]}>
            <Part name="highspeed.body" ghost />
          </group>
        </group>
      </Tool>
      <Tool ref={driver} seen="driver">
        <group quaternion={f.q}>
          <group ref={hex}>
            <Part name="implantdriver.body" />
          </group>
          <group position={[0, 1.6, 0]}>
            <Part name="highspeed.body" ghost />
          </group>
        </group>
      </Tool>
      <Tool ref={elev} seen="elevator">
        <Part name="molt.body" />
      </Tool>
      <Tool ref={retr} seen="retractor">
        <Part name="retractor.body" />
      </Tool>
    </group>
  );
}

/** Sinus lift: the lining (the sinus surface, raised off the floor as `lift` goes on), the bare bone behind it, the wall of the
 *  window, the graft grains in the order they are packed, the collagen membrane, and the instruments of these steps. */
function LiftParts({ loaded, cur }: { loaded: LoadedKit; cur: Cur }) {
  const { kit, arr } = loaded;
  const L = kit.lift!;
  const f = useMemo(() => {
    const w = L.window, g = arr(L.grains) as Float32Array;
    return {
      c: V(w.centre), n: V(w.normal), u: V(w.u), v: V(w.v),
      base: arr(L.sinus.pos) as Float32Array, rise: arr(L.sinus.rise) as Float32Array, delay: arr(L.sinus.delay) as Float32Array,
      grains: g, front: arr(L.front) as Uint32Array, N: g.length / 4, way: new THREE.CatmullRomCurve3(L.way.map(V), false, 'centripetal'),
    };
  }, [L, arr]);
  const geos = useMemo(() => {
    const mk = (p: Float32Array, t: BinRef) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(p, 3));
      g.setIndex(new THREE.BufferAttribute(arr(t) as Uint32Array, 1));
      g.computeVertexNormals();
      return g;
    };
    const lining = mk(f.base.slice(), L.sinus.tris);
    // the part that is raised: the same surface, drawn on its own when looking through the bone
    const tent = new THREE.BufferGeometry(), all = arr(L.sinus.tris) as Uint32Array, some: number[] = [];
    for (let k = 0; k < all.length; k += 3) if (f.rise[all[k]] > 0.02 && f.rise[all[k + 1]] > 0.02 && f.rise[all[k + 2]] > 0.02) some.push(all[k], all[k + 1], all[k + 2]);
    tent.setAttribute('position', lining.getAttribute('position'));
    tent.setAttribute('normal', lining.getAttribute('normal'));
    // its edge fades out where the lining meets the part that stayed on the bone
    const fade = new Float32Array(4 * f.rise.length).fill(1);
    f.rise.forEach((r, k) => (fade[4 * k + 3] = smooth01(0.02, 0.22, r)));
    tent.setAttribute('color', new THREE.BufferAttribute(fade, 4));
    tent.setIndex(some);
    const floor = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(L.floorLine.map(V)), 80, 0.008, 6);
    return { lining, tent, floor, bare: mk(f.base, L.sinus.tris), wall: mk(arr(L.wall.pos) as Float32Array, L.wall.tris), cover: mk(arr(L.cover.pos) as Float32Array, L.cover.tris), grain: new THREE.IcosahedronGeometry(1, 0) };
  }, [L, arr, f]);
  const mats = useMemo(
    () => ({
      lining: new THREE.MeshStandardMaterial({ color: SURGERY_COLORS.sinusLining, roughness: 0.45, side: THREE.DoubleSide, forceSinglePass: true }),
      tent: new THREE.MeshStandardMaterial({ vertexColors: true, color: SURGERY_COLORS.sinusLining, roughness: 0.5, side: THREE.DoubleSide, forceSinglePass: true, transparent: true, depthWrite: false }),
      bare: new THREE.MeshStandardMaterial({ color: SURGERY_COLORS.boneCut, roughness: 0.85, side: THREE.BackSide, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 }),
      floor: new THREE.MeshBasicMaterial({ color: SURGERY_COLORS.measure, transparent: true, opacity: 0, depthTest: false, depthWrite: false }),
      wall: new THREE.MeshStandardMaterial({ color: SURGERY_COLORS.boneCut, roughness: 0.8, side: THREE.DoubleSide }),
      steel: new THREE.MeshStandardMaterial({ color: SURGERY_COLORS.steel, metalness: 0.7, roughness: 0.3 }),
      graft: new THREE.MeshStandardMaterial({ color: SURGERY_COLORS.graft, roughness: 0.9, flatShading: true }),
      cover: new THREE.MeshStandardMaterial({ color: SURGERY_COLORS.collagen, emissive: SURGERY_COLORS.collagen, emissiveIntensity: 0.22, roughness: 0.95, side: THREE.DoubleSide, forceSinglePass: true, transparent: true }),
    }),
    [],
  );
  useEffect(
    () => () => {
      for (const x of [...Object.values(geos), ...Object.values(mats)]) x.dispose();
    },
    [geos, mats],
  );
  const tint = useMemo(() => ({ lining: new THREE.Color(SURGERY_COLORS.sinusLining), air: new THREE.Color(SURGERY_COLORS.sinusAir), graft: new THREE.Color(SURGERY_COLORS.graft), bone: new THREE.Color(SURGERY_COLORS.bone) }), []);
  const tent = useRef<THREE.Mesh>(null), lining = useRef<THREE.Mesh>(null), bare = useRef<THREE.Mesh>(null), wall = useRef<THREE.Mesh>(null), cover = useRef<THREE.Mesh>(null), grains = useRef<THREE.InstancedMesh>(null);
  const bur = useRef<THREE.Group>(null), spin = useRef<THREE.Group>(null), raiser = useRef<THREE.Group>(null), plugger = useRef<THREE.Group>(null);
  const last = useRef({ lift: 0, graft: -1 });
  const floor = useRef<THREE.Mesh>(null);
  const Y = useMemo(() => new THREE.Vector3(0, 1, 0), []);
  /** an angled instrument working through the window: tip at p, neck out through the middle of the oval, handle to the front */
  const through = (g: THREE.Group, p: THREE.Vector3) => {
    g.position.copy(p);
    const y = f.c.clone().addScaledVector(f.n, 0.15).sub(p).normalize(), z = f.u.clone().addScaledVector(f.v, -0.35);
    z.addScaledVector(y, -z.dot(y)).normalize();
    g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(y, z), y, z));
  };
  useFrame(({ clock }) => {
    const c = cur.current, time = clock.elapsedTime;
    const up = c.lift ?? 0, gr = c.graft ?? 0, cv = c.cover ?? 0, see = Math.max(insideOf(c), 1 - c.solid), open = c.bone > 0.001;
    if (lining.current) {
      if (Math.abs(up - last.current.lift) > 1e-4) {
        last.current.lift = up;
        const p = geos.lining.getAttribute('position') as THREE.BufferAttribute, a = p.array as Float32Array;
        for (let k = 0; k < f.rise.length; k++) if (f.rise[k] > 0) a[3 * k + 1] = f.base[3 * k + 1] + f.rise[k] * liftAt(f.delay[k], up);
        p.needsUpdate = true;
        geos.lining.computeVertexNormals();
      }
      lining.current.visible = see > 0.02 || open;
      setOpacity(mats.lining, 1 - 0.72 * see);
      mats.lining.depthWrite = see < 0.02;
      mats.lining.color.copy(tint.lining).lerp(tint.air, see);
    }
    if (tent.current) {
      tent.current.visible = up > 0.001 && see > 0.02;
      mats.tent.opacity = 0.6 * see * smooth01(0, 0.1, up);
    }
    if (floor.current) {
      mats.floor.opacity = 0.9 * (c.healed ? 0 : c.solid < 0.5 ? (c.xray ?? 0) : player.see);
      floor.current.visible = mats.floor.opacity > 0.01;
    }
    if (bare.current) bare.current.visible = c.solid > 0.5 && see < 0.5 && c.bone > 0.5 && up > 0.001;
    if (wall.current) wall.current.visible = c.solid > 0.5 && c.bone > 0.97 && c.flap > 0.01 && see < 0.5;
    if (grains.current) {
      const m = grains.current;
      m.visible = gr > 0.001;
      const h = c.healed ?? 0, open = 1 - Math.max(h, (c.fixture ?? 0) > 0.001 ? see : 0), key = gr + 10 * h + 100 * open;
      if (Math.abs(key - last.current.graft) > 1e-4) {
        last.current.graft = key;
        const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
        for (let k = 0; k < f.N; k++) {
          // each grain comes in from the window when its turn has come
          // (between two steps none stays on its way)
          const t = Math.abs(gr - 0.5) < 1e-3 ? +(k / f.N < 0.5) : smooth01(k / f.N - 0.03, k / f.N, gr * 1.03 - 0.0301 + (gr >= 1 ? 0.01 : 0));
          const p = new THREE.Vector3(f.grains[4 * k], f.grains[4 * k + 1], f.grains[4 * k + 2]);
          if (t < 1) p.lerp(f.c, 1 - t);
          q.setFromEuler(e.set(k * 1.7, k * 2.3, k));
          m.setMatrixAt(k, M.compose(p, q, new THREE.Vector3(1, 0.8, 1.15).multiplyScalar(t <= 0 ? 0 : f.grains[4 * k + 3] * (1 + 0.6 * h) * (f.front[k] ? open : 1))));
        }
        m.instanceMatrix.needsUpdate = true;
      }
      mats.graft.color.copy(tint.graft).lerp(tint.bone, c.healed ?? 0);
    }
    if (cover.current) {
      cover.current.visible = cv > 0.001 && (c.healed ?? 0) < 0.5 && see < 0.5;
      cover.current.position.copy(f.n).multiplyScalar(0.9 * (1 - smooth01(0, 0.85, cv)));
      mats.cover.opacity = smooth01(0, 0.25, cv);
    }
    if (bur.current) {
      const g = bur.current;
      g.visible = c.bone > 0.001 && c.bone < 0.999;
      if (g.visible) {
        const th = time * 7;
        g.position.copy(f.c).addScaledVector(f.u, L.window.a * c.bone * Math.cos(th)).addScaledVector(f.v, L.window.b * c.bone * Math.sin(th)).addScaledVector(f.n, -0.02);
        // (held from the front, so that the window stays in sight)
        g.quaternion.setFromUnitVectors(Y, f.n.clone().multiplyScalar(0.7).add(f.u).addScaledVector(f.v, -0.3).normalize());
        spin.current?.rotation.set(0, time * 20, 0);
      }
    }
    if (raiser.current) {
      const g = raiser.current;
      g.visible = up > 0.001 && up < 0.999;
      if (g.visible) through(g, f.way.getPointAt(smooth01(0, 0.96, up)));
    }
    if (plugger.current) {
      const g = plugger.current, going = (gr > 0.001 && gr < 0.499) || (gr > 0.501 && gr < 0.999);
      g.visible = going;
      if (going) {
        const k = Math.min(f.N - 1, Math.max(0, Math.round(gr * f.N) - 20));
        const p = new THREE.Vector3(f.grains[4 * k], f.grains[4 * k + 1], f.grains[4 * k + 2]);
        through(g, f.c.clone().lerp(p, 0.5 + 0.4 * Math.sin(time * 5)));
      }
    }
  });
  return (
    <group>
      <mesh ref={bare} geometry={geos.bare} material={mats.bare} raycast={() => null} userData={{ seen: 'lining' }} />
      <mesh ref={lining} geometry={geos.lining} material={mats.lining} raycast={() => null} renderOrder={2} userData={{ seen: 'lining' }} />
      <mesh ref={tent} geometry={geos.tent} material={mats.tent} raycast={() => null} renderOrder={3} userData={{ seen: 'lining' }} />
      <mesh ref={floor} geometry={geos.floor} material={mats.floor} raycast={() => null} renderOrder={11} />
      <mesh ref={wall} geometry={geos.wall} material={mats.wall} raycast={() => null} userData={{ seen: 'window' }} />
      <instancedMesh ref={grains} args={[geos.grain, mats.graft, f.N]} frustumCulled={false} raycast={() => null} userData={{ seen: 'graft' }} />
      <mesh ref={cover} geometry={geos.cover} material={mats.cover} raycast={() => null} userData={{ seen: 'cover' }} />
      <Tool ref={bur} seen="bur">
        <group ref={spin}>
          <Part name="bur.round" />
        </group>
        <Part name="straight.body" />
      </Tool>
      <Tool ref={raiser} seen="raiser">
        <group scale={1.35}>
          <Part name="microplugger.body" />
          <mesh scale={[0.085, 0.022, 0.12]} material={mats.steel} raycast={() => null}>
            <sphereGeometry args={[1, 24, 12]} />
          </mesh>
        </group>
      </Tool>
      <Tool ref={plugger} seen="plugger">
        <Part name="microplugger.body" />
      </Tool>
    </group>
  );
}

/** Root-end surgery: the tooth (cut across near its tip), the old root filling in its canal, the inflamed tissue, the hollow
 *  in the bone behind the round window, the root-end cavity and its cement, and the instruments of each step. */
function ApicalParts({ loaded, geometry, cur, color }: { loaded: LoadedKit; geometry: THREE.BufferGeometry; cur: Cur; color: string }) {
  const { kit, arr } = loaded;
  const ap = kit.apical!;
  const f = useMemo(() => {
    const w = ap.window, c = ap.cut;
    return {
      W: V(w.centre), D: V(w.dir), E1: V(w.u), E2: V(w.v),
      P: V(c.centre), N: V(c.normal), Q: V(c.q), U: V(c.u), into: V(ap.cavity.dir), apex: V(ap.lesion.centre),
    };
  }, [ap]);
  const K = ap.cut.outline.length, ROWS = 12;
  const geos = useMemo(() => {
    const mesh = (pos: number[], ix: number[]) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
      g.setIndex(ix);
      g.computeVertexNormals();
      return g;
    };
    const { P, Q, U, N, into } = f;
    const R = ap.cavity.radius;
    const on = (r: number, a: number, y = 0) => P.clone().addScaledVector(Q, r * Math.cos(a)).addScaledVector(U, r * Math.sin(a)).addScaledVector(N, y);
    // the cut face: from the root's outline to the canal's edge
    const face = (() => {
      const p: number[] = [], ix: number[] = [];
      for (let k = 0; k < K; k++) {
        const a = (k / K) * 2 * Math.PI;
        p.push(...on(0.975 * ap.cut.outline[k], a).toArray(), ...on(R, a).toArray());
        const n = (k + 1) % K;
        ix.push(2 * k, 2 * n, 2 * k + 1, 2 * k + 1, 2 * n, 2 * n + 1);
      }
      return mesh(p, ix);
    })();
    const disc = (r: number, y: number) => {
      const p = [...on(0, 0, y).toArray()], ix: number[] = [];
      for (let k = 0; k < 32; k++) {
        p.push(...on(r, (k / 32) * 2 * Math.PI, y).toArray());
        ix.push(0, 1 + k, 1 + ((k + 1) % 32));
      }
      return mesh(p, ix);
    };
    // the cavity: unit depth along its own axis (scaled as it gets deeper)
    const tube = new THREE.CylinderGeometry(R, R, 1, 28, 1, true).translate(0, 0.5, 0);
    const plug = new THREE.CylinderGeometry(R * 1.03, R * 1.03, 1, 28, 1).translate(0, 0.5, 0);
    const gutta = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ap.canal.map(V)), 60, 0.034, 10, false);
    const lesion = new THREE.BufferGeometry();
    {
      const c = V(ap.lesion.centre), a = (arr(ap.lesion.pos) as Float32Array).slice();
      for (let k = 0; k < a.length; k++) a[k] -= c.getComponent(k % 3);
      lesion.setAttribute('position', new THREE.BufferAttribute(a, 3));
      lesion.computeVertexNormals();
      // (unindexed triangles: smooth by sharing normals of equal points)
      const n = lesion.getAttribute('normal') as THREE.BufferAttribute, sum = new Map<string, THREE.Vector3>(), key = (k: number) => [0, 1, 2].map((x) => a[3 * k + x].toFixed(3)).join();
      for (let k = 0; k < n.count; k++) sum.set(key(k), (sum.get(key(k)) ?? new THREE.Vector3()).add(new THREE.Vector3().fromBufferAttribute(n, k)));
      for (let k = 0; k < n.count; k++) n.setXYZ(k, ...sum.get(key(k))!.clone().normalize().toArray());
    }
    const bowl = mesh(Array(3 * K * (ROWS + 1)).fill(0), Array.from({ length: ROWS * K }, (_, i) => {
      const y = Math.floor(i / K), k = i % K, n = (k + 1) % K, a = y * K + k, b = y * K + n;
      return [a, b, a + K, b, b + K, a + K];
    }).flat());
    // the ligament round the cut root, marked by the dye
    const ring = (() => {
      const p: number[] = [], ix: number[] = [];
      for (let k = 0; k < K; k++) {
        const a = (k / K) * 2 * Math.PI, n = (k + 1) % K;
        p.push(...on(0.97 * ap.cut.outline[k], a, 0.004).toArray(), ...on(ap.cut.outline[k] + 0.014, a, 0.004).toArray());
        ix.push(2 * k, 2 * n, 2 * k + 1, 2 * k + 1, 2 * n, 2 * n + 1);
      }
      return mesh(p, ix);
    })();
    return { face, ring, dentin: disc(R * 1.01, 0), dot: disc(0.03, 0.006), top: disc(R * 1.0, 0.004), tube, plug, gutta, lesion, bowl, q: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), into) };
  }, [ap, arr, f, K]);
  const planes = useMemo(() => {
    const h = f.P.dot(f.N);
    return { below: new THREE.Plane(f.N.clone().negate(), h), above: new THREE.Plane(f.N.clone(), -h), gutta: new THREE.Plane(f.N.clone().negate(), 1e3) };
  }, [f]);
  const { mats, kerf } = useMemo(() => {
    const std = (c: string, o: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, side: THREE.DoubleSide, forceSinglePass: true, ...o });
    const mats = {
      tooth: std(color, { roughness: 0.42 }),
      tip: std(color, { roughness: 0.32, clippingPlanes: [planes.above] }),
      dentin: std(SURGERY_COLORS.dentin),
      gutta: std(SURGERY_COLORS.gutta, { emissive: SURGERY_COLORS.gutta, emissiveIntensity: 0.25, clippingPlanes: [planes.gutta] }),
      dot: std(SURGERY_COLORS.gutta),
      cavity: std(SURGERY_COLORS.accessWall),
      cement: std(SURGERY_COLORS.rootCement, { roughness: 0.75 }),
      lesion: std(SURGERY_COLORS.lesion, { roughness: 0.45, emissive: SURGERY_COLORS.lesion, emissiveIntensity: 0.12 }),
      bowl: std(SURGERY_COLORS.boneCut, { roughness: 0.85 }),
      dye: std(SURGERY_COLORS.dye),
    };
    // the cut opens only as far as the bur has come
    return { mats, kerf: patch(mats.tooth, { back: SURGERY_COLORS.toothCut, flip: insideOut(geometry), kerf: 'open' }) };
  }, [color, planes, geometry]);
  useEffect(
    () => () => {
      for (const x of Object.values(geos)) if (x instanceof THREE.BufferGeometry) x.dispose();
      for (const x of Object.values(mats)) x.dispose();
    },
    [geos, mats],
  );
  const base = useMemo(() => ({ tooth: new THREE.Color(color), root: new THREE.Color(SURGERY_COLORS.rootSurface), numb: new THREE.Color(SURGERY_COLORS.numb) }), [color]);
  const g = <T extends THREE.Object3D>() => useRef<T>(null); // eslint-disable-line react-hooks/rules-of-hooks
  const face = g<THREE.Group>(), dentin = g<THREE.Mesh>(), dot = g<THREE.Mesh>(), cavity = g<THREE.Mesh>(), plug = g<THREE.Mesh>(), sealed = g<THREE.Mesh>();
  const tip = g<THREE.Group>(), lesion = g<THREE.Mesh>(), bowl = g<THREE.Mesh>();
  const bur = g<THREE.Group>(), spin = g<THREE.Group>(), saw = g<THREE.Group>(), sawSpin = g<THREE.Group>(), curette = g<THREE.Group>(), sonic = g<THREE.Group>(), plugger = g<THREE.Group>(), elev = g<THREE.Group>(), retr = g<THREE.Group>();
  const lastBowl = useRef(-1);
  // the root-end instruments: working end along the canal, shank out through the window
  const inWindow = useMemo(() => {
    const y = f.into.clone().negate(), z = f.D.clone().addScaledVector(y, -f.D.dot(y)).normalize();
    return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(y, z), y, z));
  }, [f]);
  useFrame(({ clock }) => {
    const c = cur.current, time = clock.elapsedTime;
    const cu = c.curette ?? 0, rs = c.resect ?? 0, rt = c.retro ?? 0, rf = c.retrofill ?? 0;
    const see = inside(c);
    setOpacity(mats.tooth, 1 - 0.68 * see);
    setOpacity(mats.tip, 1 - 0.5 * see);
    mats.tooth.color.copy(base.tooth).lerp(base.numb, 0.5 * numbTint(c)).lerp(base.root, Math.min(c.bone, c.flap));
    mats.tip.color.copy(mats.tooth.color);
    const cutNow = rs > 0.5;
    if ((mats.tooth.clippingPlanes?.length ?? 0) !== (cutNow ? 1 : 0)) {
      mats.tooth.clippingPlanes = cutNow ? [planes.below] : [];
      mats.tooth.needsUpdate = true;
    }
    if (face.current) face.current.visible = cutNow;
    // the cavity goes down along the canal, then fills up again from its floor
    const depth = ap.cavity.depth * smooth01(0.22, 0.8, rt), filled = depth * smooth01(0.12, 0.9, rf);
    planes.gutta.constant = cutNow ? f.P.dot(f.N) - Math.max(0.02, depth) : 1e3;
    if (dentin.current) dentin.current.visible = depth < 0.002;
    if (dot.current) dot.current.visible = depth < 0.002;
    if (cavity.current) {
      cavity.current.visible = depth > 0.002;
      cavity.current.scale.y = Math.max(0.001, depth);
    }
    if (plug.current) {
      plug.current.visible = filled > 0.002;
      plug.current.scale.y = Math.max(0.001, filled);
      plug.current.position.copy(f.P).addScaledVector(f.into, depth - filled);
    }
    if (sealed.current) sealed.current.visible = filled > ap.cavity.depth - 0.004;
    if (tip.current) {
      // it stands until the bur is through, then leaves through the window
      const t = smooth01(0.58, 0.96, rs);
      tip.current.visible = rs > 0.5 && rs < 0.97;
      tip.current.position.copy(f.D).multiplyScalar(1.5 * t).addScaledVector(f.N, 0.02 + 0.1 * Math.sin(Math.PI * Math.min(1, t * 1.4)));
    }
    if (lesion.current) {
      const s = 1 - smooth01(0.2, 0.86, cu);
      lesion.current.visible = s > 0.02 && (c.solid < 0.5 || c.bone > 0.02 || player.see > 0.02);
      lesion.current.scale.setScalar(Math.max(0.01, s));
      setOpacity(mats.lesion, see > 0.02 ? 1 - 0.45 * see : 1);
    }
    if (bowl.current) {
      bowl.current.visible = c.bone > 0.001 && c.solid > 0.3;
      setOpacity(mats.bowl, Math.max(0.12, solidity(c)));
      if (lastBowl.current !== c.bone) {
        lastBowl.current = c.bone;
        const w = windowAt(c.bone, ap.window), p = geos.bowl.getAttribute('position') as THREE.BufferAttribute, v = new THREE.Vector3(), share = w.r / ap.window.radius;
        for (let y = 0; y <= ROWS; y++) for (let k = 0; k < K; k++) {
          const t = y / ROWS, a = (k / K) * 2 * Math.PI, r = w.r * (t < 0.55 ? 1 : Math.sqrt(Math.max(0, 1 - ((t - 0.55) / 0.45) ** 2)));
          const top = ap.window.rim[k] * share, h = top + (Math.min(top, -w.depth) - top) * (t < 0.55 ? t / 0.55 * 0.7 : 0.7 + 0.3 * Math.sin(((t - 0.55) / 0.45) * (Math.PI / 2)));
          p.setXYZ(y * K + k, ...v.copy(f.W).addScaledVector(f.E1, r * Math.cos(a)).addScaledVector(f.E2, r * Math.sin(a)).addScaledVector(f.D, h).toArray());
        }
        p.needsUpdate = true;
        geos.bowl.computeVertexNormals();
        geos.bowl.computeBoundingSphere();
      }
    }
    // the round bur circles outwards as the window grows
    if (bur.current) {
      const t = c.bone;
      bur.current.visible = t > 0.001 && t < 0.999;
      if (bur.current.visible) {
        const w = windowAt(t, ap.window), a = t * 6 * Math.PI, r = Math.max(0, w.r - 0.08);
        bur.current.position.copy(f.W).addScaledVector(f.E1, r * Math.cos(a)).addScaledVector(f.E2, r * Math.sin(a)).addScaledVector(f.D, -w.depth * 0.55);
        bur.current.quaternion.copy(toolQuat(f.D.clone().addScaledVector(f.E1, 0.55).addScaledVector(f.E2, -0.5).normalize(), f.E2));
        spin.current?.rotation.set(0, time * 18, 0);
      }
    }
    // the fissure bur crosses the root in the plane of the cut
    kerf.uKerfP.value.copy(f.P);
    kerf.uKerfN.value.copy(f.N);
    kerf.uKerfX.value.crossVectors(f.N, f.Q);
    kerf.uKerfF.value.copy(f.Q);
    kerf.uKerf.value.set(0.022, rs <= 0.05 || rs > 0.5 ? -9 : -0.17 + 0.34 * smooth01(0.08, 0.5, rs), -9);
    if (saw.current) {
      saw.current.visible = rs > 0.001 && rs < 0.6;
      if (saw.current.visible) {
        const dir = f.Q.clone(), across = new THREE.Vector3().crossVectors(f.N, dir);
        const x = -0.17 + 0.34 * smooth01(0.08, 0.5, rs), away = smooth01(0.5, 0.6, rs);
        saw.current.position.copy(f.P).addScaledVector(dir, -0.2 + 1.2 * away + 0.5 * (1 - smooth01(0, 0.08, rs))).addScaledVector(across, x);
        saw.current.quaternion.copy(toolQuat(dir, f.N));
        sawSpin.current?.rotation.set(0, time * 18, 0);
      }
    }
    if (curette.current) {
      curette.current.visible = cu > 0.001 && cu < 0.999;
      if (curette.current.visible) {
        const inn = smooth01(0, 0.2, cu) * (1 - smooth01(0.86, 1, cu)), a = cu * 5 * Math.PI, r = 0.1 * inn;
        const y = f.D.clone().addScaledVector(f.E2, -0.75).addScaledVector(f.E1, 0.3 + 0.25 * Math.sin(a)).normalize();
        curette.current.position.copy(f.apex).addScaledVector(f.D, 0.12 + 1.1 * (1 - inn)).addScaledVector(f.E1, r * Math.cos(a)).addScaledVector(f.E2, r * Math.sin(a) - 0.04);
        curette.current.quaternion.copy(toolQuat(y, f.E1));
      }
    }
    if (sonic.current) {
      sonic.current.visible = rt > 0.001 && rt < 0.999;
      if (sonic.current.visible) {
        const inn = smooth01(0, 0.2, rt) * (1 - smooth01(0.88, 1, rt)), down = depth * (1 - smooth01(0.8, 0.88, rt));
        sonic.current.position.copy(f.P).addScaledVector(f.into, down - 0.015).addScaledVector(f.D, 0.9 * (1 - inn)).addScaledVector(f.U, down > 0.01 ? 0.003 * Math.sin(time * 90) : 0);
        sonic.current.quaternion.copy(inWindow);
      }
    }
    if (plugger.current) {
      plugger.current.visible = rf > 0.001 && rf < 0.999;
      if (plugger.current.visible) {
        const inn = smooth01(0, 0.12, rf) * (1 - smooth01(0.92, 1, rf));
        const tap = 0.05 * Math.abs(Math.sin(rf * 7 * Math.PI));
        plugger.current.position.copy(f.P).addScaledVector(f.into, (depth - filled) * inn - tap - 0.004).addScaledVector(f.D, 0.9 * (1 - inn));
        plugger.current.quaternion.copy(inWindow);
      }
    }
    flapTools(c, ap, elev.current, retr.current, c.bone <= 0);
  });
  const shown = { seen: 'apical' };
  return (
    <group>
      <mesh geometry={geometry} material={mats.tooth} raycast={() => null} userData={shown} />
      <mesh geometry={geos.gutta} material={mats.gutta} raycast={() => null} userData={shown} />
      <group ref={face} visible={false} userData={shown}>
        <mesh geometry={geos.face} material={mats.dentin} raycast={() => null} userData={shown} />
        <mesh geometry={geos.ring} material={mats.dye} raycast={() => null} userData={shown} />
        <mesh ref={dentin} geometry={geos.dentin} material={mats.dentin} raycast={() => null} userData={shown} />
        <mesh ref={dot} geometry={geos.dot} material={mats.dot} raycast={() => null} userData={shown} />
        <mesh ref={cavity} geometry={geos.tube} material={mats.cavity} position={f.P} quaternion={geos.q} raycast={() => null} userData={shown} />
        <mesh ref={plug} geometry={geos.plug} material={mats.cement} quaternion={geos.q} raycast={() => null} userData={shown} />
        <mesh ref={sealed} geometry={geos.top} material={mats.cement} raycast={() => null} userData={shown} />
      </group>
      <group ref={tip} visible={false} userData={{ seen: 'tip' }}>
        <mesh geometry={geometry} material={mats.tip} raycast={() => null} userData={{ seen: 'tip' }} />
        <mesh geometry={geos.face} material={mats.dentin} raycast={() => null} userData={{ seen: 'tip' }} />
        <mesh geometry={geos.dentin} material={mats.dentin} raycast={() => null} userData={{ seen: 'tip' }} />
      </group>
      <mesh ref={lesion} geometry={geos.lesion} material={mats.lesion} position={f.apex} raycast={() => null} userData={{ seen: 'lesion' }} />
      <mesh ref={bowl} geometry={geos.bowl} material={mats.bowl} visible={false} raycast={() => null} userData={{ seen: 'bowl' }} />
      <Tool ref={bur} seen="bur">
        <group ref={spin}>
          <Part name="bur.round" />
        </group>
        <Part name="straight.body" ghost />
      </Tool>
      <Tool ref={saw} seen="saw">
        <group ref={sawSpin}>
          <Part name="bur.fissure" />
        </group>
        <Part name="straight.body" ghost />
      </Tool>
      <Tool ref={curette} seen="curette">
        <Part name="curette.body" />
      </Tool>
      <Tool ref={sonic} seen="ultrasonic">
        <Part name="ultrasonic.body" />
      </Tool>
      <Tool ref={plugger} seen="plugger">
        <Part name="microplugger.body" />
      </Tool>
      <Tool ref={elev} seen="elevator">
        <Part name="molt.body" />
      </Tool>
      <Tool ref={retr} seen="retractor">
        <Part name="retractor.body" />
      </Tool>
    </group>
  );
}

/** The impacted wisdom tooth: the wall of the opened space (drilled bone, and the socket behind it), and the instruments. */
function WisdomParts({ loaded, cur }: { loaded: LoadedKit; cur: Cur }) {
  const { kit, arr } = loaded;
  const ws = kit.wisdom!;
  const f = useMemo(() => {
    const D = V(ws.out), N = V(kit.section!.normal), P = V(kit.section!.point), X = V(ws.kerf.across), F = V(ws.kerf.from);
    return { D, N, P, X, F, bur: new THREE.CatmullRomCurve3(ws.bur.map(V), false, 'centripetal'), socket: V(ws.socket), side: new THREE.Vector3().crossVectors(N, D).normalize() };
  }, [ws, kit]);
  const wall = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(arr(ws.cavity.pos) as Float32Array, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(arr(ws.cavity.nrm) as Float32Array, 3));
    const raw = arr(ws.cavity.raw), cp = arr(ws.cavity.pos), dk = new THREE.Color(SURGERY_COLORS.socketDeep), top = Math.max(...ws.bur.map((q) => V(q).dot(V(ws.out)))), a = new THREE.Color(SURGERY_COLORS.boneCut), b = new THREE.Color(SURGERY_COLORS.socket), c = new THREE.Color(), col = new Float32Array(raw.length * 3);
    for (let i = 0; i < raw.length; i++) c.copy(a).lerp(b, 0.55 * raw[i]).lerp(dk, 0.75 * smooth01(0.1, 1, top - (cp[3 * i] * ws.out[0] + cp[3 * i + 1] * ws.out[1] + cp[3 * i + 2] * ws.out[2]))).toArray(col, 3 * i);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(new THREE.BufferAttribute(arr(ws.cavity.tris) as Uint32Array, 1));
    return g;
  }, [ws, arr]);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), []);
  // what the curette takes: rests of the follicle and loose chips, lying on the socket's wall
  const debris = useMemo(() => {
    const p = arr(ws.cavity.pos), n = arr(ws.cavity.nrm), raw = arr(ws.cavity.raw), out: { p: THREE.Vector3; r: number; chip: boolean; q: THREE.Quaternion }[] = [];
    const D = V(ws.out), s = V(ws.socket);
    for (let i = 0; i < raw.length && out.length < 11; i++) {
      const a = new THREE.Vector3(p[3 * i], p[3 * i + 1], p[3 * i + 2]), m = new THREE.Vector3(n[3 * i], n[3 * i + 1], n[3 * i + 2]);
      if (raw[i] < 0.5 || Math.abs(m.dot(D)) < 0.5 || a.distanceTo(s) > 0.75 || out.some((x) => x.p.distanceTo(a) < 0.24)) continue;
      const k = out.length, chip = k % 3 !== 0;
      out.push({ p: a, r: chip ? 0.03 + 0.008 * (k % 4) : 0.075, chip, q: new THREE.Quaternion().setFromEuler(new THREE.Euler(k, 2 * k, 3 * k)) });
    }
    return out;
  }, [ws, arr]);
  const bits = useRef<(THREE.Mesh | null)[]>([]);
  useEffect(
    () => () => {
      wall.dispose();
      mat.dispose();
    },
    [wall, mat],
  );
  const g = <T extends THREE.Object3D>() => useRef<T>(null); // eslint-disable-line react-hooks/rules-of-hooks
  const grind = g<THREE.Group>(), grindSpin = g<THREE.Group>();
  const cavity = g<THREE.Mesh>(), round = g<THREE.Group>(), spin = g<THREE.Group>(), saw = g<THREE.Group>(), sawSpin = g<THREE.Group>(), lever = g<THREE.Group>(), curette = g<THREE.Group>(), elev = g<THREE.Group>(), retr = g<THREE.Group>();
  useFrame(({ clock }) => {
    const c = cur.current, time = clock.elapsedTime, cu = c.curette ?? 0;
    if (cavity.current) {
      cavity.current.visible = c.bone > 0.001 && c.solid > 0.3;
      setOpacity(mat, Math.max(0.12, solidity(c)));
    }
    if (round.current) {
      round.current.visible = c.bone > 0.001 && c.bone < 0.985;
      if (round.current.visible) {
        round.current.position.copy(f.bur.getPoint(Math.min(1, c.bone / 0.96)));
        round.current.quaternion.copy(toolQuat(f.D.clone().addScaledVector(f.side, -0.45).addScaledVector(f.N, 0.35).normalize(), f.N));
        spin.current?.rotation.set(0, time * 18, 0);
      }
    }
    const tr = c.trim ?? 0;
    if (grind.current) {
      grind.current.visible = !!ws.stump && tr > 0.001 && tr < 0.999;
      if (grind.current.visible) {
        // light strokes to and fro over the stump, a little lower each time
        const { c: mid, r: rad } = stumpFace(ws.stump!, ground(tr)), R = Math.max(...rad), up = V(ws.stump!.dir), out = smooth01(0.1, 0, tr) + smooth01(0.88, 1, tr), y = f.D.clone().addScaledVector(up, 0.5).normalize();
        const a = tr * 9 * Math.PI, u = V(ws.stump!.u), w = new THREE.Vector3().crossVectors(up, u);
        grind.current.position.copy(mid).addScaledVector(w, 0.72 * R * Math.sin(a)).addScaledVector(u, 0.5 * R * Math.sin(0.37 * a)).addScaledVector(up, 0.09).addScaledVector(y, 1.4 * out);
        grind.current.quaternion.copy(toolQuat(y, f.N));
        grindSpin.current?.rotation.set(0, time * 18, 0);
      }
    }
    const r = ws.kerf.radius;
    if (saw.current) {
      saw.current.visible = c.cut > 0.001 && c.cut < 0.76;
      if (saw.current.visible) {
        const k = kerfAt(c.cut, r), away = smooth01(0.68, 0.76, c.cut) + 1 - smooth01(0, 0.1, c.cut);
        saw.current.position.copy(f.P).addScaledVector(f.X, Math.min(k.x, 1.05 * r) - 0.04).addScaledVector(f.F, -0.45 * r);
        const y = f.F.clone().addScaledVector(f.X, -0.75).normalize();
        saw.current.position.addScaledVector(y, 0.9 * away); // (in and out along its own axis: sideways it would pass through the flap)
        saw.current.quaternion.copy(toolQuat(y, f.N)); // held from the cheek side, in the plane of the cut
        sawSpin.current?.rotation.set(0, time * 18, 0);
      }
    }
    if (lever.current) {
      // the straight elevator: twisted in the cut; under the crown; then behind it, drawing the roots forwards
      const tw = c.cut > 0.76 && c.cut < 0.999, cr = c.crownOut > 0.001 && c.crownOut < 0.5, ro = c.rootsOut > 0.001 && c.rootsOut < 0.55;
      lever.current.visible = tw || cr || ro;
      if (lever.current.visible) {
        const t = tw ? smooth01(0.76, 0.88, c.cut) : 1, m = ro ? poseAt(kit.roots!, kit.roots!.pivot, c.rootsOut) : new THREE.Matrix4();
        const at = f.P.clone().addScaledVector(f.F, 0.62 * r + 0.8 * (1 - t)).addScaledVector(f.X, -0.25 * r).applyMatrix4(m);
        if (cr) at.addScaledVector(f.F, 0.35 * c.crownOut);
        if (ro) at.addScaledVector(f.F, 0.36 * r).addScaledVector(f.N, -0.16); // (at the cheek-side edge of the roots, behind their cut face)
        lever.current.position.copy(at);
        const turn = tw ? 0.5 * smooth01(0.88, 0.96, c.cut) : 0.5;
        lever.current.quaternion.copy(toolQuat(f.F.clone().addScaledVector(f.X, -1.1).addScaledVector(f.N, 0.35).normalize(), f.N)).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn));
      }
    }
    bits.current.forEach((b, i) => {
      if (!b) return;
      const s = (ws.stump ? smooth01(0.4, 0.7, c.crownOut) : smooth01(0.4, 0.7, c.rootsOut)) * (1 - smooth01(0.2 + (0.6 * i) / debris.length, 0.28 + (0.6 * i) / debris.length, cu));
      b.visible = s > 0.02 && c.solid > 0.3;
      b.scale.set(s, 0.6 * s, s);
    });
    if (curette.current) {
      curette.current.visible = cu > 0.001 && cu < 0.999;
      if (curette.current.visible) {
        const inn = smooth01(0, 0.2, cu) * (1 - smooth01(0.86, 1, cu)), a = cu * 6 * Math.PI, q = 0.16 * inn;
        curette.current.position.copy(f.socket).addScaledVector(f.D, 0.05 + 1.2 * (1 - inn)).addScaledVector(f.N, q * Math.cos(a)).addScaledVector(f.side, q * Math.sin(a));
        curette.current.quaternion.copy(toolQuat(f.D.clone().addScaledVector(f.N, 0.5).addScaledVector(f.side, 0.2 * Math.sin(a)).normalize(), f.N.clone().negate()));
      }
    }
    flapTools(c, ws, elev.current, retr.current, c.bone <= 0 && c.crownOut <= 0);
  });
  return (
    <group>
      <mesh ref={cavity} geometry={wall} material={mat} visible={false} raycast={() => null} userData={{ seen: 'cavity' }} />
      {debris.map((x, i) => (
        <mesh key={i} ref={(el) => void (bits.current[i] = el)} position={x.p} quaternion={x.q} visible={false} raycast={() => null} userData={{ seen: 'cavity' }}>
          <icosahedronGeometry args={[x.r, x.chip ? 0 : 2]} />
          <meshStandardMaterial color={x.chip ? SURGERY_COLORS.boneChip : SURGERY_COLORS.lesion} roughness={0.7} />
        </mesh>
      ))}
      <Tool ref={round} seen="bur">
        <group ref={spin}>
          <Part name="bur.round" />
        </group>
        <Part name="straight.body" ghost />
      </Tool>
      <Tool ref={grind} seen="bur">
        <group ref={grindSpin}>
          <Part name="bur.round" />
        </group>
        <Part name="straight.body" ghost />
      </Tool>
      <Tool ref={saw} seen="saw">
        <group ref={sawSpin}>
          <Part name="bur.fissure" />
        </group>
        <Part name="straight.body" ghost />
      </Tool>
      <Tool ref={lever} seen="lever">
        <Part name="elevator.body" />
      </Tool>
      <Tool ref={curette} seen="curette">
        <Part name="curette.body" />
      </Tool>
      <Tool ref={elev} seen="elevator">
        <Part name="molt.body" />
      </Tool>
      <Tool ref={retr} seen="retractor">
        <Part name="retractor.body" />
      </Tool>
    </group>
  );
}

/** Distances measured on the model, drawn as thin lines with ends, over everything: in the planning view and while the
 *  user looks through the bone (their labels: GuideLabels in AtlasViewer.tsx). */
function Measures({ kit, cur }: { kit: SurgeryKit; cur: Cur }) {
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ color: SURGERY_COLORS.measure, transparent: true, opacity: 0, depthTest: false, depthWrite: false }), []);
  const geos = useMemo(
    () =>
      kit.measures!.flatMap((m) => {
        const a = V(m.a), b = V(m.b);
        const g = new THREE.Group(), line = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, a.distanceTo(b), 8), mat), end = new THREE.SphereGeometry(2.1, 12, 8);
        line.position.copy(a).lerp(b, 0.5);
        line.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
        const ends = [a, b].map((p) => {
          const m2 = new THREE.Mesh(end, mat);
          m2.position.copy(p);
          return m2;
        });
        for (const m2 of [line, ...ends]) {
          Object.assign(m2, { renderOrder: 12, raycast: () => null, userData: { seen: 'measures' } });
          g.add(m2);
        }
        return g;
      }),
    [kit, mat],
  );
  useEffect(
    () => () => {
      mat.dispose();
      geos.forEach((g) => g.children.forEach((m) => (m as THREE.Mesh).geometry.dispose()));
    },
    [mat, geos],
  );
  const group = useRef<THREE.Group>(null);
  useFrame(({ camera }) => {
    const c = cur.current, plan = (c.xray ?? 0) * (1 - Math.min(1, c.solid * 3)), o = Math.max(plan, player.see);
    const over = (!!kit.measuresUntil && (c[kit.measuresUntil] ?? 0) > 0.5) || (plan < 0.01 && !!kit.measuresFrom && (c[kit.measuresFrom] ?? 0) < 0.5);
    geos.forEach((g, i) => (g.visible = plan >= 0.01 || !kit.measures![i].planOnly));
    mat.opacity = o;
    if (group.current) group.current.visible = o > 0.01 && !over;
    if (o <= 0.01 || over) return;
    // the same thin line from near and far (in a close-up it would hide what it measures)
    for (const g of geos) {
      const w = Math.min(0.012, 0.0014 * camera.position.distanceTo(g.children[0].position));
      g.children.forEach((m, i) => m.scale.set(w, i ? w : 1, w));
    }
  });
  return (
    <group ref={group} visible={false} userData={{ seen: 'measures' }}>
      {geos.map((g, i) => (
        <primitive key={i} object={g} />
      ))}
    </group>
  );
}

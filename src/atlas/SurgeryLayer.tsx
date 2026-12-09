// Surgery walkthroughs in 3D: draws a surgery's kit (src/surgery/kit.ts) — solid bone with its window, the tooth
// in pieces, the flap, the incision, sutures and the instruments — and animates each effect from the visual
// state of the previous step to the one of the current step. Every visual state comes from a checked surgery
// state (SurgeryDef.visual), so the animation can only show what the state machine allows.
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import type { SurgeryKit, VisualState } from '../surgery/kit';
import { VISUAL_ZERO } from '../surgery/kit';
import { SHOT_MODE, useAtlas } from './store';
import { SURGERY_COLORS, colorOf } from './systems';
import type { StructureEntry } from './types';

type Key = keyof VisualState;
/** effects animate one after another in this order (forward steps); seconds each */
const ORDER: [Key, number][] = [
  ['solid', 0.9],
  ['incision', 2.6],
  ['flap', 2.2],
  ['bone', 2.6],
  ['cut', 2.4],
  ['crownOut', 1.8],
  ['rootsOut', 2.0],
  ['wholeOut', 2.0],
  ['sutures', 2.4],
];
const ease = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const V = (a: readonly number[]) => new THREE.Vector3(a[0], a[1], a[2]);
const GHOST = 0.07;

const kitCache = new Map<string, Promise<SurgeryKit>>();
/** Load a surgery kit (public/models/surgery/<id>.json). */
export function useSurgeryKit(id: string | undefined): SurgeryKit | null {
  const [kit, setKit] = useState<SurgeryKit | null>(null);
  useEffect(() => {
    if (!id) return setKit(null);
    let live = true;
    if (!kitCache.has(id)) kitCache.set(id, fetch(`${import.meta.env.BASE_URL}models/surgery/${id}.json`).then((r) => r.json()));
    kitCache.get(id)!.then((k) => live && setKit(k)).catch(() => live && setKit(null));
    return () => {
      live = false;
    };
  }, [id]);
  return kit && kit.id === id ? kit : null;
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

/** Shared shader patch: world-space ellipsoid cut-out (bone window) and a flat colour for back faces (cut
 *  surfaces, the raw side of the flap). */
function patch(mat: THREE.MeshStandardMaterial, back: string, flip = false) {
  const u = {
    uWinC: { value: new THREE.Vector3() },
    uWinM: { value: new THREE.Matrix3() },
    uWinS: { value: 0 },
    uBack: { value: new THREE.Color(back) },
  };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = 'varying vec3 vSurgW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurgW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader =
      'varying vec3 vSurgW;\nuniform vec3 uWinC;\nuniform mat3 uWinM;\nuniform float uWinS;\nuniform vec3 uBack;\n' +
      sh.fragmentShader
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (uWinS > 0.001) { vec3 wd = uWinM * (vSurgW - uWinC); if (dot(wd, wd) < uWinS * uWinS) discard; }')
        .replace('#include <color_fragment>', `#include <color_fragment>\nif (${flip ? '' : '!'}gl_FrontFacing) diffuseColor.rgb = uBack;`);
  };
  mat.customProgramCacheKey = () => `surgery-patch-${flip}`;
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

export function SurgeryLayer({ kit, nodes, byId }: { kit: SurgeryKit; nodes: Record<string, THREE.Mesh>; byId: Record<string, StructureEntry> }) {
  const { activeGuide, state, guideStep } = useAtlas();
  const { gl } = useThree();
  useEffect(() => {
    const was = gl.localClippingEnabled;
    gl.localClippingEnabled = true;
    return () => void (gl.localClippingEnabled = was);
  }, [gl]);

  const visuals = activeGuide?.surgery?.visual ?? [];
  const step = Math.min(state.guide?.step ?? 0, visuals.length - 1);
  const target = visuals[step] ?? VISUAL_ZERO;
  const cur = useRef<VisualState>({ ...target });
  const prevStep = useRef(step);
  const queue = useRef<{ key: Key; from: number; to: number; dur: number; t: number }[]>([]);

  // a new step: forward by one → each changed effect in turn; any other jump → quick cross-fade
  useEffect(() => {
    const forward = step === prevStep.current + 1;
    prevStep.current = step;
    const changed = ORDER.filter(([k]) => (cur.current[k] ?? 0) !== (target[k] ?? 0));
    if (SHOT_MODE && !new URLSearchParams(location.search).has('anim')) {
      cur.current = { ...target };
      queue.current = [];
      return;
    }
    queue.current = changed.map(([k, dur]) => ({ key: k, from: cur.current[k] ?? 0, to: target[k] ?? 0, dur: forward ? dur : 0.35, t: 0 }));
    if (!forward) {
      // all at once
      for (const q of queue.current) q.dur = 0.35;
    }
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

  // for recorders and agents: is an animation running?
  useEffect(() => {
    const w = window as unknown as { __odontSurgery?: { busy: () => boolean; state: () => VisualState } };
    w.__odontSurgery = { busy: () => queue.current.length > 0, state: () => ({ ...cur.current }) };
    return () => void delete w.__odontSurgery;
  }, []);

  const colors = guideStep?.colorOf ?? {};
  return (
    <>
      {kit.solid.map((id) =>
        nodes[id] && byId[id] ? <SolidPart key={id} entry={byId[id]} geometry={nodes[id].geometry} kit={kit} cur={cur} highlight={colors[id]} /> : null,
      )}
      {nodes[kit.tooth.id] && <ToothPieces kit={kit} geometry={nodes[kit.tooth.id].geometry} cur={cur} color={colors[kit.tooth.id] ?? colorOf(byId[kit.tooth.id])} />}
      <Flap kit={kit} cur={cur} />
      <Incision kit={kit} cur={cur} />
      <Sutures kit={kit} cur={cur} />
      <Bur kit={kit} cur={cur} />
    </>
  );
}

type Cur = React.MutableRefObject<VisualState>;

/** Bone and the other lower teeth: see-through before the surgery starts, solid in the surgical view. */
function SolidPart({ entry, geometry, kit, cur, highlight }: { entry: StructureEntry; geometry: THREE.BufferGeometry; kit: SurgeryKit; cur: Cur; highlight?: string }) {
  const isBone = entry.id === kit.window.bone;
  const isFlapSource = entry.id === kit.flap.source;
  const base = isFlapSource ? SURGERY_COLORS.mucosa : colorOf(entry);
  // the flap's source (gingiva) is drawn without the flap's triangles: the flap draws them itself
  const geo = useMemo(() => {
    const ix = geometry.getIndex();
    if (!isFlapSource || !ix || ix.count / 3 !== kit.flap.sourceTris) return geometry;
    const drop = new Set(kit.flap.tris);
    const keep: number[] = [];
    const p = geometry.getAttribute('position');
    for (let t = 0; t < ix.count / 3; t++) {
      if (drop.has(t)) continue;
      const a = ix.getX(3 * t), b = ix.getX(3 * t + 1), c = ix.getX(3 * t + 2);
      const [pa, pb, pd] = kit.flap.sourcePlane;
      const cx = (p.getX(a) + p.getX(b) + p.getX(c)) / 3, cy = (p.getY(a) + p.getY(b) + p.getY(c)) / 3, cz = (p.getZ(a) + p.getZ(b) + p.getZ(c)) / 3;
      if (cy > pa * cx + pb * cz + pd + 0.05) continue;
      keep.push(a, b, c);
    }
    const g = geometry.clone();
    g.setIndex(keep);
    return g;
  }, [geometry, isFlapSource, kit]);
  useEffect(() => () => void (geo !== geometry && geo.dispose()), [geo, geometry]);
  const { mat, u } = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ color: base, roughness: entry.system === 'teeth' ? 0.32 : 0.7, side: THREE.DoubleSide, forceSinglePass: true });
    const u = patch(m, SURGERY_COLORS.boneCut, insideOut(geometry));
    if (isBone) {
      const w = kit.window;
      const [a, b, c] = w.axes.map(V);
      const [ra, rb, rc] = w.radii;
      u.uWinC.value.copy(V(w.centre));
      u.uWinM.value.set(a.x / ra, a.y / ra, a.z / ra, b.x / rb, b.y / rb, b.z / rb, c.x / rc, c.y / rc, c.z / rc);
    }
    return { mat: m, u };
  }, [entry, kit, isBone, geometry, base]);
  useEffect(() => () => mat.dispose(), [mat]);
  const target = useMemo(() => new THREE.Color(highlight ?? base), [highlight, base]);
  const mesh = useRef<THREE.Mesh>(null);
  useFrame(() => {
    const s = cur.current.solid;
    mat.color.copy(target);
    setOpacity(mat, highlight ? 1 : GHOST + (1 - GHOST) * s);
    if (isBone) u.uWinS.value = ease(cur.current.bone);
    if (mesh.current) mesh.current.visible = mat.opacity > 0.01;
  });
  return <mesh ref={mesh} geometry={geo} material={mat} raycast={() => null} />;
}

/** Point along a polyline of offsets, t in 0..1 (by segment). */
function along(path: THREE.Vector3[], t: number) {
  if (t <= 0) return path[0].clone();
  if (t >= 1) return path[path.length - 1].clone();
  const x = t * (path.length - 1);
  const i = Math.floor(x);
  return path[i].clone().lerp(path[i + 1], x - i);
}

/** The tooth: whole until sectioned, then crown and roots as two clipped copies that leave along their paths. */
function ToothPieces({ kit, geometry, cur, color }: { kit: SurgeryKit; geometry: THREE.BufferGeometry; cur: Cur; color: string }) {
  const n = useMemo(() => V(kit.section.normal), [kit]);
  const p = useMemo(() => V(kit.section.point), [kit]);
  const paths = useMemo(() => ({ crown: kit.deliver.crown.map(V), roots: kit.deliver.roots.map(V) }), [kit]);
  const make = () => {
    const m = new THREE.MeshStandardMaterial({ color, roughness: 0.32, side: THREE.DoubleSide, forceSinglePass: true });
    patch(m, SURGERY_COLORS.toothCut, insideOut(geometry));
    return m;
  };
  const crownMat = useMemo(make, [color, geometry]);
  const rootsMat = useMemo(make, [color, geometry]);
  const crownPlane = useMemo(() => new THREE.Plane(), []);
  const rootsPlane = useMemo(() => new THREE.Plane(), []);
  const crown = useRef<THREE.Group>(null);
  const roots = useRef<THREE.Group>(null);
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
    const gap = 0.025 * Math.min(1, c.cut * 1.5);
    // a whole-tooth elevation moves both pieces together along the roots' path
    const whole = c.wholeOut ?? 0;
    const offC = whole > 0 ? along(paths.roots, whole) : along(paths.crown, c.crownOut).addScaledVector(n, gap);
    const offR = whole > 0 ? along(paths.roots, whole) : along(paths.roots, c.rootsOut);
    crown.current?.position.copy(offC);
    roots.current?.position.copy(offR);
    crownPlane.setFromNormalAndCoplanarPoint(n, p.clone().add(offC));
    rootsPlane.setFromNormalAndCoplanarPoint(n.clone().negate(), p.clone().add(offR));
    crownMat.clippingPlanes = cut ? [crownPlane] : null;
    rootsMat.clippingPlanes = cut ? [rootsPlane] : [];
    if (roots.current) roots.current.visible = cut && c.rootsOut < 0.999;
    if (crown.current) crown.current.visible = c.crownOut < 0.999 && whole < 0.999;
    setOpacity(crownMat, c.crownOut > 0.85 ? (1 - c.crownOut) / 0.15 : whole > 0.85 ? (1 - whole) / 0.15 : 1);
    setOpacity(rootsMat, c.rootsOut > 0.85 ? (1 - c.rootsOut) / 0.15 : 1);
  });
  return (
    <>
      <group ref={crown}>
        <mesh geometry={geometry} material={crownMat} raycast={() => null} />
      </group>
      <group ref={roots}>
        <mesh geometry={geometry} material={rootsMat} raycast={() => null} />
      </group>
    </>
  );
}

/** The mucoperiosteal flap: a sheet lying on the gingiva that turns about its base. */
function Flap({ kit, cur }: { kit: SurgeryKit; cur: Cur }) {
  const { geo, base, h0, axis } = useMemo(() => {
    const { nu, nv, pos } = kit.flap;
    const g = new THREE.BufferGeometry();
    const base = new Float32Array(pos);
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    const idx: number[] = [];
    for (let i = 0; i < nu - 1; i++)
      for (let j = 0; j < nv - 1; j++) {
        const a = i * nv + j, b = (i + 1) * nv + j, c = (i + 1) * nv + j + 1, d = i * nv + j + 1;
        idx.push(a, b, c, a, c, d);
      }
    g.setIndex(idx);
    g.computeVertexNormals();
    const h0 = V(kit.flap.hinge[0]);
    const h1 = V(kit.flap.hinge[1]);
    // front faces away from the bone: the sheet's middle normal must point away from the hinge line's side
    const mid = (nu >> 1) * nv + (nv >> 1);
    const nrm = new THREE.Vector3().fromBufferAttribute(g.getAttribute('normal'), mid);
    const top = new THREE.Vector3().fromBufferAttribute(g.getAttribute('position'), (nu >> 1) * nv);
    const out = new THREE.Vector3(0, 1, 0).add(V(kit.window.axes[2])); // up + buccal
    if (nrm.dot(out) < 0 && top) {
      for (let k = 0; k < idx.length; k += 3) [idx[k + 1], idx[k + 2]] = [idx[k + 2], idx[k + 1]];
      g.setIndex(idx);
      g.computeVertexNormals();
    }
    return { geo: g, base, h0, axis: h1.clone().sub(h0).normalize() };
  }, [kit]);
  const mat = useMemo(() => {
    // ?kitdebug: flap in a loud colour to check its outline
    const debug = new URLSearchParams(location.search).has('kitdebug');
    const m = new THREE.MeshStandardMaterial({ color: debug ? SURGERY_COLORS.debug : SURGERY_COLORS.mucosa, roughness: 0.55, side: THREE.DoubleSide, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    patch(m, SURGERY_COLORS.mucosaUnder);
    return m;
  }, []);
  useEffect(
    () => () => {
      geo.dispose();
      mat.dispose();
    },
    [geo, mat],
  );
  const last = useRef(-1);
  const mesh = useRef<THREE.Mesh>(null);
  useFrame(() => {
    const c = cur.current;
    setOpacity(mat, GHOST + (1 - GHOST) * c.solid);
    if (mesh.current) mesh.current.visible = c.solid > 0.01;
    const f = c.flap;
    if (Math.abs(f - last.current) < 1e-4) return;
    last.current = f;
    const { nv } = kit.flap;
    const attr = geo.getAttribute('position') as THREE.BufferAttribute;
    const q = new THREE.Quaternion();
    const v = new THREE.Vector3();
    for (let k = 0; k < attr.count; k++) {
      // 0 at the incision edge, 1 at the base: the edge lifts first, the flap curls back as it turns
      const t = (k % nv) / (nv - 1);
      const amt = Math.min(1, Math.max(0, (f - t * 0.3) / 0.7));
      q.setFromAxisAngle(axis, THREE.MathUtils.degToRad(kit.flap.angle * ease(amt) * (1.1 - 0.5 * t)));
      v.set(base[k * 3], base[k * 3 + 1], base[k * 3 + 2]).sub(h0).applyQuaternion(q).add(h0);
      attr.setXYZ(k, v.x, v.y, v.z);
    }
    attr.needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
  });
  return <mesh ref={mesh} geometry={geo} material={mat} raycast={() => null} />;
}

/** The incision: drawn as the blade moves; hidden while the flap is up (its edges are the cut). */
function Incision({ kit, cur }: { kit: SurgeryKit; cur: Cur }) {
  const TUB = 240, RAD = 6;
  const { geo, curve } = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3(kit.incision.map(V), false, 'centripetal');
    return { geo: new THREE.TubeGeometry(curve, TUB, 0.014, RAD, false), curve };
  }, [kit]);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: SURGERY_COLORS.incision, roughness: 0.6 }), []);
  const blade = useMemo(() => new THREE.ConeGeometry(0.05, 0.5, 4), []);
  const bladeMat = useMemo(() => new THREE.MeshStandardMaterial({ color: SURGERY_COLORS.steel, metalness: 0.7, roughness: 0.25 }), []);
  const mesh = useRef<THREE.Mesh>(null);
  const tip = useRef<THREE.Mesh>(null);
  useEffect(
    () => () => {
      geo.dispose();
      mat.dispose();
      blade.dispose();
      bladeMat.dispose();
    },
    [geo, mat, blade, bladeMat],
  );
  useFrame(() => {
    const c = cur.current;
    const show = c.incision > 0.001 && c.flap < 0.02;
    if (mesh.current) mesh.current.visible = show;
    geo.setDrawRange(0, Math.floor(c.incision * TUB) * RAD * 6);
    const cutting = c.incision > 0.001 && c.incision < 0.999;
    if (tip.current) {
      tip.current.visible = cutting;
      if (cutting) {
        const p = curve.getPointAt(c.incision);
        const up = new THREE.Vector3(0, 1, 0);
        tip.current.position.copy(p).addScaledVector(up, 0.25);
        tip.current.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), up.clone().negate());
      }
    }
  });
  return (
    <>
      <mesh ref={mesh} geometry={geo} material={mat} raycast={() => null} renderOrder={3} />
      <mesh ref={tip} geometry={blade} material={bladeMat} raycast={() => null} visible={false} />
    </>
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
        // torus lies in its local XY plane, arc from +X over +Y: X = across the incision, Y = out of the tissue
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
    const n = poses.length;
    refs.current.forEach((m, i) => {
      if (!m) return;
      const k = Math.min(1, Math.max(0, s * n - i));
      m.visible = k > 0.01;
      m.scale.setScalar(ease(k));
    });
  });
  return (
    <>
      {poses.map((x, i) => (
        <mesh key={i} ref={(el) => void (refs.current[i] = el)} geometry={geo} material={mat} position={x.p} quaternion={x.q} raycast={() => null} visible={false} />
      ))}
    </>
  );
}

/** Surgical bur: traces the bone window while bone is removed, then crosses the tooth while it is sectioned. */
function Bur({ kit, cur }: { kit: SurgeryKit; cur: Cur }) {
  const group = useRef<THREE.Group>(null);
  const [M, O, B] = useMemo(() => kit.window.axes.map(V), [kit]);
  const head = useMemo(() => new THREE.CylinderGeometry(0.05, 0.05, 0.3, 12), []);
  const shank = useMemo(() => new THREE.CylinderGeometry(0.035, 0.035, 1.2, 10), []);
  const hand = useMemo(() => new THREE.CylinderGeometry(0.14, 0.12, 1.6, 16), []);
  const steel = useMemo(() => new THREE.MeshStandardMaterial({ color: SURGERY_COLORS.steel, metalness: 0.75, roughness: 0.25 }), []);
  const gold = useMemo(() => new THREE.MeshStandardMaterial({ color: SURGERY_COLORS.bur, metalness: 0.6, roughness: 0.35 }), []);
  useEffect(
    () => () => {
      for (const x of [head, shank, hand, steel, gold]) x.dispose();
    },
    [head, shank, hand, steel, gold],
  );
  useFrame(({ clock }) => {
    const c = cur.current;
    const g = group.current;
    if (!g) return;
    const drilling = c.bone > 0.001 && c.bone < 0.999;
    const sectioning = c.cut > 0.001 && c.cut < 0.999;
    g.visible = drilling || sectioning;
    if (!g.visible) return;
    let tip: THREE.Vector3;
    if (drilling) {
      // round the window rim, widening as the window opens
      const a = c.bone * Math.PI * 6;
      const r = 0.55 * ease(c.bone);
      tip = V(kit.window.centre).addScaledVector(M, Math.cos(a) * r * kit.window.radii[0] / 0.55 * 0.8).addScaledVector(O, Math.sin(a) * r * 0.8).addScaledVector(B, -0.15);
    } else {
      // across the tooth in the section plane, buccal → lingual
      const n = V(kit.section.normal);
      const dirIn = B.clone().negate().projectOnPlane(n).normalize();
      tip = V(kit.section.point).addScaledVector(dirIn, -0.35 + 0.6 * c.cut);
    }
    // shaft comes in from buccal and above, with a slight spin wobble
    const shaft = B.clone().multiplyScalar(0.8).addScaledVector(O, 0.6).normalize();
    g.position.copy(tip);
    g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), shaft);
    g.rotateY(clock.elapsedTime * 20);
  });
  return (
    <group ref={group} visible={false}>
      <mesh geometry={head} material={gold} position={[0, 0.15, 0]} raycast={() => null} />
      <mesh geometry={shank} material={steel} position={[0, 0.9, 0]} raycast={() => null} />
      <mesh geometry={hand} material={steel} position={[0, 2.3, 0]} raycast={() => null} />
    </group>
  );
}

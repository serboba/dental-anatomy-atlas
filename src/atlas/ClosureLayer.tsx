// A hole into the sinus closed with a flap from the cheek side: the socket with the hole, the sinus above it, the nose
// test, the flap (raised, its periosteum cut, drawn over, stitched). Shapes come from the kit (tools/surgery/closure.ts).
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { VisualState } from '../surgery/kit';
import { Part, Tool, toolQuat } from './instruments';
import { inside, solidity } from './player';
import type { LoadedKit } from './SurgeryLayer';
import { SURGERY_COLORS } from './systems';

const V = (a: readonly number[]) => new THREE.Vector3(a[0], a[1], a[2]);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const s01 = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const BUBBLES = 16;

export function ClosureParts({ loaded: { kit, arr }, cur }: { loaded: LoadedKit; cur: { current: VisualState } }) {
  const k = kit.closure!;
  const g = useMemo(() => {
    const f = (r: Parameters<typeof arr>[0]) => arr(r) as Float32Array, F = k.flap, C = F.cols, R = F.rows, n = C * R;
    const geo = (pos: Float32Array, tris: ArrayLike<number>) => {
      const x = new THREE.BufferGeometry();
      x.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      x.setIndex(Array.from(tris));
      x.computeVertexNormals();
      return x;
    };
    const rgba = (count: number, at: (i: number) => [THREE.Color, number]) => {
      const c = new Float32Array(4 * count);
      for (let i = 0; i < count; i++) {
        const [col, a] = at(i);
        c.set([col.r, col.g, col.b, a], 4 * i);
      }
      return new THREE.BufferAttribute(c, 4);
    };
    const gum = new THREE.Color(SURGERY_COLORS.mucosa), raw = new THREE.Color(SURGERY_COLORS.raw), deep = new THREE.Color(SURGERY_COLORS.deep), bone = new THREE.Color(SURGERY_COLORS.bone);
    const socket = geo(f(k.socket.pos).slice(), arr(k.socket.tris)), tone = f(k.socket.tone);
    socket.setAttribute('color', rgba(tone.length, (i) => [tone[i] > 0.5 ? raw.clone().lerp(bone, (tone[i] - 0.5) * 1.8) : deep.clone().lerp(raw, tone[i] * 2), 1]));
    const ca = f(k.cuff.alpha), cuff = geo(f(k.cuff.pos).slice(), arr(k.cuff.tris));
    cuff.setAttribute('color', rgba(ca.length, (i) => [gum, ca[i]]));
    const oa = f(k.outer.alpha), outer = geo(f(k.outer.pos).slice(), arr(k.outer.tris));
    outer.setAttribute('color', rgba(oa.length, (i) => [gum, oa[i]]));
    // the flap: outer face, inner face (periosteum), and the rim between them
    const face: number[] = [], rim: number[] = [];
    for (let i = 0; i < C - 1; i++) for (let j = 0; j < R - 1; j++) {
      const p = i * R + j, q = p + R;
      face.push(p, p + 1, q + 1, p, q + 1, q);
    }
    const loop = [...Array.from({ length: R }, (_, j) => j), ...Array.from({ length: C - 1 }, (_, i) => (i + 1) * R + R - 1), ...Array.from({ length: R - 1 }, (_, j) => (C - 1) * R + R - 2 - j)];
    for (let i = 0; i < loop.length - 1; i++) rim.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2);
    const skin = geo(new Float32Array(3 * n), face), lining = geo(new Float32Array(3 * n), face), edge = geo(new Float32Array(6 * loop.length), rim);
    lining.setAttribute('color', new THREE.BufferAttribute(new Float32Array(3 * n), 3));
    const sinus = geo(f(k.sinus.pos), arr(k.sinus.tris));
    const c = V(k.hole.centre);
    const ring = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 32 }, (_, i) => c.clone().add(new THREE.Vector3(Math.cos((i / 32) * 2 * Math.PI) * k.hole.rb, 0, Math.sin((i / 32) * 2 * Math.PI) * k.hole.ra))), true), 64, 0.022, 8, true);
    const score = new THREE.CatmullRomCurve3(k.scoreLine.map(V));
    return { socket, cuff, outer, skin, lining, edge, sinus, ring, loop, score, frames: f(F.frames), base: f(k.outer.pos), shift: f(k.outer.shift), n };
  }, [k, arr]);
  const mats = useMemo(() => {
    const m = (color: string, x: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.5, side: THREE.DoubleSide, forceSinglePass: true, ...x });
    return {
      socket: m('white', { vertexColors: true, roughness: 0.65, transparent: true }),
      gum: m('white', { vertexColors: true, transparent: true, alphaTest: 0.02, roughness: 0.42 }),
      skin: m(SURGERY_COLORS.mucosa, { roughness: 0.42, transparent: true }),
      lining: m('white', { vertexColors: true, roughness: 0.5, transparent: true }),
      edge: m(SURGERY_COLORS.raw, { transparent: true }),
      air: m(SURGERY_COLORS.sinusAir, { transparent: true, opacity: 0.28, depthWrite: false, side: THREE.FrontSide }),
      cave: m(SURGERY_COLORS.sinusLining, { side: THREE.BackSide }),
      ring: m(SURGERY_COLORS.spot, { transparent: true, depthTest: false, depthWrite: false }),
      bubble: m(SURGERY_COLORS.saline, { transparent: true, opacity: 0.55, roughness: 0.05, depthWrite: false, side: THREE.FrontSide }),
    };
  }, []);
  useEffect(
    () => () => {
      for (const x of [g.socket, g.cuff, g.outer, g.skin, g.lining, g.edge, g.sinus, g.ring]) x.dispose();
      for (const x of Object.values(mats)) x.dispose();
    },
    [g, mats],
  );
  const C = useMemo(() => ({ peri: new THREE.Color(SURGERY_COLORS.periosteum), raw: new THREE.Color(SURGERY_COLORS.raw), c: new THREE.Color() }), []);
  const q = useRef<Record<string, THREE.Object3D | null>>({});
  const ref = (n: string) => (el: THREE.Object3D | null) => void (q.current[n] = el);
  const last = useRef('');
  const v = useMemo(() => ({ m: new THREE.Matrix4(), p: new THREE.Vector3(), s: new THREE.Vector3(), id: new THREE.Quaternion() }), []);

  useFrame(({ clock }) => {
    const c = cur.current, F = k.flap, draw = c.draw ?? 0, score = c.score ?? 0, r = q.current, see = inside(c), o = 0.16 + 0.84 * solidity(c);
    const at = draw > 0 ? F.raise + draw * F.draw : c.flap * F.raise;
    const key = [at, score, o].map((x) => x.toFixed(4)).join();
    if (key !== last.current) {
      last.current = key;
      const k0 = Math.min(F.raise + F.draw - 1, Math.floor(at)), w = at - k0, size = 3 * g.n, a = k0 * size, b = a + size;
      const sp = g.skin.getAttribute('position').array as Float32Array, lp = g.lining.getAttribute('position').array as Float32Array, ep = g.edge.getAttribute('position').array as Float32Array;
      for (let i = 0; i < size; i++) sp[i] = mix(g.frames[a + i], g.frames[b + i], w);
      g.skin.computeVertexNormals();
      const nr = g.skin.getAttribute('normal').array as Float32Array, col = g.lining.getAttribute('color').array as Float32Array;
      // the cut in the periosteum gapes once the flap is pulled
      const gape = 1.1 + 2.6 * s01(0, 0.7, draw), cutTo = score > 0.98 ? 2 : s01(0.14, 0.86, score);
      for (let i = 0; i < g.n; i++) {
        const row = i % F.rows, open = score > 0.13 ? Math.exp(-(((row - F.score) / gape) ** 2)) * s01(0, 0.03, cutTo - Math.floor(i / F.rows) / (F.cols - 1)) : 0, thick = F.thick * (1 - 0.4 * open) * (1 - 0.3 * s01(0.1, 1, draw));
        for (let x = 0; x < 3; x++) lp[3 * i + x] = sp[3 * i + x] + F.inner * nr[3 * i + x] * thick;
        C.c.copy(C.peri).lerp(C.raw, open);
        col.set([C.c.r, C.c.g, C.c.b], 3 * i);
      }
      g.loop.forEach((id, i) => {
        for (let x = 0; x < 3; x++) {
          ep[6 * i + x] = sp[3 * id + x];
          ep[6 * i + 3 + x] = lp[3 * id + x];
        }
      });
      const op = g.outer.getAttribute('position').array as Float32Array;
      for (let i = 0; i < op.length; i++) op[i] = g.base[i] + g.shift[i] * s01(0, 1, draw);
      g.lining.computeVertexNormals();
      g.edge.computeVertexNormals();
      g.outer.computeVertexNormals();
      for (const x of [g.skin, g.lining, g.edge, g.outer]) x.getAttribute('position').needsUpdate = true;
      g.lining.getAttribute('color').needsUpdate = true;
      for (const x of [mats.socket, mats.gum, mats.skin, mats.lining, mats.edge]) {
        x.opacity = x === mats.socket ? Math.max(o, 0.55) : x !== mats.gum && draw > 0.5 ? Math.max(o, 0.5) : o;
        if (x.depthWrite !== o > 0.99) {
          x.depthWrite = o > 0.99;
          x.needsUpdate = true;
        }
      }
    }
    for (const n of ['lining', 'edge']) if (r[n]) r[n]!.visible = at > 0.001; // whole gum: nothing to see between flap and surroundings
    const shown = s01(0.02, 0.5, 1 - solidity(c)) * (see > 0.02 ? 1 : 0.6);
    mats.air.opacity = 0.3 * shown;
    if (r.air) r.air.visible = shown > 0.02;
    if (r.cave) r.cave.visible = solidity(c) > 0.5;
    mats.ring.opacity = 0.9 * shown * (1 - draw);
    if (r.ring) r.ring.visible = mats.ring.opacity > 0.02;
    // the nose test: bubbles from the hole, through the socket, out into the mouth
    const t = c.blow ?? 0, blowing = s01(0.06, 0.16, t) * s01(1, 0.9, t), bub = r.bubbles as THREE.InstancedMesh | null;
    if (bub) {
      bub.visible = blowing > 0.01;
      const from = V(k.hole.centre), out = V(k.out), along = V(k.along);
      for (let i = 0; bub.visible && i < BUBBLES; i++) {
        const f = (i / BUBBLES + clock.elapsedTime * 0.3) % 1, j = ((i * 0.618) % 1) - 0.5, l = ((i * 0.382) % 1) - 0.5;
        v.p.copy(from).add(v.s.set(0, 0.3 - 2.0 * f, 0)).addScaledVector(along, j * (0.3 + 0.5 * f)).addScaledVector(out, l * 0.3 + 0.35 * f * f);
        bub.setMatrixAt(i, v.m.compose(v.p, v.id, v.s.setScalar(blowing * (0.045 + 0.07 * ((i * 0.37) % 1)) * s01(0, 0.12, f) * s01(1, 0.85, f))));
      }
      if (bub.visible) bub.instanceMatrix.needsUpdate = true;
    }
    // the elevator under the flap: lifts it and holds it up until it is drawn over
    const lf = r.lifter;
    if (lf) {
      const fl = c.flap, here = s01(0, 0.06, fl) * (1 - s01(0.02, 0.14, Math.max(score, draw)));
      lf.visible = fl > 0.001 && here > 0.01;
      if (lf.visible) {
        const x = Math.min(k.lifter.length - 1.001, fl * (k.lifter.length - 1)), i = Math.floor(x), d = V(k.out).multiplyScalar(0.55).addScaledVector(V(k.along), 0.95).add(new THREE.Vector3(0, -0.55, 0)).normalize();
        lf.position.copy(V(k.lifter[i])).lerp(V(k.lifter[i + 1]), x - i).addScaledVector(d, 2.5 * (1 - here));
        lf.quaternion.copy(toolQuat(d, V(k.out)));
      }
    }
    const kn = r.knife;
    if (kn) {
      kn.visible = score > 0.001 && score < 0.999;
      if (kn.visible) {
        const f = s01(0.14, 0.86, score), tan = g.score.getTangentAt(Math.min(0.99, Math.max(0.01, f))), d = V(k.out).multiplyScalar(0.75).add(new THREE.Vector3(0, -1, 0)).addScaledVector(tan, 0.4).normalize();
        kn.position.copy(g.score.getPointAt(f)).addScaledVector(d, 2.4 * (1 - s01(0, 0.14, score) * s01(1, 0.88, score)));
        kn.quaternion.copy(toolQuat(d, tan));
      }
    }
  });
  const quiet = { raycast: () => null, frustumCulled: false };
  return (
    <group>
      <group userData={{ seen: 'socket' }}>
        <mesh geometry={g.socket} material={mats.socket} {...quiet} />
        <mesh geometry={g.cuff} material={mats.gum} {...quiet} />
      </group>
      <group userData={{ seen: 'sinus' }}>
        <mesh ref={ref('air')} geometry={g.sinus} material={mats.air} {...quiet} />
        <mesh ref={ref('cave')} geometry={g.sinus} material={mats.cave} {...quiet} />
        <mesh ref={ref('ring')} geometry={g.ring} material={mats.ring} renderOrder={5} {...quiet} />
        <instancedMesh ref={ref('bubbles')} args={[undefined, mats.bubble, BUBBLES]} renderOrder={4} {...quiet}>
          <sphereGeometry args={[1, 18, 12]} />
        </instancedMesh>
      </group>
      <mesh geometry={g.outer} material={mats.gum} userData={{ seen: 'outer' }} {...quiet} />
      <group userData={{ seen: 'flap' }}>
        <mesh geometry={g.skin} material={mats.skin} {...quiet} />
        <mesh ref={ref('lining')} geometry={g.lining} material={mats.lining} {...quiet} />
        <mesh ref={ref('edge')} geometry={g.edge} material={mats.edge} {...quiet} />
      </group>
      <Tool ref={ref('lifter')} seen="elevator">
        <Part name="molt.body" />
      </Tool>
      <Tool ref={ref('knife')} seen="scalpel">
        <Part name="scalpel.blade" />
        <Part name="scalpel.handle" />
      </Tool>
    </group>
  );
}

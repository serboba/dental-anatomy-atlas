// The abscess beside a lower molar: swollen mucosa with a real cut in it, the pus behind it, the clamp, the rinsing and the
// drain. Shapes come from the kit (tools/surgery/abscess.ts), what happens when from abscessPhase (src/surgery/motion.ts).
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { VisualState } from '../surgery/kit';
import { abscessPhase } from '../surgery/motion';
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
const DROPS = 7, JET = 12;
/** the stream down the gum: points along and across it */
const SL = 30, SW = 14;
const plain = (color: string, rest: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.5, side: THREE.DoubleSide, forceSinglePass: true, ...rest });

export function AbscessParts({ loaded: { kit, arr }, tooth, cur }: { loaded: LoadedKit; tooth: THREE.BufferGeometry; cur: { current: VisualState } }) {
  const ab = kit.abscess!;
  const g = useMemo(() => {
    const f = (r: Parameters<typeof arr>[0]) => arr(r) as Float32Array, sh = ab.sheet, h = ab.hollow, n = sh.lip.length;
    const geo = (count: number, tris: ArrayLike<number>) => {
      const x = new THREE.BufferGeometry();
      x.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * count), 3));
      x.setIndex(new THREE.BufferAttribute(Uint32Array.from(tris), 1));
      return x;
    };
    const sheet = geo(n, arr(sh.tris));
    sheet.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(3 * n), 3));
    sheet.setAttribute('color', new THREE.BufferAttribute(new Float32Array(4 * n), 4));
    // the two walls of the cut: from each lip inwards
    const seam = arr(ab.seam), m = seam.length / 2, wt: number[] = [];
    for (const s of [0, 1]) for (let i = 0; i < m - 1; i++) {
      const a = 2 * (s * m + i);
      wt.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    const wall = geo(4 * m, wt);
    const floor = geo(h.flat.length, arr(h.tris)), pus = geo(h.flat.length, arr(h.tris));
    (floor.getAttribute('position').array as Float32Array).set(f(h.inner));
    floor.computeVertexNormals();
    const st: number[] = [];
    for (let i = 0; i < SL - 1; i++) for (let k = 0; k < SW - 1; k++) st.push(i * SW + k, i * SW + k + 1, (i + 1) * SW + k, i * SW + k + 1, (i + 1) * SW + k + 1, (i + 1) * SW + k);
    const stream = geo(SL * SW, st);
    const pulp = tooth.clone();
    pulp.setIndex(Array.from(arr(ab.source.pulp)));
    pulp.computeVertexNormals();
    const track = new THREE.TubeGeometry(new THREE.LineCurve3(V(ab.source.apex), V(ab.source.hole)), 4, 0.055, 12);
    // the drain: a flat rubber strip with ridges along it
    const gr = f(ab.drain.strip), W = ab.drain.cols - 1, rows = gr.length / 3 / (W + 1), pos: number[] = [], ix: number[] = [], side = V(ab.drain.side);
    const pt = (i: number, k: number) => new THREE.Vector3().fromArray(gr, 3 * (Math.min(rows - 1, Math.max(0, i)) * (W + 1) + k));
    for (let i = 0; i < rows; i++) for (const top of [1, -1]) for (let k = 0; k <= W; k++) {
      const n = new THREE.Vector3().crossVectors(side, pt(i + 1, k).sub(pt(i - 1, k))).normalize();
      pos.push(...pt(i, k).addScaledVector(n, top * 0.016 + 0.012 * Math.cos((k / W) * 10 * Math.PI)).toArray());
    }
    const R = 2 * (W + 1);
    for (let i = 0; i < rows - 1; i++) {
      for (const o of [0, W + 1]) for (let k = 0; k < W; k++) ix.push(i * R + o + k, i * R + o + k + 1, (i + 1) * R + o + k, i * R + o + k + 1, (i + 1) * R + o + k + 1, (i + 1) * R + o + k);
      for (const k of [0, W]) ix.push(i * R + k, i * R + W + 1 + k, (i + 1) * R + k, i * R + W + 1 + k, (i + 1) * R + W + 1 + k, (i + 1) * R + k);
    }
    const drain = new THREE.BufferGeometry();
    drain.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    drain.setIndex(ix);
    drain.computeVertexNormals();
    const thread = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ab.drain.stitch.map(V), false, 'centripetal'), 60, 0.016, 8);
    // the knot, beside the strip, with its two cut ends
    const kp = V(ab.drain.stitch[1]).addScaledVector(V(ab.out), 0.025), end = (x: number, y: number) => kp.clone().addScaledVector(side, x).addScaledVector(V(ab.out), 0.05).add(new THREE.Vector3(0, y, 0));
    const ends = [end(-0.1, 0.13), end(-0.15, -0.06)].map((e) => new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(kp, kp.clone().lerp(e, 0.5).addScaledVector(V(ab.out), 0.03), e), 10, 0.013, 8));
    return { kp, ends, sheet, wall, floor, pus, stream, pulp, track, drain, thread, flat: f(sh.flat), full: f(sh.full), n0: f(sh.nFlat), n1: f(sh.nFull), lip: f(sh.lip), alpha: f(sh.alpha), seam, m, inner: f(h.inner), t0: f(h.flat), t1: f(h.full) };
  }, [ab, arr, tooth]);
  const mats = useMemo(
    () => ({
      sheet: plain('white', { vertexColors: true, transparent: true, alphaTest: 0.02, roughness: 0.42 }),
      wall: plain(SURGERY_COLORS.raw),
      floor: plain(SURGERY_COLORS.deep),
      pus: plain(SURGERY_COLORS.pus, { roughness: 0.28 }),
      film: plain(SURGERY_COLORS.pus, { roughness: 0.28, transparent: true }),
      thread: plain(SURGERY_COLORS.suture),
      barrel: plain(SURGERY_COLORS.frosted, { roughness: 0.15, transparent: true, opacity: 0.35, depthWrite: false }),
      plastic: plain(SURGERY_COLORS.plastic),
      drop: plain(SURGERY_COLORS.pus, { roughness: 0.2, transparent: true }),
      water: plain(SURGERY_COLORS.saline, { roughness: 0.05, transparent: true, opacity: 0.5, depthWrite: false }),
      jetwater: plain(SURGERY_COLORS.saline, { roughness: 0.1, transparent: true, opacity: 0.55, depthWrite: false }),
      pulp: plain(SURGERY_COLORS.deadPulp),
      drain: plain(SURGERY_COLORS.drain, { roughness: 0.55 }),
    }),
    [],
  );
  useEffect(
    () => () => {
      for (const x of [g.sheet, g.wall, g.floor, g.pus, g.stream, g.pulp, g.track, g.drain, g.thread, ...g.ends]) x.dispose();
      for (const x of Object.values(mats)) x.dispose();
    },
    [g, mats],
  );
  const C = useMemo(() => ({ gum: new THREE.Color(SURGERY_COLORS.mucosa), sore: new THREE.Color(SURGERY_COLORS.raw), dead: new THREE.Color(SURGERY_COLORS.deadPulp), pus: new THREE.Color(SURGERY_COLORS.pus), water: new THREE.Color(SURGERY_COLORS.saline), filled: new THREE.Color(SURGERY_COLORS.gutta), c: new THREE.Color() }), []);
  const q = useRef<Record<string, THREE.Object3D | null>>({});
  const ref = (k: string) => (el: THREE.Object3D | null) => void (q.current[k] = el);
  const last = useRef('');
  const v = useMemo(() => ({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), s: new THREE.Vector3(), p: new THREE.Vector3(), id: new THREE.Quaternion() }), []);

  useFrame(({ clock }) => {
    const c = cur.current, ph = abscessPhase(c), time = clock.elapsedTime, o = 0.2 + 0.8 * solidity(c), see = inside(c), r = q.current;
    const key = [ph.swell, ph.open, ph.pus, o].map((x) => x.toFixed(4)).join();
    if (key !== last.current) {
      last.current = key;
      const pos = g.sheet.getAttribute('position').array as Float32Array, nrm = g.sheet.getAttribute('normal').array as Float32Array, col = g.sheet.getAttribute('color').array as Float32Array;
      for (let i = 0; i < g.lip.length; i++) {
        let up = 0;
        for (let k = 0; k < 3; k++) {
          const a = 3 * i + k;
          pos[a] = mix(g.flat[a], g.full[a], ph.swell);
          nrm[a] = mix(g.n0[a], g.n1[a], ph.swell);
          up += (g.full[a] - g.flat[a]) ** 2;
        }
        pos[3 * i + 1] += g.lip[i] * ph.open;
        C.c.copy(C.gum).lerp(C.sore, Math.min(1, Math.sqrt(up) / 0.42) * (0.16 + 0.4 * ph.swell));
        col.set([C.c.r, C.c.g, C.c.b, g.alpha[i]], 4 * i);
      }
      const w = g.wall.getAttribute('position').array as Float32Array;
      g.seam.forEach((id, i) => {
        for (let k = 0; k < 3; k++) {
          w[6 * i + k] = pos[3 * id + k];
          w[6 * i + 3 + k] = pos[3 * id + k] - nrm[3 * id + k] * kit.abscess!.skin;
        }
      });
      const pp = g.pus.getAttribute('position').array as Float32Array;
      for (let i = 0; i < g.t0.length; i++) for (let k = 0; k < 3; k++) pp[3 * i + k] = g.inner[3 * i + k] + ab.out[k] * (0.004 + mix(g.t0[i], g.t1[i], ph.swell) * Math.max(0, ph.pus));
      for (const x of [g.sheet, g.wall, g.pus]) x.getAttribute('position').needsUpdate = true;
      g.sheet.getAttribute('normal').needsUpdate = g.sheet.getAttribute('color').needsUpdate = true;
      g.wall.computeVertexNormals();
      g.pus.computeVertexNormals();
      mats.sheet.opacity = o;
      const solid = o > 0.99;
      if (mats.sheet.depthWrite !== solid) {
        mats.sheet.depthWrite = solid;
        mats.sheet.needsUpdate = true;
      }
    }
    if (r.wall) r.wall.visible = ph.open > 0.002 && o > 0.9;
    if (r.floor) r.floor.visible = o > 0.9;
    if (r.pus) r.pus.visible = ph.pus > 0.01;
    // looking inside, the pus is glass: the root behind it stays visible. Emptied, only a thin trace is left on the wall.
    mats.film.opacity = Math.min(1 - 0.5 * see, s01(0, 0.3, ph.pus));
    mats.water.color.copy(C.pus).lerp(C.water, s01(0.2, 0.75, c.rinse ?? 0)); // comes back cloudy, then clear
    const cured = c.cause ?? 0;
    mats.pulp.color.copy(C.dead).lerp(C.filled, s01(0.35, 0.9, cured));
    if (r.pulp) r.pulp.visible = see > 0.02;
    if (r.source) r.source.visible = see > 0.02 && cured < 0.98;
    if (r.lesion) r.lesion.scale.setScalar(Math.max(0.01, (1 - 0.35 * ph.drained) * (1 - s01(0.2, 1, cured))));

    // pus (and later the saline) on its way down from the cut
    const along = (f: number, out: THREE.Vector3) => {
      const x = Math.min(10.999, Math.max(0, f * 11)), i = Math.floor(x), a = ab.flow[0], b = ab.flow[1];
      for (const [k, ax] of (['x', 'y', 'z'] as const).entries()) out[ax] = mix(mix(b[i][k], b[i + 1][k], x - i), mix(a[i][k], a[i + 1][k], x - i), ph.swell);
      return out;
    };
    // one wet stream with slow waves running down it, and a few thicker lumps in it
    const rinsing = (c.rinse ?? 0) > 0.16, water = s01(0.16, 0.24, c.rinse ?? 0) * s01(0.88, 0.8, c.rinse ?? 0), much = Math.max(ph.flowing, water);
    const sd = V(ab.drain.side), ow = V(ab.out);
    const stream = r.stream as THREE.Mesh | null;
    if (stream) {
      stream.visible = much > 0.01;
      stream.material = rinsing ? mats.water : mats.pus;
      if (stream.visible) {
        const a = g.stream.getAttribute('position').array as Float32Array;
        for (let i = 0; i < SL; i++) {
          const f = (i / (SL - 1)) * 0.95 * (0.55 + 0.45 * Math.min(1, much * 1.6)), w = (0.2 - 0.07 * f + 0.022 * Math.sin(9 * f - time * 1.7) + 0.014 * Math.sin(23 * f - time * 2.3)) * (0.3 + 0.7 * much) * s01(-0.12, 0.1, f) * Math.sqrt(1 - s01(0.8, 0.95, f) ** 2 * 0.98);
          along(f, v.p).addScaledVector(sd, 0.03 * Math.sin(6 * f - time * 0.8));
          for (let k = 0; k < SW; k++) {
            const x = (2 * k) / (SW - 1) - 1, h = Math.sqrt(1 - x * x) * 0.055 * much * (1 + 0.45 * Math.sin(13 * f - time * 2.6 + 1.5 * x)) * s01(-0.05, 0.08, f) - 0.022;
            for (const [n, ax] of (['x', 'y', 'z'] as const).entries()) a[3 * (i * SW + k) + n] = v.p[ax] + sd[ax] * x * w + ow[ax] * h;
          }
        }
        g.stream.getAttribute('position').needsUpdate = true;
        g.stream.computeVertexNormals();
      }
    }
    const drops = r.drops as THREE.InstancedMesh | null;
    if (drops) {
      drops.visible = ph.flowing > 0.01;
      for (let i = 0; drops.visible && i < DROPS; i++) {
        const f = (i / DROPS + time * 0.11) % 1, k = ph.flowing * (0.03 + 0.02 * ((i * 0.37) % 1)) * s01(0, 0.15, f) * s01(0.95, 0.75, f);
        along(0.93 * f, v.p).addScaledVector(sd, (((i * 0.618) % 1) - 0.5) * 0.2).addScaledVector(ow, 0.012);
        drops.setMatrixAt(i, v.m.compose(v.p, v.id, v.s.set(1.3 * k, 1.8 * k, k)));
      }
      drops.instanceMatrix.needsUpdate = true;
    }
    const mouth = V(ab.mouth[1]).lerp(V(ab.mouth[0]), ph.swell), out = V(ab.out), side = V(ab.drain.side), up = new THREE.Vector3(0, 1, 0);
    // the clamp
    const cl = r.clamp;
    if (cl) {
      cl.visible = ph.place > 0.005;
      if (cl.visible) {
        const d = V(ab.clamp.dir), back = ph.place < 1 ? mix(4.5, ab.clamp.depth, ph.place) : mix(ab.clamp.depth, 0, ph.place - 1);
        cl.position.copy(V(ab.clamp.rest)).addScaledVector(d, back);
        const ax = V(ab.clamp.turns[ph.turned]);
        cl.quaternion.copy(toolQuat(d, new THREE.Vector3().crossVectors(ax, d)));
        const a = (ab.clamp.degrees * ph.wide * Math.PI) / 180;
        r.ca?.rotation.set(0, 0, a);
        r.cb?.rotation.set(0, 0, -a);
      }
    }
    // rinsing: the syringe at the front end of the cut, the suction below it
    const rin = c.rinse ?? 0, on = rin > 0.001 && rin < 0.999, come = s01(0, 0.16, rin) * s01(1, 0.86, rin);
    if (r.syringe) {
      r.syringe.visible = on;
      const d = out.clone().multiplyScalar(0.62).addScaledVector(side, 0.72).addScaledVector(up, 0.3).normalize();
      r.syringe.position.copy(mouth).addScaledVector(side, 0.22).addScaledVector(d, -0.14 + 3 * (1 - come));
      r.syringe.quaternion.copy(toolQuat(d, up));
    }
    const jet = r.jet as THREE.InstancedMesh | null;
    if (jet) {
      const k0 = s01(0.16, 0.24, rin) * s01(0.86, 0.78, rin);
      jet.visible = on && k0 > 0.01;
      for (let i = 0; jet.visible && i < JET; i++) {
        const f = (i / JET + time * 0.55) % 1;
        along(f, v.p).addScaledVector(side, (((i * 0.618) % 1) - 0.5) * 0.5).addScaledVector(out, 0.02);
        const k = k0 * 0.034 * s01(0, 0.1, f) * s01(1, 0.75, f);
        jet.setMatrixAt(i, v.m.compose(v.p, v.id, v.s.set(k, 1.5 * k, 0.8 * k)));
      }
      jet.instanceMatrix.needsUpdate = true;
    }
    if (r.suction) {
      const sp = c.spread ?? 0, here = Math.max(come, s01(0.2, 0.3, sp) * s01(1, 0.95, sp));
      r.suction.visible = here > 0.01;
      const d = out.clone().multiplyScalar(0.72).addScaledVector(side, 0.62).addScaledVector(up, -0.12).normalize();
      r.suction.position.copy(along(0.92, v.p)).addScaledVector(d, 0.06 + 3 * (1 - here));
      r.suction.quaternion.copy(toolQuat(d, up));
    }
    if (r.thread) r.thread.visible = c.sutures > 0.5 && (c.cause ?? 0) < 0.02;
    if (r.drain) {
      const t = c.drain ?? 0;
      r.drain.visible = t > 0.01 && (c.cause ?? 0) < 0.02;
      r.drain.position.copy(out).multiplyScalar(1.5 * (1 - s01(0, 0.85, t)));
    }
  });

  const quiet = { raycast: () => null };
  return (
    <group>
      <mesh geometry={g.sheet} material={mats.sheet} frustumCulled={false} {...quiet} userData={{ seen: 'sheet' }} />
      <group userData={{ seen: 'abscess' }}>
        <mesh ref={ref('wall')} geometry={g.wall} material={mats.wall} frustumCulled={false} {...quiet} />
        <mesh ref={ref('floor')} geometry={g.floor} material={mats.floor} {...quiet} />
        <mesh ref={ref('pus')} geometry={g.pus} material={mats.film} frustumCulled={false} {...quiet} />
        <mesh ref={ref('stream')} geometry={g.stream} material={mats.pus} frustumCulled={false} {...quiet} />
        <mesh ref={ref('pulp')} geometry={g.pulp} material={mats.pulp} {...quiet} />
        <group ref={ref('source')}>
          <mesh geometry={g.track} material={mats.pus} {...quiet} />
          <mesh ref={ref('lesion')} position={V(ab.source.apex)} material={mats.pus} {...quiet}>
            <sphereGeometry args={[0.17, 24, 16]} />
          </mesh>
        </group>
        <instancedMesh ref={ref('drops')} args={[undefined, mats.drop, DROPS]} frustumCulled={false} {...quiet}>
          <sphereGeometry args={[1, 14, 10]} />
        </instancedMesh>
        <instancedMesh ref={ref('jet')} args={[undefined, mats.water, JET]} frustumCulled={false} {...quiet}>
          <sphereGeometry args={[1, 12, 8]} />
        </instancedMesh>
        <group ref={ref('thread')}>
          <mesh geometry={g.thread} material={mats.thread} {...quiet} />
          <mesh position={g.kp} scale={[1, 0.8, 1]} material={mats.thread} {...quiet}>
            <sphereGeometry args={[0.038, 16, 12]} />
          </mesh>
          {g.ends.map((e, i) => (
            <mesh key={i} geometry={e} material={mats.thread} {...quiet} />
          ))}
        </group>
        <mesh ref={ref('drain')} geometry={g.drain} material={mats.drain} {...quiet} />
      </group>
      <Tool ref={ref('clamp')} seen="clamp">
        {(['a', 'b'] as const).map((h) => (
          <group key={h} ref={ref(`c${h}`)} position={[0, 2.1, 0]}>
            <group position={[0, -2.1, 0]}>
              <Part name={`hemostat.${h}`} />
            </group>
          </group>
        ))}
        <Part name="hemostat.joint" />
      </Tool>
      <Tool ref={ref('syringe')} seen="syringe">
        {/* a plastic syringe with a thin blunt tube: nothing like the one for the anaesthetic */}
        <mesh position={[0, 0.8, 0]} material={mats.plastic} {...quiet}>
          <cylinderGeometry args={[0.045, 0.045, 1.6, 16]} />
        </mesh>
        <mesh position={[0, 1.72, 0]} material={mats.plastic} {...quiet}>
          <cylinderGeometry args={[0.17, 0.09, 0.34, 20]} />
        </mesh>
        <mesh position={[0, 3.3, 0]} material={mats.jetwater} {...quiet}>
          <cylinderGeometry args={[0.52, 0.52, 2.6, 32]} />
        </mesh>
        <mesh position={[0, 4.4, 0]} material={mats.barrel} {...quiet}>
          <cylinderGeometry args={[0.6, 0.6, 5, 32, 1, true]} />
        </mesh>
        <mesh position={[0, 1.9, 0]} material={mats.barrel} {...quiet}>
          <cylinderGeometry args={[0.6, 0.17, 0.12, 32]} />
        </mesh>
        <mesh position={[0, 5.8, 0]} material={mats.plastic} {...quiet}>
          <cylinderGeometry args={[0.5, 0.5, 2.4, 24]} />
        </mesh>
      </Tool>
      <Tool ref={ref('suction')} seen="suction">
        <Part name="suction.body" />
      </Tool>
    </group>
  );
}

// The socket of an extracted tooth, shaped from the tooth itself: a gum cuff that follows the real gum surface round the
// tooth's neck, rolls over into the socket, and the socket's walls — the root's own cross-sections, 0.3 mm wider (the
// ligament space). Fine and smooth where the source meshes are coarse; drawn over the hole the kit cut into them.
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';

const A = 72; // points round the neck
const smooth = (a: number[], n: number) => {
  let r = a;
  for (let it = 0; it < n; it++) r = r.map((v, i) => (r[(i + A - 1) % A] + 2 * v + r[(i + 1) % A]) / 4);
  return r;
};

export interface SocketShape {
  /** cuff + walls (vertex colours: gum → raw → deep red) */
  surface: THREE.BufferGeometry;
  /** the blood clot that fills it (top at rest height) */
  clot: THREE.BufferGeometry;
  /** the gum margin round the neck, a closed smooth line */
  rim: THREE.Vector3[];
  axis: THREE.Vector3;
  tooth: THREE.BufferGeometry;
}

/** The gum without what lies closer than `gap` to the tooth at its neck: cut finely, so nothing sticks out from under the
 *  cuff into the socket. */
export function trimGum(gum: THREE.BufferGeometry, tooth: THREE.BufferGeometry, keepTri: (t: number) => boolean, s: SocketShape, gap = 0.06): THREE.BufferGeometry {
  const p = gum.getAttribute('position'), nr = gum.getAttribute('normal'), ix = gum.getIndex()!;
  const c = s.rim.reduce((t, v) => t.add(v), new THREE.Vector3()).divideScalar(s.rim.length);
  const X = new THREE.Vector3(1, 0, 0).projectOnPlane(s.axis).normalize(), Y = new THREE.Vector3().crossVectors(s.axis, X);
  const rimR = Array.from({ length: 72 }, () => 0);
  const polar = (v: THREE.Vector3) => {
    const d = v.clone().sub(c), x = d.dot(X), y = d.dot(Y);
    return { a: ((Math.atan2(y, x) / (2 * Math.PI)) * 72 + 72) % 72, r: Math.hypot(x, y), h: d.dot(s.axis) };
  };
  const rimH = Array.from({ length: 72 }, () => NaN);
  for (const v of s.rim) {
    const q = polar(v);
    rimH[Math.floor(q.a) % 72] = q.h;
    rimR[Math.floor(q.a) % 72] = Math.max(rimR[Math.floor(q.a) % 72], q.r);
  }
  for (let i = 0; i < 72; i++) if (!rimR[i]) rimR[i] = Math.max(rimR[(i + 71) % 72], rimR[(i + 1) % 72]);
  for (let it = 0; it < 4; it++) for (let i = 0; i < 72; i++) if (Number.isNaN(rimH[i])) rimH[i] = rimH[(i + 71) % 72];
  const R = Math.max(...rimR);
  const gone = (v: THREE.Vector3) => {
    const q = polar(v);
    // (only near the margin: on the steep cheek side the gum below stays)
    return q.h < 0.6 && q.h > rimH[Math.floor(q.a) % 72] - 0.05 && q.r < rimR[Math.floor(q.a) % 72] + gap;
  };
  const keep: number[] = [], pos: number[] = [], nor: number[] = [];
  const put = (a: THREE.Vector3, na: THREE.Vector3) => (pos.push(a.x, a.y, a.z), nor.push(na.x, na.y, na.z));
  // where the root bulges through the model's gum, the gum is lifted over it
  const tb = new MeshBVH(tooth.clone().toNonIndexed() as THREE.BufferGeometry), hit = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 };
  const up = new THREE.Vector3(0.31, 0.83, 0.47).normalize();
  const over = (v: THREE.Vector3) => {
    const out = v.clone().sub(c).addScaledVector(s.axis, -v.clone().sub(c).dot(s.axis)).normalize(), q = v.clone();
    if (tb.closestPointToPoint(q, hit)!.distance > 0.2) return q;
    for (let i = 0; i < 40 && (tb.raycast(new THREE.Ray(q, up), THREE.DoubleSide).length % 2 === 1 || tb.closestPointToPoint(q, hit)!.distance < 0.015); i++) q.addScaledVector(out, 0.01);
    return q;
  };
  const split = (v: THREE.Vector3[], n: THREE.Vector3[]) => {
    const l = [v[0].distanceTo(v[1]), v[1].distanceTo(v[2]), v[2].distanceTo(v[0])], m = Math.max(...l);
    if (m < 0.04) {
      if (gone(v[0].clone().add(v[1]).add(v[2]).divideScalar(3))) return;
      const w = v.map(over);
      // (a piece deep in the root is not gum over it)
      if (w.some((q, k) => q.distanceTo(w[(k + 1) % 3]) > 0.1 || tb.raycast(new THREE.Ray(q, up), THREE.DoubleSide).length % 2 === 1)) return;
      for (let k = 0; k < 3; k++) put(w[k], n[k]);
      return;
    }
    const e = l.indexOf(m), a = e, b = (e + 1) % 3, o = (e + 2) % 3;
    const mv = v[a].clone().lerp(v[b], 0.5), mn = n[a].clone().lerp(n[b], 0.5).normalize();
    split([v[a], mv, v[o]], [n[a], mn, n[o]]);
    split([mv, v[b], v[o]], [mn, n[b], n[o]]);
  };
  for (let t = 0; t < ix.count / 3; t++) {
    const id = [0, 1, 2].map((k) => ix.getX(3 * t + k));
    const v = id.map((i) => new THREE.Vector3().fromBufferAttribute(p, i));
    const near = v.some((x) => x.distanceTo(c) < R + gap + 0.5) && Math.min(...v.map((x) => polar(x).r)) < R + gap;
    if (!near) {
      if (keepTri(t)) {
        keep.push(...id);
        continue;
      }
      // left out by the kit: for good (the upper gum), unless it is the gum over this root
      if (v[0].clone().add(v[1]).add(v[2]).divideScalar(3).distanceTo(c) > 0.9) continue;
    }
    split(v, id.map((i) => new THREE.Vector3().fromBufferAttribute(nr, i)));
  }
  const n0 = p.count, g = new THREE.BufferGeometry();
  const P = new Float32Array(n0 * 3 + pos.length), N = new Float32Array(n0 * 3 + pos.length);
  for (let i = 0; i < n0; i++) {
    P.set([p.getX(i), p.getY(i), p.getZ(i)], 3 * i);
    N.set([nr.getX(i), nr.getY(i), nr.getZ(i)], 3 * i);
  }
  P.set(pos, 3 * n0);
  N.set(nor, 3 * n0);
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  g.setIndex([...keep, ...Array.from({ length: pos.length / 3 }, (_, i) => n0 + i)]);
  return g;
}

export function socketShape(tooth: THREE.BufferGeometry, gum: THREE.BufferGeometry, axis: THREE.Vector3, colors: { gum: string; raw: string; deep: string }, /** only this many rows of the wall below the margin: the kit brings the rest (two roots) */ cuff = 0): SocketShape {
  const tb = new MeshBVH(tooth.clone().toNonIndexed() as THREE.BufferGeometry), gb = new MeshBVH(gum.clone().toNonIndexed() as THREE.BufferGeometry);
  const p = tooth.getAttribute('position');
  const pts = Array.from({ length: p.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(p, i));
  const h = (v: THREE.Vector3) => v.dot(axis);
  const lo = Math.min(...pts.map(h)), hi = Math.max(...pts.map(h));
  const X = new THREE.Vector3(1, 0, 0).projectOnPlane(axis).normalize(), Y = new THREE.Vector3().crossVectors(axis, X);
  const dir = (k: number) => X.clone().multiplyScalar(Math.cos((2 * Math.PI * k) / A)).addScaledVector(Y, Math.sin((2 * Math.PI * k) / A));
  // the root's centre line: middle of the points near each height
  const L = 26;
  const mid = Array.from({ length: L + 1 }, (_, i) => {
    const s = lo + ((hi - lo) * i) / L;
    const near = pts.filter((v) => Math.abs(h(v) - s) < (hi - lo) / L);
    const c = near.reduce((t, v) => t.add(v), new THREE.Vector3()).divideScalar(Math.max(1, near.length));
    return near.length > 3 ? c.addScaledVector(axis, s - h(c)) : null;
  });
  for (let i = 0; i <= L; i++) mid[i] ??= mid.slice(i).find(Boolean) ?? mid[i - 1];
  const centre = (s: number) => {
    const x = Math.min(L - 1e-6, Math.max(0, ((s - lo) / (hi - lo)) * L)), i = Math.floor(x);
    return mid[i]!.clone().lerp(mid[i + 1]!, x - i).addScaledVector(axis, 0);
  };
  const ray = new THREE.Ray();
  const radius = (s: number, k: number) => {
    ray.origin.copy(centre(s));
    ray.direction.copy(dir(k));
    const hits = tb.raycast(ray, THREE.DoubleSide);
    return hits.length ? Math.max(...hits.map((x) => x.distance)) : 0.02;
  };
  // how high the gum stands at a distance `out` from the tooth, seen along the axis (its own surface, not the tooth's)
  const gumAt = (k: number, s0: number, r: number) => {
    ray.origin.copy(centre(s0)).addScaledVector(dir(k), r).addScaledVector(axis, hi + 0.5 - s0);
    ray.direction.copy(axis).negate();
    const x = gb.raycastFirst(ray, THREE.DoubleSide);
    return x ? h(x.point) : NaN;
  };
  // the margin: first guess half way, then where the gum's surface meets the tooth
  let s0 = lo + (hi - lo) * 0.6;
  let top: number[] = [];
  for (let it = 0; it < 4; it++) {
    top = Array.from({ length: A }, (_, k) => gumAt(k, s0, radius(s0, k) + 0.05));
    const ok = top.filter((v) => Number.isFinite(v) && v > lo + (hi - lo) * 0.3 && v < hi);
    const m = ok.sort((a, b) => a - b)[ok.length >> 1] ?? s0;
    top = top.map((v) => (Number.isFinite(v) && Math.abs(v - m) < 0.35 ? v : m));
    s0 = m;
  }
  const level = smooth(top, 6);
  const rad = smooth(Array.from({ length: A }, (_, k) => radius(level[k], k)), 3);
  // rows of the surface, from the outside of the cuff over its rim down to the root tip
  type Row = { v: THREE.Vector3[]; c: THREE.Color };
  const cGum = new THREE.Color(colors.gum), cRaw = new THREE.Color(colors.raw), cDeep = new THREE.Color(colors.deep);
  const rows: Row[] = [];
  // the cuff walks outwards over the gum's own surface (also down its steep cheek side), ring by ring
  const hitInfo = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 };
  const start = Array.from({ length: A }, (_, k) => centre(level[k]).addScaledVector(dir(k), rad[k] + 0.03));
  const rings: { v: THREE.Vector3[]; n: THREE.Vector3[] }[] = [];
  const gp = gb.geometry.getAttribute('position');
  const normalAt = (f: number, out: THREE.Vector3) => {
    const t = new THREE.Triangle(...([0, 1, 2].map((c) => new THREE.Vector3().fromBufferAttribute(gp, 3 * f + c)) as [THREE.Vector3, THREE.Vector3, THREE.Vector3]));
    t.getNormal(out);
    return out;
  };
  let at = start.map((v) => v.clone());
  const STEP = 0.05, NR = 8;
  // where the root bulges through the model's gum, the gum goes over it
  const inTooth = (v: THREE.Vector3) => tb.raycast(new THREE.Ray(v, new THREE.Vector3(0.31, 0.83, 0.47).normalize()), THREE.DoubleSide).length % 2 === 1;
  const over = (q: THREE.Vector3, n: THREE.Vector3) => {
    for (let i = 0; i < 30 && (inTooth(q) || tb.closestPointToPoint(q, hitInfo)!.distance < 0.02); i++) q.addScaledVector(n, 0.012);
    return q;
  };
  for (let r = 0; r < NR; r++) {
    const v: THREE.Vector3[] = [], n: THREE.Vector3[] = [];
    for (let k = 0; k < A; k++) {
      gb.closestPointToPoint(at[k], hitInfo);
      const q = hitInfo.point.clone(), nn = normalAt(hitInfo.faceIndex, new THREE.Vector3());
      if (nn.dot(axis) + nn.dot(dir(k)) < 0) nn.negate();
      if (r > 0) over(q, nn);
      // out of the gum: up, or away from the tooth
      if (nn.dot(axis) + nn.dot(dir(k)) < 0) nn.negate();
      v.push(q);
      n.push(nn);
    }
    // even out along the ring
    for (let it = 0; it < 3; it++) {
      const c = v.map((x) => x.clone()), m = n.map((x) => x.clone());
      for (let k = 0; k < A; k++) {
        v[k].copy(c[(k + A - 1) % A]).add(c[(k + 1) % A]).addScaledVector(c[k], 2).multiplyScalar(0.25);
        n[k].copy(m[(k + A - 1) % A]).add(m[(k + 1) % A]).addScaledVector(m[k], 2).normalize();
      }
    }
    if (r > 0) for (let k = 0; k < A; k++) over(v[k], n[k]);
    rings.push({ v, n });
    at = v.map((q, k) => {
      // outwards and down, along the surface: over the crest it runs out, on the steep cheek side it runs down
      const t = dir(k).sub(axis);
      t.addScaledVector(n[k], -t.dot(n[k]));
      return q.clone().addScaledVector(t.normalize(), STEP);
    });
  }
  // outermost first; it swells a little towards the margin and dips under the gum at its outer edge
  for (let r = NR - 1; r >= 0; r--) {
    const lift = r === NR - 1 ? -0.03 : r === NR - 2 ? 0.0 : 0.012 + 0.014 * (1 - r / NR);
    rows.push({ v: rings[r].v.map((q, k) => q.clone().addScaledVector(rings[r].n[k], lift)), c: cGum });
  }
  const rim = Array.from({ length: A }, (_, k) => centre(level[k]).addScaledVector(dir(k), rad[k] + 0.012).addScaledVector(axis, 0.006));
  rows.push({ v: rim.map((v) => v.clone()), c: cGum.clone().lerp(cRaw, 0.45) });
  const N = 20;
  let prev = rad.slice();
  for (let j = 1; j <= (cuff || N); j++) {
    const t = j / N;
    const v: THREE.Vector3[] = [], now: number[] = [];
    const raw = smooth(Array.from({ length: A }, (_, k) => radius(level[k] + (lo + 0.02 - level[k]) * t, k)), 2);
    for (let k = 0; k < A; k++) {
      const s = level[k] + (lo - level[k]) * t;
      const r = Math.min(prev[k] + 0.01, raw[k]) * (j === N ? 0.15 : 1) + (cuff ? 0.008 + 0.04 * (j / cuff) ** 3 : 0.008); // (a cuff's lower edge goes behind the wall)
      now.push(r);
      v.push(centre(s).addScaledVector(dir(k), r));
    }
    prev = now;
    rows.push({ v, c: t < 0.12 ? cGum.clone().lerp(cRaw, 0.45 + (0.55 * t) / 0.12) : cRaw.clone().lerp(cDeep, Math.min(1, (t - 0.12) / 0.5)) });
  }
  const pos: number[] = [], col: number[] = [], ix: number[] = [];
  for (const r of rows) for (const q of r.v) {
    pos.push(q.x, q.y, q.z);
    col.push(r.c.r, r.c.g, r.c.b);
  }
  for (let j = 0; j < rows.length - 1; j++)
    for (let k = 0; k < A; k++) {
      const a = j * A + k, b = j * A + ((k + 1) % A);
      ix.push(a, b, b + A, a, b + A, a + A);
    }
  const surface = new THREE.BufferGeometry();
  surface.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  surface.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  surface.setIndex(ix);
  surface.computeVertexNormals();
  // the clot: a slightly hollow top a little below the margin
  const cp: number[] = [], ci: number[] = [];
  const Lc = 4, R = 7; // wall row it touches, rings
  const wall = rows[Math.min(rows.length - 1, NR + 1 + Lc)].v;
  const c = wall.reduce((t, v) => t.add(v), new THREE.Vector3()).divideScalar(A);
  for (let r = 0; r <= R; r++)
    for (let k = 0; k < A; k++) {
      const f = r / R, q = c.clone().lerp(wall[k], f * 1.02);
      q.addScaledVector(axis, 0.06 * f * f - 0.05 + 0.012 * Math.sin(k * 0.7 + r) * (1 - f));
      cp.push(q.x, q.y, q.z);
      if (r < R) {
        const a = r * A + k, b = r * A + ((k + 1) % A);
        ci.push(a, b, b + A, a, b + A, a + A);
      }
    }
  const clot = new THREE.BufferGeometry();
  clot.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3));
  // facing out of the socket, whichever way round the rings run
  const up3 = [0, 1, 2].map((i) => new THREE.Vector3().fromArray(cp, 3 * ci[ci.length - 6 + i]));
  if (new THREE.Triangle(up3[0], up3[1], up3[2]).getNormal(new THREE.Vector3()).dot(axis) < 0) ci.reverse();
  clot.setIndex(ci);
  clot.computeVertexNormals();
  // smooth over its middle, where the rings shrink to a point
  const cn = clot.getAttribute('normal') as THREE.BufferAttribute, nv = new THREE.Vector3();
  for (let r = 0; r < 4; r++) for (let k = 0; k < A; k++) {
    nv.fromBufferAttribute(cn, r * A + k);
    if (nv.dot(axis) < 0) nv.negate();
    nv.lerp(axis, 1 - r / 4).normalize();
    cn.setXYZ(r * A + k, nv.x, nv.y, nv.z);
  }
  return { surface, clot, rim, axis, tooth };
}

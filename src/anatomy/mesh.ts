// Discrete surface meshes for surgery planning: welding, local refinement, connectivity, geodesic distances,
// regions, their boundaries, and splitting along a cut. Plain arrays, no three.js, so the tools (Node) and the
// app can share it. Positions are atlas cm.

export interface TriMesh {
  /** xyz per vertex */
  pos: number[];
  /** three vertex indices per triangle */
  tris: number[];
}

export const vcount = (m: TriMesh) => m.pos.length / 3;
export const tcount = (m: TriMesh) => m.tris.length / 3;
export const vget = (m: TriMesh, i: number): [number, number, number] => [m.pos[3 * i], m.pos[3 * i + 1], m.pos[3 * i + 2]];

const sub = (a: number[], b: number[]) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const dist = (a: ArrayLike<number>, b: ArrayLike<number>) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Merge vertices closer than eps (cm); drops triangles that become degenerate. */
export function weld(pos: ArrayLike<number>, tris: ArrayLike<number>, eps = 1e-5): TriMesh & { map: number[]; tmap: number[] } {
  const grid = new Map<string, number[]>();
  const out: number[] = [];
  const map: number[] = [];
  const key = (x: number, y: number, z: number) => `${Math.round(x / eps)},${Math.round(y / eps)},${Math.round(z / eps)}`;
  for (let i = 0; i < pos.length / 3; i++) {
    const x = pos[3 * i], y = pos[3 * i + 1], z = pos[3 * i + 2];
    const k = key(x, y, z);
    let hit = -1;
    for (const j of grid.get(k) ?? []) if (Math.abs(out[3 * j] - x) <= eps && Math.abs(out[3 * j + 1] - y) <= eps && Math.abs(out[3 * j + 2] - z) <= eps) hit = j;
    if (hit < 0) {
      hit = out.length / 3;
      out.push(x, y, z);
      grid.set(k, [...(grid.get(k) ?? []), hit]);
    }
    map.push(hit);
  }
  const t: number[] = [];
  const tmap: number[] = []; // kept triangle → its index in the input
  for (let i = 0; i < tris.length; i += 3) {
    const a = map[tris[i]], b = map[tris[i + 1]], c = map[tris[i + 2]];
    if (a !== b && b !== c && a !== c) {
      t.push(a, b, c);
      tmap.push(i / 3);
    }
  }
  return { pos: out, tris: t, map, tmap };
}

/** Keep only some triangles (and the vertices they use). Returns the new mesh and old→new vertex ids. */
export function submesh(m: TriMesh, keepTri: (t: number) => boolean): TriMesh & { vmap: Map<number, number>; tmap: number[] } {
  const vmap = new Map<number, number>();
  const pos: number[] = [], tris: number[] = [], tmap: number[] = [];
  for (let t = 0; t < tcount(m); t++) {
    if (!keepTri(t)) continue;
    tmap.push(t);
    for (let k = 0; k < 3; k++) {
      const v = m.tris[3 * t + k];
      if (!vmap.has(v)) {
        vmap.set(v, pos.length / 3);
        pos.push(m.pos[3 * v], m.pos[3 * v + 1], m.pos[3 * v + 2]);
      }
      tris.push(vmap.get(v)!);
    }
  }
  return { pos, tris, vmap, tmap };
}

/** Midpoint subdivision (each triangle → 4), shared edges share their midpoint, so the result stays connected. */
export function subdivide(m: TriMesh, levels = 1): TriMesh {
  let cur: TriMesh = { pos: [...m.pos], tris: [...m.tris] };
  for (let l = 0; l < levels; l++) {
    const pos = [...cur.pos];
    const mid = new Map<string, number>();
    const midpoint = (a: number, b: number) => {
      const k = a < b ? `${a}_${b}` : `${b}_${a}`;
      let i = mid.get(k);
      if (i === undefined) {
        i = pos.length / 3;
        pos.push((pos[3 * a] + pos[3 * b]) / 2, (pos[3 * a + 1] + pos[3 * b + 1]) / 2, (pos[3 * a + 2] + pos[3 * b + 2]) / 2);
        mid.set(k, i);
      }
      return i;
    };
    const tris: number[] = [];
    for (let t = 0; t < cur.tris.length; t += 3) {
      const [a, b, c] = [cur.tris[t], cur.tris[t + 1], cur.tris[t + 2]];
      const ab = midpoint(a, b), bc = midpoint(b, c), ca = midpoint(c, a);
      tris.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
    }
    cur = { pos, tris };
  }
  return cur;
}

/** Area-weighted vertex normals (follow the triangles' winding). */
export function vertexNormals(m: TriMesh): number[] {
  const n = new Array(m.pos.length).fill(0);
  for (let t = 0; t < m.tris.length; t += 3) {
    const [a, b, c] = [m.tris[t], m.tris[t + 1], m.tris[t + 2]];
    const f = cross(sub(vget(m, b), vget(m, a)), sub(vget(m, c), vget(m, a)));
    for (const v of [a, b, c]) for (let k = 0; k < 3; k++) n[3 * v + k] += f[k];
  }
  for (let i = 0; i < n.length; i += 3) {
    const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1;
    n[i] /= l;
    n[i + 1] /= l;
    n[i + 2] /= l;
  }
  return n;
}

/** Signed volume (positive when the winding points outwards on a closed mesh). */
export function signedVolume(m: TriMesh): number {
  let v = 0;
  for (let t = 0; t < m.tris.length; t += 3) {
    const a = vget(m, m.tris[t]), b = vget(m, m.tris[t + 1]), c = vget(m, m.tris[t + 2]);
    v += a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
  }
  return v / 6;
}

/** Vertex → neighbouring vertices (with edge lengths). */
export function neighbours(m: TriMesh): { v: number; w: number }[][] {
  const out: { v: number; w: number }[][] = Array.from({ length: vcount(m) }, () => []);
  const seen = new Set<string>();
  for (let t = 0; t < m.tris.length; t += 3)
    for (let k = 0; k < 3; k++) {
      const a = m.tris[t + k], b = m.tris[t + ((k + 1) % 3)];
      const key = a < b ? `${a}_${b}` : `${b}_${a}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const w = dist(vget(m, a), vget(m, b));
      out[a].push({ v: b, w });
      out[b].push({ v: a, w });
    }
  return out;
}

/** Multi-source Dijkstra along the edges: distance (cm) and which source is nearest, per vertex. */
export function geodesic(adj: { v: number; w: number }[][], sources: Map<number, number>, allowed?: (v: number) => boolean): { d: Float64Array; src: Int32Array } {
  const n = adj.length;
  const d = new Float64Array(n).fill(Infinity);
  const src = new Int32Array(n).fill(-1);
  // binary heap of [dist, vertex]
  const heap: [number, number][] = [];
  const push = (x: [number, number]) => {
    heap.push(x);
    let i = heap.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p][0] <= heap[i][0]) break;
      [heap[p], heap[i]] = [heap[i], heap[p]];
      i = p;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let s = i;
        if (l < heap.length && heap[l][0] < heap[s][0]) s = l;
        if (r < heap.length && heap[r][0] < heap[s][0]) s = r;
        if (s === i) break;
        [heap[s], heap[i]] = [heap[i], heap[s]];
        i = s;
      }
    }
    return top;
  };
  for (const [v, label] of sources) {
    if (allowed && !allowed(v)) continue;
    d[v] = 0;
    src[v] = label;
    push([0, v]);
  }
  while (heap.length) {
    const [dv, v] = pop();
    if (dv > d[v]) continue;
    for (const { v: u, w } of adj[v]) {
      if (allowed && !allowed(u)) continue;
      const nd = dv + w;
      if (nd < d[u]) {
        d[u] = nd;
        src[u] = src[v];
        push([nd, u]);
      }
    }
  }
  return { d, src };
}

/** Connected components of a vertex subset. */
export function components(adj: { v: number; w: number }[][], inSet: (v: number) => boolean): number[][] {
  const seen = new Uint8Array(adj.length);
  const out: number[][] = [];
  for (let s = 0; s < adj.length; s++) {
    if (seen[s] || !inSet(s)) continue;
    const comp: number[] = [];
    const stack = [s];
    seen[s] = 1;
    while (stack.length) {
      const v = stack.pop()!;
      comp.push(v);
      for (const { v: u } of adj[v])
        if (!seen[u] && inSet(u)) {
          seen[u] = 1;
          stack.push(u);
        }
    }
    out.push(comp);
  }
  return out;
}

/** Boundary edges of a triangle subset: edges used by exactly one triangle of the subset, oriented as in that
 *  triangle. `other` tells whether a triangle outside the subset shares the edge (inner boundary) or not (open). */
export function boundary(m: TriMesh, inSet: (t: number) => boolean): { a: number; b: number; tri: number; other: number }[] {
  const owner = new Map<string, { a: number; b: number; tris: number[] }>();
  for (let t = 0; t < tcount(m); t++)
    for (let k = 0; k < 3; k++) {
      const a = m.tris[3 * t + k], b = m.tris[3 * t + ((k + 1) % 3)];
      const key = a < b ? `${a}_${b}` : `${b}_${a}`;
      const e = owner.get(key) ?? { a, b, tris: [] };
      e.tris.push(t);
      owner.set(key, e);
    }
  const out: { a: number; b: number; tri: number; other: number }[] = [];
  for (const e of owner.values()) {
    const ins = e.tris.filter(inSet);
    if (ins.length !== 1) continue;
    const t = ins[0];
    const outs = e.tris.filter((x) => !inSet(x));
    // orientation from the inside triangle
    let a = e.a, b = e.b;
    for (let k = 0; k < 3; k++) if (m.tris[3 * t + k] === e.b && m.tris[3 * t + ((k + 1) % 3)] === e.a) [a, b] = [e.b, e.a];
    out.push({ a, b, tri: t, other: outs.length ? outs[0] : -1 });
  }
  return out;
}

/** Order edges into chains (open polylines or closed loops) by following shared vertices. */
export function chains(edges: { a: number; b: number }[]): number[][] {
  const next = new Map<number, number[]>();
  const deg = new Map<number, number>();
  for (const { a, b } of edges) {
    next.set(a, [...(next.get(a) ?? []), b]);
    next.set(b, [...(next.get(b) ?? []), a]);
    deg.set(a, (deg.get(a) ?? 0) + 1);
    deg.set(b, (deg.get(b) ?? 0) + 1);
  }
  const used = new Set<string>();
  const k = (a: number, b: number) => (a < b ? `${a}_${b}` : `${b}_${a}`);
  const out: number[][] = [];
  // start at open ends first, then loops
  const starts = [...deg.entries()].sort((x, y) => (x[1] === 1 ? 0 : 1) - (y[1] === 1 ? 0 : 1) || x[0] - y[0]).map(([v]) => v);
  for (const s of starts) {
    for (const first of next.get(s) ?? []) {
      if (used.has(k(s, first))) continue;
      const path = [s];
      let prev = s, cur = first;
      used.add(k(s, first));
      for (;;) {
        path.push(cur);
        const cand = (next.get(cur) ?? []).filter((x) => !used.has(k(cur, x)));
        if (!cand.length) break;
        const nx = cand[0];
        used.add(k(cur, nx));
        prev = cur;
        cur = nx;
        if (cur === s) {
          path.push(cur);
          break;
        }
      }
      void prev;
      out.push(path);
    }
  }
  return out;
}

/** Split the mesh along a chain of edges: triangles in `side` get their own copies of the chain's vertices
 *  (except the chain's two ends, which stay shared so the piece stays attached there). Returns old→new map. */
export function splitAlong(m: TriMesh, chain: number[], side: (t: number) => boolean, keepEnds = true): Map<number, number> {
  const inner = keepEnds && chain[0] !== chain[chain.length - 1] ? chain.slice(1, -1) : chain;
  const dup = new Map<number, number>();
  for (const v of new Set(inner)) {
    dup.set(v, vcount(m));
    m.pos.push(m.pos[3 * v], m.pos[3 * v + 1], m.pos[3 * v + 2]);
  }
  for (let t = 0; t < tcount(m); t++) {
    if (!side(t)) continue;
    for (let k = 0; k < 3; k++) {
      const v = m.tris[3 * t + k];
      if (dup.has(v)) m.tris[3 * t + k] = dup.get(v)!;
    }
  }
  return dup;
}

/** Laplacian smoothing of a per-vertex scalar over the mesh graph. */
export function smoothScalar(adj: { v: number; w: number }[][], f: Float64Array, iters = 3, fixed?: (v: number) => boolean): Float64Array {
  let cur = f;
  for (let it = 0; it < iters; it++) {
    const nx = new Float64Array(cur.length);
    for (let v = 0; v < cur.length; v++) {
      if (fixed?.(v) || !adj[v].length) {
        nx[v] = cur[v];
        continue;
      }
      let s = cur[v], n = 1;
      for (const { v: u } of adj[v]) {
        s += cur[u];
        n++;
      }
      nx[v] = s / n;
    }
    cur = nx;
  }
  return cur;
}

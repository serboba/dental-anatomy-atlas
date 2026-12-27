// The maxillary sinus, derived from the atlas model (no free model has it: the maxilla mesh is a solid block).
// The sinus is the hollow of the maxilla's body: every point inside the maxilla that keeps a bony wall of WALL to
// the bone's surface and a margin to the tooth roots, as one connected space, smoothed. Checked against the
// literature (an adult maxillary sinus holds about 10–20 ml; ~35 mm high, ~25 mm wide, ~35–40 mm long).
// Marked schematic wherever it is shown.
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import type { Model } from '../scene/model.ts';

export interface SinusOpts {
  side: 'left' | 'right';
  /** voxel size (cm) */
  h?: number;
  /** bony wall kept to the maxilla's surface (cm) */
  wall?: number;
  /** margin kept to the roots (cm) */
  rootMargin?: number;
  /** the sinus ends in front at this plane (point + normal pointing forward along the arch): it reaches the canine
   *  region at most (the incisor region has no sinus) */
  front?: { point: THREE.Vector3; normal: THREE.Vector3 };
  /** a tooth lost long ago: its place counts as bone, and the sinus has grown down into it, to the height `floor`.
   *  `surface`: the bone's outer surface with the socket closed (walls are measured to it) */
  lost?: { id: string; floor: number; surface: MeshBVH };
}

export interface Sinus {
  pos: number[];
  tris: number[];
  /** cm³ = ml */
  volume: number;
  size: { height: number; width: number; length: number };
  inside: (p: THREE.Vector3) => boolean;
  /** signed distance-like field: > 0 inside the sinus (voxel units, smoothed) */
  field: (p: THREE.Vector3) => number;
  bvh: MeshBVH;
}

export function deriveSinus(m: Model, o: SinusOpts): Sinus {
  const h = o.h ?? 0.05;
  const WALL = o.wall ?? 0.15;
  const ROOT = o.rootMargin ?? 0.05;
  const sx = o.side === 'left' ? 1 : -1;
  const maxId = `maxilla_${o.side}`;
  const mb = m.bvh(maxId);
  const teeth = m.structures.filter((s) => s.fdi && [1, 2].includes(Math.floor(s.fdi / 10)) && s.side === o.side && s.id !== o.lost?.id).map((s) => m.bvh(s.id));
  // the body of the maxilla (left side; mirrored for the right)
  const X0 = 0.6, X1 = 4.2, Y0 = o.lost ? 0.5 : 0.9, Y1 = 4.2, Z0 = -0.4, Z1 = 4.4;
  const nx = Math.round((X1 - X0) / h), ny = Math.round((Y1 - Y0) / h), nz = Math.round((Z1 - Z0) / h);
  const idx = (i: number, j: number, k: number) => (k * ny + j) * nx + i;
  const P = (i: number, j: number, k: number) => new THREE.Vector3(sx * (X0 + (i + 0.5) * h), Y0 + (j + 0.5) * h, Z0 + (k + 0.5) * h);
  const N = nx * ny * nz;
  // inside the maxilla / a tooth: crossings of vertical rays (parity)
  const columns = (bvhs: MeshBVH[]) => {
    const inside = new Uint8Array(N);
    const ray = new THREE.Ray();
    for (let k = 0; k < nz; k++)
      for (let i = 0; i < nx; i++) {
        const base = P(i, 0, k);
        for (const b of bvhs) {
          ray.set(new THREE.Vector3(base.x, Y0 - 3, base.z), new THREE.Vector3(0, 1, 0));
          const hits = b.raycast(ray, THREE.DoubleSide).map((x) => x.point.y).sort((a, c) => a - c);
          for (let j = 0; j < ny; j++) {
            const y = Y0 + (j + 0.5) * h;
            let c = 0;
            for (const hy of hits) if (hy < y) c++;
            if (c % 2) inside[idx(i, j, k)] = 1;
          }
        }
      }
    return inside;
  };
  const inMax = columns([mb]);
  const inTooth = columns(teeth);
  const lostB = o.lost ? m.bvh(o.lost.id) : null;
  const inLost = lostB ? columns([lostB]) : null;
  const surface = o.lost?.surface ?? mb;
  const tmp = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 };
  let occ = new Float32Array(N);
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const q = idx(i, j, k);
        if (inTooth[q]) continue;
        const p = P(i, j, k);
        // (the lost tooth and the thin gap round it are bone now)
        if (!inMax[q] && !(lostB && (inLost![q] || (p.y > o.lost!.floor && (lostB.closestPointToPoint(p, tmp), tmp.distance < 0.06))))) continue;
        if (o.lost && p.y < o.lost.floor) continue;
        surface.closestPointToPoint(p, tmp);
        if (tmp.distance < WALL) continue;
        if (o.front && p.clone().sub(o.front.point).dot(o.front.normal) > 0) continue;
        let nearRoot = false;
        for (const b of teeth) {
          b.closestPointToPoint(p, tmp);
          if (tmp.distance < ROOT) nearRoot = true;
        }
        if (!nearRoot) occ[q] = 1;
      }
  // keep the largest connected space
  const largest = (a: Float32Array, thr = 0.5) => {
    const lab = new Int32Array(N).fill(-1);
    let best = -1, bestN = 0;
    const stack: number[] = [];
    for (let s = 0; s < N; s++) {
      if (a[s] < thr || lab[s] >= 0) continue;
      let n = 0;
      lab[s] = s;
      stack.push(s);
      while (stack.length) {
        const q = stack.pop()!;
        n++;
        const i = q % nx, j = Math.floor(q / nx) % ny, k = Math.floor(q / (nx * ny));
        for (const [di, dj, dk] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
          const ii = i + di, jj = j + dj, kk = k + dk;
          if (ii < 0 || jj < 0 || kk < 0 || ii >= nx || jj >= ny || kk >= nz) continue;
          const r = idx(ii, jj, kk);
          if (a[r] >= thr && lab[r] < 0) {
            lab[r] = s;
            stack.push(r);
          }
        }
      }
      if (n > bestN) [best, bestN] = [s, n];
    }
    const out = new Float32Array(N);
    for (let q = 0; q < N; q++) if (lab[q] === best) out[q] = 1;
    return out;
  };
  occ = largest(occ);
  // smooth: box blur (3 passes) — never outside the allowed space
  const allowed = occ.slice();
  const blur = (a: Float32Array) => {
    let b = a;
    for (const [di, dj, dk] of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) {
      const c = new Float32Array(N);
      for (let k = 0; k < nz; k++)
        for (let j = 0; j < ny; j++)
          for (let i = 0; i < nx; i++) {
            let s = 0;
            for (let t = -1; t <= 1; t++) {
              const ii = i + di * t, jj = j + dj * t, kk = k + dk * t;
              if (ii < 0 || jj < 0 || kk < 0 || ii >= nx || jj >= ny || kk >= nz) continue;
              s += b[idx(ii, jj, kk)];
            }
            c[idx(i, j, k)] = s / 3;
          }
      b = c;
    }
    return b;
  };
  let f = occ;
  for (let it = 0; it < 3; it++) f = blur(f);
  for (let q = 0; q < N; q++) if (!allowed[q] && f[q] > 0.49) f[q] = 0.49;
  const solid = largest(f);
  for (let q = 0; q < N; q++) if (!solid[q]) f[q] = Math.min(f[q], 0.49);

  // volume
  let vox = 0;
  const lo = new THREE.Vector3(Infinity, Infinity, Infinity), hi = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++)
        if (f[idx(i, j, k)] >= 0.5) {
          vox++;
          const p = P(i, j, k);
          lo.min(p);
          hi.max(p);
        }

  // surface nets on the 0.5 level
  const val = (i: number, j: number, k: number) => (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz ? 0 : f[idx(i, j, k)]);
  const vid = new Int32Array((nx + 1) * (ny + 1) * (nz + 1)).fill(-1);
  const cidx = (i: number, j: number, k: number) => (k * (ny + 1) + j) * (nx + 1) + i;
  const pos: number[] = [];
  // cell (i,j,k) spans voxel centres i-1..i, j-1..j, k-1..k
  for (let k = 0; k <= nz; k++)
    for (let j = 0; j <= ny; j++)
      for (let i = 0; i <= nx; i++) {
        let inN = 0;
        const c = new THREE.Vector3();
        let cn = 0;
        const corners: [number, number, number, number][] = [];
        for (let t = 0; t < 8; t++) {
          const ci = i - 1 + (t & 1), cj = j - 1 + ((t >> 1) & 1), ck = k - 1 + ((t >> 2) & 1);
          const v = val(ci, cj, ck);
          corners.push([ci, cj, ck, v]);
          if (v >= 0.5) inN++;
        }
        if (inN === 0 || inN === 8) continue;
        // average of the edge crossings
        for (const [a, b] of [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]) {
          const A = corners[a], B = corners[b];
          if ((A[3] >= 0.5) === (B[3] >= 0.5)) continue;
          const s = (0.5 - A[3]) / (B[3] - A[3]);
          c.add(P(A[0], A[1], A[2]).lerp(P(B[0], B[1], B[2]), s));
          cn++;
        }
        c.divideScalar(cn);
        vid[cidx(i, j, k)] = pos.length / 3;
        pos.push(c.x, c.y, c.z);
      }
  const tris: number[] = [];
  // one quad per voxel edge whose ends differ; wound so that the normal points out of the sinus
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const a = val(i, j, k) >= 0.5;
        for (const [di, dj, dk] of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) {
          const b = val(i + di, j + dj, k + dk) >= 0.5;
          if (a === b) continue;
          // the 4 cells sharing the edge between voxel (i,j,k) and its neighbour: cell corner index = voxel + 1
          const cells: [number, number, number][] =
            di ? [[i + 1, j, k], [i + 1, j + 1, k], [i + 1, j + 1, k + 1], [i + 1, j, k + 1]]
            : dj ? [[i, j + 1, k], [i, j + 1, k + 1], [i + 1, j + 1, k + 1], [i + 1, j + 1, k]]
            : [[i, j, k + 1], [i + 1, j, k + 1], [i + 1, j + 1, k + 1], [i, j + 1, k + 1]];
          const q = cells.map(([ci, cj, ck]) => vid[cidx(ci, cj, ck)]);
          if (q.some((x) => x < 0)) continue;
          const flip = (a ? 1 : 0) ^ (sx < 0 && di ? 1 : 0);
          if (flip) tris.push(q[0], q[1], q[2], q[0], q[2], q[3]);
          else tris.push(q[0], q[2], q[1], q[0], q[3], q[2]);
        }
      }
  // relax the vertices a little (Laplacian, 4 passes), keeping the shape
  const nb: Set<number>[] = Array.from({ length: pos.length / 3 }, () => new Set());
  for (let t = 0; t < tris.length; t += 3)
    for (let e = 0; e < 3; e++) {
      nb[tris[t + e]].add(tris[t + ((e + 1) % 3)]);
      nb[tris[t + ((e + 1) % 3)]].add(tris[t + e]);
    }
  for (let it = 0; it < 4; it++) {
    const np = pos.slice();
    for (let v = 0; v < nb.length; v++) {
      if (!nb[v].size) continue;
      for (let c = 0; c < 3; c++) {
        let s = 0;
        for (const w of nb[v]) s += pos[3 * w + c];
        np[3 * v + c] = pos[3 * v + c] * 0.5 + (s / nb[v].size) * 0.5;
      }
    }
    pos.splice(0, pos.length, ...np);
  }
  // fix winding so that normals point outwards (positive signed volume)
  let sv = 0;
  for (let t = 0; t < tris.length; t += 3) {
    const a = new THREE.Vector3().fromArray(pos, 3 * tris[t]), b = new THREE.Vector3().fromArray(pos, 3 * tris[t + 1]), c = new THREE.Vector3().fromArray(pos, 3 * tris[t + 2]);
    sv += a.dot(b.clone().cross(c)) / 6;
  }
  if (sv < 0) for (let t = 0; t < tris.length; t += 3) [tris[t + 1], tris[t + 2]] = [tris[t + 2], tris[t + 1]];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(tris);
  const bvh = new MeshBVH(g);
  const field = (p: THREE.Vector3) => {
    const i = Math.floor((sx * p.x - X0) / h), j = Math.floor((p.y - Y0) / h), k = Math.floor((p.z - Z0) / h);
    return val(i, j, k);
  };
  return {
    pos,
    tris,
    volume: vox * h ** 3,
    size: { height: hi.y - lo.y + h, width: Math.abs(hi.x - lo.x) + h, length: hi.z - lo.z + h },
    inside: (p) => field(p) >= 0.5,
    field,
    bvh,
  };
}

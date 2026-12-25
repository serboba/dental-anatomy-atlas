// The cut surfaces of a section (guides.ts `cut`): each cut structure's mesh is sliced at the plane x = X — in the pose it
// is in, so also while the jaw moves — and the outline is filled with one flat colour.
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';

interface Welded {
  pos: Float32Array;
  /** triangles over welded vertices */
  tri: Uint32Array;
}
const cache = new WeakMap<THREE.BufferGeometry, Welded>();
function weld(g: THREE.BufferGeometry): Welded {
  let w = cache.get(g);
  if (w) return w;
  const p = g.getAttribute('position'), ix = g.getIndex();
  const ids = new Map<string, number>(), pos: number[] = [], map = new Uint32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const k = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    let id = ids.get(k);
    if (id === undefined) {
      ids.set(k, (id = pos.length / 3));
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
    }
    map[i] = id;
  }
  const n = ix ? ix.count : p.count;
  const tri = new Uint32Array(n);
  for (let i = 0; i < n; i++) tri[i] = map[ix ? ix.getX(i) : i];
  w = { pos: new Float32Array(pos), tri };
  cache.set(g, w);
  return w;
}

/** Closed outlines (z, y) of a mesh moved by M where it meets the plane x = X. */
function slice(w: Welded, M: THREE.Matrix4, X: number): THREE.Vector2[][] {
  const e = M.elements, n = w.pos.length / 3;
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = e[0] * w.pos[3 * i] + e[4] * w.pos[3 * i + 1] + e[8] * w.pos[3 * i + 2] + e[12] - X;
  const pt = new Map<number, THREE.Vector2>(), next = new Map<number, number[]>();
  const cross = (a: number, b: number) => {
    const lo = Math.min(a, b), hi = Math.max(a, b), k = lo * n + hi;
    if (!pt.has(k)) {
      const t = x[lo] / (x[lo] - x[hi]);
      const [px, py, pz] = [0, 1, 2].map((c) => w.pos[3 * lo + c] + (w.pos[3 * hi + c] - w.pos[3 * lo + c]) * t);
      pt.set(k, new THREE.Vector2(e[2] * px + e[6] * py + e[10] * pz + e[14], e[1] * px + e[5] * py + e[9] * pz + e[13]));
    }
    return k;
  };
  const link = (a: number, b: number) => {
    if (a === b) return;
    next.set(a, [...(next.get(a) ?? []), b]);
    next.set(b, [...(next.get(b) ?? []), a]);
  };
  for (let t = 0; t < w.tri.length; t += 3) {
    const a = w.tri[t], b = w.tri[t + 1], c = w.tri[t + 2];
    const sa = x[a] >= 0, sb = x[b] >= 0, sc = x[c] >= 0;
    if (sa === sb && sb === sc) continue;
    const [p, q, r] = sa === sb ? [c, a, b] : sa === sc ? [b, a, c] : [a, b, c];
    link(cross(p, q), cross(p, r));
  }
  const used = new Set<number>(), loops: THREE.Vector2[][] = [];
  for (const start of pt.keys()) {
    if (used.has(start)) continue;
    const loop: THREE.Vector2[] = [];
    let k: number | undefined = start;
    while (k !== undefined && !used.has(k)) {
      used.add(k);
      loop.push(pt.get(k)!);
      k = (next.get(k) ?? []).find((m) => !used.has(m));
    }
    if (loop.length > 5 && Math.abs(THREE.ShapeUtils.area(loop)) > 0.004) loops.push(loop);
  }
  return loops;
}

function contains(poly: THREE.Vector2[], p: THREE.Vector2) {
  let r = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) if (poly[i].y > p.y !== poly[j].y > p.y && p.x < ((poly[j].x - poly[i].x) * (p.y - poly[i].y)) / (poly[j].y - poly[i].y) + poly[i].x) r = !r;
  return r;
}

export interface CutItem {
  id: string;
  geometry: THREE.BufferGeometry;
  matrix: THREE.Matrix4;
  color: string;
}
const MAX = 6000;
/** Fills the sections of `items` at x = X (seen from +x). Later items lie on top of earlier ones. */
export function CutCaps({ items, x }: { items: CutItem[]; x: number }) {
  return (
    <>
      {items.map((it, i) => (
        <Cap key={it.id} item={it} x={x} lift={0.004 * i} />
      ))}
    </>
  );
}
function Cap({ item, x, lift }: { item: CutItem; x: number; lift: number }) {
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX * 9), 3));
    g.setDrawRange(0, 0);
    return g;
  }, []);
  const edge = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX * 6), 3));
    g.setDrawRange(0, 0);
    return g;
  }, []);
  const mats = useMemo(() => {
    const c = new THREE.Color(item.color);
    return { fill: new THREE.MeshBasicMaterial({ color: c.clone().multiplyScalar(0.9), side: THREE.DoubleSide }), line: new THREE.LineBasicMaterial({ color: c.clone().multiplyScalar(0.45) }) };
  }, [item.color]);
  useEffect(() => () => [geo, edge].forEach((g) => g.dispose()), [geo, edge]);
  useEffect(() => () => [mats.fill, mats.line].forEach((m) => m.dispose()), [mats]);
  const last = useRef('');
  useFrame(() => {
    const key = item.matrix.elements.map((v) => v.toFixed(4)).join();
    if (key === last.current) return;
    last.current = key;
    const loops = slice(weld(item.geometry), item.matrix, x).sort((a, b) => Math.abs(THREE.ShapeUtils.area(b)) - Math.abs(THREE.ShapeUtils.area(a)));
    // even depth of nesting = solid, odd = a hollow in it
    const depth = loops.map((l, i) => loops.slice(0, i).filter((o) => contains(o, l[0])).length);
    const P = geo.getAttribute('position') as THREE.BufferAttribute, E = edge.getAttribute('position') as THREE.BufferAttribute;
    let n = 0, m = 0;
    loops.forEach((l, i) => {
      if (depth[i] % 2) return;
      const holes = loops.filter((h, k) => depth[k] === depth[i] + 1 && contains(l, h[0]));
      const all = [l, ...holes].flat();
      const X = x + 0.003 + lift;
      for (const f of THREE.ShapeUtils.triangulateShape(l, holes)) {
        if (n + 3 > MAX * 3) break;
        for (const k of f) P.setXYZ(n++, X, all[k].y, all[k].x);
      }
      for (const o of [l, ...holes])
        o.forEach((a, k) => {
          const b = o[(k + 1) % o.length];
          if (m + 2 > MAX * 2 || a.distanceTo(b) > 0.4) return;
          E.setXYZ(m++, X + 0.002, a.y, a.x);
          E.setXYZ(m++, X + 0.002, b.y, b.x);
        });
    });
    P.needsUpdate = E.needsUpdate = true;
    geo.setDrawRange(0, n);
    edge.setDrawRange(0, m);
  });
  return (
    <>
      <mesh geometry={geo} material={mats.fill} raycast={() => null} frustumCulled={false} />
      <lineSegments geometry={edge} material={mats.line} raycast={() => null} frustumCulled={false} />
    </>
  );
}

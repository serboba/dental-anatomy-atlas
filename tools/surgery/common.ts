// Small pieces shared by the procedure builders (extraction.ts, filling.ts).
import * as THREE from 'three';
import type { Model } from '../scene/model.ts';

/** The gingiva split into the lower gum (kept) and the upper gum (dropped: the model's gum is one mesh for both
 *  jaws and its mouth is closed, so the upper gum would hide the lower field). A triangle belongs to the jaw of its
 *  nearest tooth. `alsoDrop`: further triangles to drop (e.g. those running through an extracted tooth). */
export const lowerGum = (m: Model, alsoDrop: Set<number> = new Set()) => jawGum(m, 'lower', alsoDrop);
/** The same for either jaw. */
export function jawGum(m: Model, jaw: 'upper' | 'lower', alsoDrop: Set<number>) {
  const g = m.geometries.get('gingiva')!;
  const p = g.getAttribute('position'), ix = g.getIndex()!;
  const cen = Object.entries(m.toothCentres()).map(([k, v]) => ({ upper: Math.floor(+k / 10) <= 2, c: new THREE.Vector3(...v) }));
  const drop: number[] = [], mine: number[] = [];
  const c = new THREE.Vector3(), v = new THREE.Vector3();
  for (let t = 0; t < ix.count / 3; t++) {
    if (alsoDrop.has(t)) {
      drop.push(t);
      continue;
    }
    c.set(0, 0, 0);
    for (let k = 0; k < 3; k++) c.add(v.fromBufferAttribute(p, ix.getX(3 * t + k)));
    c.divideScalar(3);
    let best = cen[0];
    for (const x of cen) if (x.c.distanceToSquared(c) < best.c.distanceToSquared(c)) best = x;
    if (best.upper !== (jaw === 'upper')) drop.push(t);
    else mine.push(t);
  }
  // crumbs the split leaves floating in the air (a bit of the other jaw's gum nearer to one of these teeth) go too
  const at = new Map<string, number>(), up: number[] = [];
  const node = (i: number) => {
    const key = v.fromBufferAttribute(p, i).toArray().map((x) => x.toFixed(4)).join();
    if (!at.has(key)) at.set(key, up.push(up.length) - 1);
    return at.get(key)!;
  };
  const root = (x: number) => {
    while (up[x] !== x) x = up[x] = up[up[x]];
    return x;
  };
  const corner = mine.map((t) => [0, 1, 2].map((k) => node(ix.getX(3 * t + k))));
  for (const [a, b, d] of corner) up[root(b)] = root(a), up[root(d)] = root(a);
  const size = new Map<number, number>();
  for (const [a] of corner) size.set(root(a), (size.get(root(a)) ?? 0) + 1);
  const keep: number[] = [];
  mine.forEach((t, k) => {
    if (size.get(root(corner[k][0]))! < 150) drop.push(t);
    else keep.push(ix.getX(3 * t), ix.getX(3 * t + 1), ix.getX(3 * t + 2));
  });
  return { drop, keep, sourceTris: ix.count / 3 };
}

/** Structures an IANB on this side numbs: the quadrant's teeth and the nerves (tinted while numb). */
export function numbedBy(m: Model, side: string, quadrant: number) {
  return m.structures
    .filter((s) => s.side === side && ((s.system === 'teeth' && s.fdi && Math.floor(s.fdi / 10) === quadrant) || (quadrant > 2 ? /^(inferior_alveolar|lingual|incisive|mental)_nerve/ : /^((posterior|middle)_superior_alveolar|greater_palatine)_nerve/).test(s.id)))
    .map((s) => s.id);
}

/** Triangles of several arrays merged into one (for a probe over several meshes). */
export function mergeArrays(arrs: { pos: ArrayLike<number>; tris: ArrayLike<number> }[]) {
  const pos = new Float32Array(arrs.reduce((acc, a) => acc + a.pos.length, 0));
  const tris: number[] = [];
  let off = 0;
  for (const a of arrs) {
    pos.set(a.pos, off * 3);
    for (let i = 0; i < a.tris.length; i++) tris.push(a.tris[i] + off);
    off += a.pos.length / 3;
  }
  return { pos, tris };
}

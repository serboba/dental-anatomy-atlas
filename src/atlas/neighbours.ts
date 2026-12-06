import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { NEIGHBOUR_FIXES, NEIGHBOUR_UNRELIABLE } from './systems';
import type { StructureEntry } from './types';

/**
 * Spatial neighbours of a structure, measured on the 3D model (all in cm).
 *  - inside:  the structure runs inside this one (e.g. a nerve in its bony canal)
 *  - touches: surfaces within TOUCH cm
 *  - near:    surfaces within NEAR cm
 * The model is a single averaged anatomy, so this is indicative, not exact.
 */
export interface Neighbours {
  forId: string;
  inside: string[];
  touches: string[];
  near: string[];
}

const TOUCH = 0.08; // 0.8 mm
const NEAR = 0.4; // 4 mm
const MAX_SAMPLES = 700;

const bvhCache = new WeakMap<THREE.BufferGeometry, MeshBVH>();
function bvhOf(g: THREE.BufferGeometry) {
  let b = bvhCache.get(g);
  if (!b) {
    // indirect: don't reorder the geometry's index (it is shared with the rendered mesh)
    // `indirect` is supported at runtime in 0.7.8 but missing from its type definitions
    b = new MeshBVH(g, { indirect: true } as unknown as ConstructorParameters<typeof MeshBVH>[1]);
    bvhCache.set(g, b);
  }
  return b;
}

function samplePoints(g: THREE.BufferGeometry, max = MAX_SAMPLES) {
  const pos = g.attributes.position as THREE.BufferAttribute;
  const step = Math.max(1, Math.floor(pos.count / max));
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i < pos.count; i += step) pts.push(new THREE.Vector3().fromBufferAttribute(pos, i));
  return pts;
}

const hit = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 };

/** Smallest surface-to-surface distance (sampled both ways), early-out below `stopBelow`. */
function minDistance(a: THREE.BufferGeometry, b: THREE.BufferGeometry, limit: number, stopBelow: number) {
  let best = Infinity;
  const pass = (from: THREE.BufferGeometry, to: THREE.BufferGeometry) => {
    const bvh = bvhOf(to);
    for (const p of samplePoints(from)) {
      const r = bvh.closestPointToPoint(p, hit, 0, Math.min(best, limit));
      if (r && r.distance < best) {
        best = r.distance;
        if (best <= stopBelow) return true;
      }
    }
    return false;
  };
  if (pass(a, b)) return best;
  pass(b, a);
  return best;
}

const ray = new THREE.Ray();
const DIRS = [
  new THREE.Vector3(1, 0.13, 0.07).normalize(),
  new THREE.Vector3(-0.1, 1, 0.21).normalize(),
  new THREE.Vector3(0.17, -0.2, 1).normalize(),
];

/** Is the point inside the surface? Odd crossings along a majority of rays (robust to small holes). */
function isInside(p: THREE.Vector3, g: THREE.BufferGeometry) {
  const bvh = bvhOf(g);
  let votes = 0;
  for (const d of DIRS) {
    ray.set(p, d);
    const hits = bvh.raycast(ray, THREE.DoubleSide);
    if (hits.length % 2 === 1) votes++;
  }
  return votes >= 2;
}

const SOLID = new Set(['bones', 'teeth', 'muscles', 'soft', 'lymph', 'joints']);
/** Things a structure can meaningfully "run inside": bones, teeth, glands (not the gum or tongue shells). */
const canContain = (s: StructureEntry) =>
  s.system === 'bones' || s.system === 'teeth' || (s.system === 'soft' && /gland/i.test(s.base));

/** Nerves/vessels running inside the jaw bone, and the facial layer that lies outside the bone around them. */
const INTRA_OSSEOUS = /^(Inferior alveolar (nerve|artery)|Incisive nerve)$/;
const OUTER_FACE = /depressor|mentalis|orbicularis|platysma|risorius|zygomaticus|levator|buccinator|bucinator/i;

export function computeNeighbours(
  sel: StructureEntry,
  structures: StructureEntry[],
  geomOf: (id: string) => THREE.BufferGeometry | undefined,
): Neighbours {
  const g = geomOf(sel.id);
  const out: Neighbours = { forId: sel.id, inside: [], touches: [], near: [] };
  if (!g) return out;
  g.computeBoundingBox();
  const box = g.boundingBox!.clone().expandByScalar(NEAR);
  const selSamples = samplePoints(g, 60);
  const near: { id: string; d: number }[] = [];

  for (const s of structures) {
    // skip skin-surface regions and the small attachment patches (they only add clutter)
    if (s.id === sel.id || s.system === 'regions' || s.system === 'attachments' || NEIGHBOUR_UNRELIABLE.has(s.base)) continue;
    const h = geomOf(s.id);
    if (!h) continue;
    h.computeBoundingBox();
    // Source data has a few left/right mix-ups (e.g. a "right" TMJ ligament lying on the left): skip a
    // neighbour whose label contradicts where its mesh actually is (patient's left = +x).
    const cx = (h.boundingBox!.min.x + h.boundingBox!.max.x) / 2;
    if ((s.side === 'right' && cx > 0.5) || (s.side === 'left' && cx < -0.5)) continue;
    // left and right nerve of the same name only meet inside the brainstem (e.g. facial nerve L↔R)
    if (s.base === sel.base && sel.system === 'nerves') continue;
    if (!box.intersectsBox(h.boundingBox!)) continue;

    // "runs inside": most sample points of the selection lie within a solid structure
    if (canContain(s) && !SOLID.has(sel.system)) {
      const within = selSamples.filter((p) => h.boundingBox!.containsPoint(p));
      if (within.length >= selSamples.length * 0.3) {
        const insideCount = within.filter((p) => isInside(p, h)).length;
        if (insideCount >= selSamples.length * 0.3) {
          out.inside.push(s.id);
          continue;
        }
      }
    }
    const d = minDistance(g, h, NEAR, TOUCH);
    if (d <= NEAR) near.push({ id: s.id, d });
  }
  near.sort((a, b) => a.d - b.d);
  let list = near;
  // A nerve or vessel running in a bony canal (IAN in the mandible) is measured against its whole surface,
  // so muscles and skin regions just outside the bone show up as "touching". Leave out soft tissue there.
  const byId = new Map(structures.map((x) => [x.id, x]));
  // Only for structures that really run inside the bone, and only the face/skin/gum layer outside it —
  // muscles of mastication (e.g. medial pterygoid next to the IAN before the foramen) are real neighbours.
  if (INTRA_OSSEOUS.test(sel.base))
    list = near.filter((n) => {
      const x = byId.get(n.id);
      return !(x && (x.system === 'regions' || x.base === 'Gingiva' || OUTER_FACE.test(x.base)));
    });
  out.touches = list.filter((n) => n.d <= TOUCH).map((n) => n.id);
  out.near = list.filter((n) => n.d > TOUCH).map((n) => n.id).slice(0, 14);
  applyFixes(out, sel, structures);
  return out;
}

/** Hand-checked corrections (NEIGHBOUR_FIXES): drop mesh artefacts, add relations the meshes miss. */
function applyFixes(out: Neighbours, sel: StructureEntry, structures: StructureEntry[]) {
  for (const { a, b, fix } of NEIGHBOUR_FIXES) {
    const other = sel.base === a ? b : sel.base === b ? a : null;
    if (!other) continue;
    const ids = structures.filter((s) => s.base === other && (!sel.side || !s.side || s.side === sel.side)).map((s) => s.id);
    if (!ids.length) continue;
    const drop = (l: string[]) => l.filter((id) => !ids.includes(id));
    if (fix === 'remove') {
      out.inside = drop(out.inside);
      out.touches = drop(out.touches);
      out.near = drop(out.near);
    } else if (!out.inside.some((id) => ids.includes(id))) {
      out.touches = drop(out.touches);
      out.near = drop(out.near);
      if (fix === 'touches') out.touches.push(...ids);
      else out.near.unshift(...ids);
    }
  }
}

/** Closest point on any of the given surfaces (used offline to put landmarks onto the bone). */
export function closestOnSurfaces(p: THREE.Vector3, geoms: THREE.BufferGeometry[], limit = 5) {
  let best: { point: THREE.Vector3; distance: number } | null = null;
  for (const g of geoms) {
    const r = bvhOf(g).closestPointToPoint(p, { point: new THREE.Vector3(), distance: 0, faceIndex: 0 }, 0, best ? best.distance : limit);
    if (r && (!best || r.distance < best.distance)) best = { point: r.point.clone(), distance: r.distance };
  }
  return best;
}

// Visibility: in every step, what is being operated on must be clearly seen — on a phone and on a desktop.
//
// Each step names its targets (what it operates on, plus 37 to know where you are), each with a PROBE: the exact
// geometry that is scored, here and in the app (src/atlas/seen.ts):
//   surface (flap, bone window, tooth pieces, teeth) — scored by visible AREA, so an edge-on view fails
//   curve   (needle, incision, cut line, sutures)    — scored by visible points and their length on screen
// From a camera:
//   seen = share of the target clearly visible: in the picture, not under the step card or the top buttons,
//          and not behind anything solid (bone, gum, teeth, the other pieces) in that moment's state
//   size = surface: √(visible area / free screen area); curve: bounding-box diagonal / free-area diagonal
//   score = min(seen / need.seen, size / need.size) ≥ 1 passes (seenNeed in src/surgery/kit.ts)
// Every target is scored in the middle of its own animation (pieces at 70% of their way out). The camera of each
// step is SEARCHED (directions × distances × centres around what the step operates on) for the best worst-target
// score, per screen type, and stored in the kit (`views`); the app shows exactly that camera, and
// `npm run surgery -- seen` measures the same probes exactly in the real renderer.
import * as THREE from 'three';
import type { Vec3 } from '../../src/anatomy/frame.ts';
import { VISUAL_ORDER, midState, type BinRef, type VisualState } from '../../src/surgery/kit.ts';
import { poseAt } from '../../src/surgery/motion.ts';
import type { SurgeryDef } from '../../src/surgery/types.ts';
import { tcount } from '../../src/anatomy/mesh.ts';
import type { Model } from '../scene/model.ts';
import type { buildField } from './field.ts';
import type { planMechanics } from './mechanics.ts';
import { curveTarget, geoArrays, planViews, resolvedGuide, surfaceTarget, type Part, type Target } from './views.ts';

type Field = ReturnType<typeof buildField>;
type Mech = ReturnType<typeof planMechanics>;
const V = (a: ArrayLike<number>, i = 0) => new THREE.Vector3(a[i], a[i + 1], a[i + 2]);

/** Where a tissue vertex is when the flap is raised by F (0…1): the same formula as the renderer's shader. The
 *  vertex turns about the hinge (h0, axis) by its `turn` (rad) × the eased progress; the free edge leads. */
export function flapPoint(p: THREE.Vector3, flap: number, bend: number, F: number, turn: number, h0: THREE.Vector3, axis: THREE.Vector3) {
  if (!flap || F <= 0 || !turn) return p.clone();
  const x = Math.min(1, Math.max(0, (F - (1 - bend) * 0.3) / 0.7));
  return p.clone().sub(h0).applyAxisAngle(axis, turn * x * x * (3 - 2 * x)).add(h0);
}

export function checkVisibility(m: Model, d: SurgeryDef, f: Field, mech: Mech, reflect: { turn: ArrayLike<number>; hinge: [THREE.Vector3, THREE.Vector3] }, shellTris: ArrayLike<number>, gumKeep: ArrayLike<number>, store: (type: 'f32' | 'u32', data: ArrayLike<number>) => BinRef) {
  const guide = resolvedGuide(m, d);
  const byFdi = new Map(m.structures.filter((s) => s.fdi).map((s) => [s.fdi!, s.id]));
  const lowerTeeth = m.structures.filter((s) => s.fdi && Math.floor(s.fdi / 10) >= 3 && s.id !== f.toothId).map((s) => s.id);

  const meshOf = (id: string) => geoArrays(m.geometries.get(id)!);
  const thin = <T,>(pts: T[], n = 40) => pts.filter((_, k) => k % Math.max(1, Math.floor(pts.length / n)) === 0);
  const piece = (which: 'crown' | 'roots', vs: VisualState) => {
    const mo = which === 'crown' ? mech.crown : mech.roots;
    const s = which === 'crown' ? vs.crownOut : vs.rootsOut;
    return mo ? poseAt(mo, mo.pivot, s) : new THREE.Matrix4();
  };
  // the crown/roots pieces: the tooth's triangles on each side of the section plane
  const pieceArrays = (which: 'crown' | 'roots', vs: VisualState) => {
    const g = which === 'crown' ? mech.crownG : mech.rootsG;
    return geoArrays(g, piece(which, vs));
  };

  // ---- the solid world of a moment (what the renderer draws opaque in that state)
  const mandRest: number[] = [];
  const roiSet = new Set(f.roiTris);
  for (let t = 0; t < tcount(f.mand); t++) if (!roiSet.has(t)) mandRest.push(f.mand.tris[3 * t], f.mand.tris[3 * t + 1], f.mand.tris[3 * t + 2]);
  // the model's own gum outside the operated field (drawn solid in the app)
  const gumPos = m.geometries.get('gingiva')!.getAttribute('position').array as ArrayLike<number>;
  const teethParts: Part[] = lowerTeeth.map((id) => ({ name: id, ...meshOf(id) }));
  // the tissue shell as drawn — both layers and the cut walls (a raised flap is a thick slab)
  const NT = f.inFlapT.length;
  const shellFlap: number[] = [], shellRest: number[] = [], outerFlap: number[] = [];
  for (let t = 0; t < shellTris.length / 3; t++) {
    const tri = [shellTris[3 * t], shellTris[3 * t + 1], shellTris[3 * t + 2]];
    const flap = tri.every((v) => f.inFlapT[v % NT]);
    (flap ? shellFlap : shellRest).push(...tri);
    if (flap && tri.every((v) => v < NT)) outerFlap.push(...tri);
  }
  const h0 = reflect.hinge[0], axis = reflect.hinge[1].clone().sub(h0).normalize();
  const tissueAt = (F: number) => {
    const tp = new Float32Array(2 * NT * 3);
    for (let i = 0; i < 2 * NT; i++) {
      const v = i % NT;
      flapPoint(V(i < NT ? f.outer : f.inner, 3 * v), f.inFlapT[v], f.bend[v], F, reflect.turn[v], h0, axis).toArray(tp, 3 * i);
    }
    return { pos: tp, flapT: shellFlap, restT: shellRest, outerFlapT: outerFlap };
  };
  const windowTris: number[] = [];
  for (let t = 0; t < tcount(f.patch); t++) if (mech.removed[t]) windowTris.push(f.patch.tris[3 * t], f.patch.tris[3 * t + 1], f.patch.tris[3 * t + 2]);
  // the structures a step highlights (its colour groups: nerves …) are drawn solid in the app
  const handled = new Set(['mandible', 'gingiva', f.toothId, ...lowerTeeth]);
  const highlightParts = (i: number): Part[] => {
    const ids = new Set(guide.steps[i].groups.flatMap((g) => g.ids).filter((id) => !handled.has(id) && m.geometries.has(id)));
    return [...ids].map((id) => ({ name: id, ...meshOf(id) }));
  };
  let stepNow = 0;
  const partsAt = (vs: VisualState): Part[] => {
    const hl = highlightParts(stepNow);
    if (vs.solid < 0.5) return [...teethParts, ...hl]; // see-through jaw: only the teeth (and highlights) are solid
    const out: Part[] = [{ name: 'mandible', pos: f.mand.pos, tris: mandRest }, { name: 'gingiva', pos: gumPos, tris: gumKeep }, ...teethParts, ...hl];
    const bone: number[] = [], window: number[] = [];
    for (let t = 0; t < tcount(f.patch); t++) {
      const tri = [f.patch.tris[3 * t], f.patch.tris[3 * t + 1], f.patch.tris[3 * t + 2]];
      if (!mech.removed[t]) bone.push(...tri);
      else if (mech.removeAt[t] >= vs.bone) window.push(...tri);
    }
    out.push({ name: 'bone', pos: f.patch.pos, tris: bone }, { name: 'window', pos: f.patch.pos, tris: window });
    const ts = tissueAt(vs.flap);
    out.push({ name: 'flap', pos: ts.pos, tris: ts.flapT }, { name: 'tissue', pos: ts.pos, tris: ts.restT });
    if (vs.crownOut < 0.999) out.push({ name: 'crown', ...(vs.cut > 0 ? pieceArrays('crown', vs) : meshOf(f.toothId)) });
    if (vs.rootsOut < 0.999 && vs.cut > 0) out.push({ name: 'roots', ...pieceArrays('roots', vs) });
    return out;
  };

  // ---- the targets of a step
  const curve = curveTarget;
  const surface = surfaceTarget;
  /** Where the section meets the tooth's surface, on the side the bur reaches (through the bone window). */
  const cutLine = () => {
    const p = m.geometries.get(f.toothId)!.getAttribute('position');
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(mech.section.normal, mech.section.point);
    const win: THREE.Vector3[] = [];
    for (let k = 0; k < windowTris.length; k += 3) win.push(V(f.patch.pos, 3 * windowTris[k]));
    const all: THREE.Vector3[] = [];
    for (let i = 0; i < p.count; i++) {
      const v = new THREE.Vector3().fromBufferAttribute(p, i);
      if (Math.abs(plane.distanceToPoint(v)) < 0.06) all.push(v);
    }
    const reach = all.filter((v) => win.some((w) => w.distanceTo(v) < 0.3));
    return thin(reach.length >= 6 ? reach : all);
  };
  const targetsFor = (prev: VisualState, next: VisualState): Target[] => {
    const out: Target[] = [];
    const add = (key: string, what: string, at: VisualState, geo: Pick<Target, 'shape' | 'samples' | 'probe'>, own: string[], hide: string[]) => out.push({ key, what, kind: 'action', at, own, hide, ...geo });
    for (const [k] of VISUAL_ORDER) {
      if ((prev[k] ?? 0) === (next[k] ?? 0) || k === 'solid') continue;
      const at = midState(prev, next, k);
      if (k === 'needle' && mech.needle) {
        // what is seen: the syringe (barrel → entry point) and the needle as far as it has gone in
        const n = mech.needle;
        const pts = Array.from({ length: 10 }, (_, j) => n.barrel.clone().lerp(n.entry, j / 9));
        for (let j = 1; j <= 8; j++) pts.push(n.entry.clone().lerp(n.tip, (j / 8) * at.needle));
        add('needle', 'syringe and needle going in', at, curve(pts), [], ['needle']);
      }
      if (k === 'numb') {
        // the teeth the step shows going numb: the lower quadrant on the operated side (38 is the impacted tooth)
        const q = Math.floor((f.toothId ? d.field!.tooth : 38) / 10);
        const fdis = [1, 2, 3, 4, 5, 6, 7].map((n) => q * 10 + n).filter((fd) => byFdi.has(fd));
        const ids = fdis.map((fd) => byFdi.get(fd)!);
        const arrs = ids.map(meshOf);
        // one probe for all of them
        const pos = new Float32Array(arrs.reduce((acc, a) => acc + a.pos.length, 0));
        const tris: number[] = [];
        let off = 0;
        for (const a of arrs) {
          pos.set(a.pos, off * 3);
          for (const t of a.tris) tris.push(t + off);
          off += a.pos.length / 3;
        }
        add('numb', `the teeth going numb (${fdis[0]}–${fdis[fdis.length - 1]})`, at, surface({ pos, tris }), ids, fdis.map((fd) => `tooth:${fd}`));
      }
      if (k === 'incision') add('incision', 'the incision being cut', at, curve(thin(f.incisionPoints)), [], ['incision']);
      if (k === 'flap') {
        const ts = tissueAt(at.flap);
        add('flap', 'the flap lifting', at, surface({ pos: ts.pos, tris: ts.outerFlapT }), ['flap'], ['flap']);
      }
      if (k === 'bone') add('window', 'bone being removed over 38', at, surface({ pos: f.patch.pos, tris: windowTris }), ['window'], ['window', 'bur']);
      if (k === 'cut') add('cut', 'the cut line on the tooth (where the bur works)', at, curve(cutLine()), [], ['bur']);
      // a piece is judged as it comes out (70% of its way): at the start it is still in its socket
      const out70 = (key: 'crownOut' | 'rootsOut') => ({ ...at, [key]: prev[key] + (next[key] - prev[key]) * 0.7 });
      if (k === 'crownOut') add('crown', 'the crown coming out', out70('crownOut'), surface(pieceArrays('crown', out70('crownOut'))), ['crown'], ['crown']);
      if (k === 'rootsOut') add('roots', 'the roots coming out', out70('rootsOut'), surface(pieceArrays('roots', out70('rootsOut'))), ['roots'], ['roots']);
      if (k === 'sutures') add('sutures', 'the sutures', at, curve(thin(f.incisionPoints)), [], ['sutures']);
    }
    if (!out.length) {
      // nothing moves (assessing, cleaning the socket): the tooth or its socket is the subject
      if (next.crownOut >= 0.999) add('socket', 'the empty socket', next, surface({ pos: f.patch.pos, tris: windowTris }), ['window'], ['window']);
      else add('tooth', 'the tooth (38)', next, surface(meshOf(f.toothId), f.toothId), ['crown'], ['crown']);
    }
    const id37 = byFdi.get(37)!;
    out.push({ key: 'orient', what: 'orientation: 37', kind: 'orientation', at: next, own: [id37], hide: ['tooth:37'], ...surface(meshOf(id37), id37) });
    return out;
  };

  return planViews(m, d, {
    targetsFor: (i, prev, next) => {
      stepNow = i;
      return targetsFor(prev, next);
    },
    partsAt: (vs, i) => {
      stepNow = i;
      return partsAt(vs);
    },
    solidIds: ['mandible', ...lowerTeeth, f.toothId],
    store,
  });
}

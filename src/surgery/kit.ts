// What a surgery looks like in 3D, as data.
//
// A KIT is geometry measured once on the atlas model by `npm run surgery -- kit <id>` (tools/surgery/kit.ts) and
// stored in public/models/surgery/<id>.json: the mucoperiosteal flap as a sheet lying on the bone, the incision
// line, the bone window, the sectioning plane, the delivery paths of the tooth pieces and the suture positions.
//
// A VISUAL STATE says how far each of those effects has gone (0 → 1). It is a pure function of the surgery's
// state variables (SurgeryDef.visual.of), so every animation frame shows a state the checker has proven safe:
// stepping from one checked state to the next animates each effect from its old value to its new one.
import type { Vec3 } from '../anatomy/frame';

export interface SurgeryKit {
  id: string;
  /** model ids the surgery layer draws itself (the tooth: it is cut and moves) */
  replaces: string[];
  /** drawn solid by the surgery layer in the surgical view (bone with its window, the other lower teeth) */
  solid: string[];
  tooth: { id: string; axis: Vec3; colour?: string };
  flap: {
    /** the mesh the flap is cut from (the gingiva) and its triangle count (to check the browser decodes the same) */
    source: string;
    sourceTris: number;
    /** occlusal plane y = a·x + b·z + d: only the source's triangles below it are drawn (the lower gingiva —
     *  the upper would block the view) */
    sourcePlane: [number, number, number];
    /** triangles of the source under the flap (dropped from the source: the flap covers them) */
    tris: number[];
    /** the flap sheet: nu × nv grid (u along the incision, v from the incision edge down to the base), xyz */
    nu: number;
    nv: number;
    pos: number[];
    /** the flap turns about this line (its base) */
    hinge: [Vec3, Vec3];
    /** degrees the flap turns when fully raised (sign gives the direction: away from the bone) */
    angle: number;
  };
  /** incision, in cutting order (the line the blade follows) */
  incision: Vec3[];
  /** bone removed: an ellipsoid (centre, three unit axes, radii in cm) cut out of the mandible */
  window: { bone: string; centre: Vec3; axes: [Vec3, Vec3, Vec3]; radii: Vec3 };
  /** sectioning plane through the tooth; normal points to the crown piece */
  section: { point: Vec3; normal: Vec3 };
  /** delivery paths (offsets from the piece's place, cm), crown first, then roots */
  deliver: { crown: Vec3[]; roots: Vec3[] };
  sutures: { p: Vec3; n: Vec3; t: Vec3 }[];
}

/** How far each effect has gone: 0 = not yet, 1 = complete. */
export interface VisualState {
  /** surgical view: bone and lower teeth drawn solid (0 = see-through, for the planning/anaesthesia steps) */
  solid: number;
  incision: number;
  flap: number;
  bone: number;
  cut: number;
  crownOut: number;
  rootsOut: number;
  sutures: number;
  /** a whole-tooth elevation (no sectioning) — the optional alternative */
  wholeOut?: number;
}

export const VISUAL_ZERO: VisualState = { solid: 0, incision: 0, flap: 0, bone: 0, cut: 0, crownOut: 0, rootsOut: 0, sutures: 0, wholeOut: 0 };

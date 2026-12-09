// What a surgery looks like in 3D, as data — measured on the atlas model by `npm run surgery -- kit <id>`
// (tools/surgery: field.ts builds the discrete surgical field, mechanics.ts plans and checks every movement).
//
// Files: public/models/surgery/<id>.json (this) + <id>.bin (the meshes, as typed arrays).
//
// A VISUAL STATE says how far each effect has gone (0 → 1). It is a pure function of the surgery's state
// variables (SurgeryDef.visual), so every frame of the animation shows a state the checker has proven safe;
// stepping to the next state animates each changed effect in turn.
import type { Vec3 } from '../anatomy/frame';

/** A typed array inside the .bin file. */
export interface BinRef {
  type: 'f32' | 'u32';
  offset: number;
  length: number;
}

/** A rigid motion: offsets along a polyline (cm) and a rotation about `axis` through `pivot`. */
export interface KitMotion {
  offsets: Vec3[];
  axis: Vec3;
  degrees: number;
  pivot: Vec3;
}

export interface KitCheck {
  layer: 'region' | 'anatomy' | 'mechanics' | 'visibility';
  what: string;
  ok: boolean;
  value?: number;
  unit?: string;
}

export interface SurgeryKit {
  version: 2;
  id: string;
  bin: string;
  /** model ids the surgery layer draws itself */
  replaces: string[];
  solid: string[];
  tooth: { id: string };
  /** the mandible is drawn without these source triangles; the refined bone patch (with its window) fills them */
  bone: { source: string; sourceTris: number; drop: BinRef; patchPos: BinRef; patchRemoveAt: BinRef };
  /** the gingiva is drawn without these triangles; the tissue shell replaces them */
  gingiva: { source: string; sourceTris: number; drop: BinRef };
  /** soft tissue shell: outer + inner layer and walls along its edges (cut edges included) */
  tissue: { pos: BinRef; tris: BinRef; flap: BinRef; bend: BinRef; raw: BinRef; owner: BinRef; /** full displacement of each vertex when the flap is raised (cm) */ peel: BinRef };
  /** incision, in cutting order, on the tissue surface */
  incision: Vec3[];
  section: { point: Vec3; normal: Vec3 };
  crown: KitMotion | null;
  roots: KitMotion | null;
  whole: KitMotion | null;
  needle: { entry: Vec3; tip: Vec3; barrel: Vec3 } | null;
  /** structures the nerve block numbs (tinted while numb) */
  numb: string[];
  sutures: { p: Vec3; n: Vec3; t: Vec3 }[];
  checks: KitCheck[];
  stats: Record<string, number>;
}

/** How far each effect has gone: 0 = not yet, 1 = complete. */
export interface VisualState {
  /** surgical view: bone, lower teeth and the gum drawn solid (0 = see-through, for planning) */
  solid: number;
  /** needle in (1); it is withdrawn while the area goes numb */
  needle: number;
  numb: number;
  incision: number;
  flap: number;
  bone: number;
  cut: number;
  crownOut: number;
  rootsOut: number;
  wholeOut?: number;
  sutures: number;
}

export const VISUAL_ZERO: VisualState = { solid: 0, needle: 0, numb: 0, incision: 0, flap: 0, bone: 0, cut: 0, crownOut: 0, rootsOut: 0, wholeOut: 0, sutures: 0 };

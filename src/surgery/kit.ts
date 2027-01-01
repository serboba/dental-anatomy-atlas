// What a surgery looks like in 3D, as data — measured on the atlas model by `npm run surgery -- kit <id>`
// (tools/surgery: field.ts builds the discrete surgical field, mechanics.ts plans and checks every movement).
//
// Files: public/models/surgery/<id>.json (this) + <id>.bin (the meshes, as typed arrays).
//
// A VISUAL STATE says how far each effect has gone (0 → 1). It is a pure function of the surgery's state
// variables (SurgeryDef.visual), so every frame of the animation shows a state the checker has proven safe;
// stepping to the next state animates each changed effect in turn.
import type { View } from '../anatomy/camera';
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

/** What a step must show, and how it is scored (tools/surgery/visibility.ts, and in the app src/atlas/seen.ts).
 *  The `probe` is the exact geometry scored in both: a surface (scored by visible AREA, so an edge-on view fails)
 *  or a curve (points; scored by its length on screen). */
export interface SeenTarget {
  /** needle | numb | incision | flap | window | cut | crown | roots | sutures | tooth | socket | orient */
  key: string;
  what: string;
  kind: 'action' | 'orientation';
  shape: 'surface' | 'curve';
  /** the visual state in which it is measured (the middle of its own effect, or the step's end) */
  at: Partial<VisualState>;
  /** the app's own objects that draw this target (not counted as hiding it): userData.seen tags */
  hide: string[];
  /** a surface seen only from its front (e.g. the inside of a socket — not its outside through a hole) */
  oneSided?: boolean;
  probe: { mesh: string } | { pos: BinRef; tris: BinRef } | { pts: Vec3[] };
}

/** Thresholds of the visibility score. seen = share of the target clearly visible (in the picture, not behind
 *  anything solid, not under the interface). size = for a surface √(visible area / free screen area), for a curve
 *  its on-screen bounding-box diagonal / the free area's diagonal. Score = the smaller ratio; ≥ 1 passes. */
export function seenNeed(kind: 'action' | 'orientation', shape: 'surface' | 'curve', overview = false) {
  if (kind === 'orientation') return { seen: 0.15, size: 0.08 };
  // overview: the step that numbs the area shows every entry, every target and the numb teeth in ONE picture (CameraRig), so
  // each is smaller than in a close-up; how much of it must be visible stays the same
  return { seen: 0.6, size: (shape === 'surface' ? 0.2 : 0.25) * (overview ? 0.65 : 1) };
}
export function seenScore(kind: 'action' | 'orientation', shape: 'surface' | 'curve', seen: number, size: number, overview = false) {
  const n = seenNeed(kind, shape, overview);
  return Math.min(seen / n.seen, size / n.size);
}

export interface SurgeryKit {
  version: 2;
  id: string;
  bin: string;
  /** model ids the surgery layer draws itself */
  replaces: string[];
  solid: string[];
  /** `pos`: the tooth's vertices, when it lies in another position than in the atlas */
  tooth: { id: string; pos?: BinRef };
  /** the mandible is drawn without these source triangles; the refined bone patch (with its window) fills them
   *  (a simple extraction: the bone and gum without what ran through the tooth, the patch is the bone re-cut finely
   *  round the socket opening; it has no tissue, flap or section) */
  bone?: { source: string; sourceTris: number; drop: BinRef; patchPos: BinRef; patchRemoveAt: BinRef; /** optional: triangles over patchPos, and the source bone's own (smooth) normals */ patchIdx?: BinRef; patchNrm?: BinRef };
  /** the gingiva is drawn without these triangles; the tissue shell replaces them */
  gingiva?: { source: string; sourceTris: number; drop: BinRef };
  /** soft tissue shell: outer + inner layer and walls along its edges (cut edges included) */
  tissue?: { pos: BinRef; tris: BinRef; flap: BinRef; bend: BinRef; raw: BinRef; owner: BinRef; /** full displacement of each vertex when the flap is raised (cm) */ peel: BinRef; /** its turn about the flap hinge (rad): the path it moves along */ turn: BinRef; /** optional per-vertex hinge (pivot, axis): a flap whose top edge curves (Caldwell-Luc) turns each column about its own piece of it */ hingeP?: BinRef; hingeA?: BinRef; /** with hingeP/A: direction to the free edge + the flap's length there (vec4) — the flap peels off the bone (motion.ts peelPoint) */ hingeD?: BinRef; /** 0 at the shell's border → 1: it fades out into the face */ fade?: BinRef; /** its normals, if they are not simply those of its triangles */ nrm?: BinRef; };
  /** an impacted wisdom tooth taken out in pieces (with `section`, `crown`, `roots`) */
  wisdom?: {
    /** towards the operator: out of the mouth */
    out: Vec3;
    /** the wall of the opened space: what the bur took and the tooth's socket (raw = 1) */
    cavity: { pos: BinRef; nrm: BinRef; raw: BinRef; tris: BinRef };
    /** the cut face at the neck, on both pieces */
    cap: { pos: BinRef; tris: BinRef };
    /** the round bur's way over the bone */
    bur: Vec3[];
    /** the fissure bur crosses the neck along `across`, coming in from `from` */
    kerf: { across: Vec3; from: Vec3; radius: number };
    socket: Vec3;
    elevator: { p: Vec3; n: Vec3; d: Vec3 }[];
    retractor: { p: Vec3; n: Vec3; along: Vec3; up?: boolean };
    /** coronectomy: the roots stay. Their stump is ground down along `dir` (out of the bone), from the first of these
     *  slices to the last: middle and radii (turning from u towards dir × u) */
    stump?: { dir: Vec3; u: Vec3; slices: { c: Vec3; r: number[] }[] };
  };
  /** a dental implant in a healed gap */
  implant?: {
    /** centre of the implant's platform (level with the ridge) and its axis, towards the crown */
    top: Vec3;
    dir: Vec3;
    length: number;
    radius: number;
    /** radii of the drills in the order they are used (the first is the pilot) */
    drills: number[];
    /** height of the ridge above the platform round each drill's edge (from u, turning about dir) */
    u: Vec3;
    rims: number[][];
    /** the crown (the model's own, from its neck up) on its neck out of the implant */
    crown?: { pos: BinRef; tris: BinRef };
    /** share of the length that lies in bone, when the hole opens into the sinus (sinus lift); the implant then gets a
     *  flat cover screw and the gum is closed over it */
    wall?: number;
    /** where instruments leave the mouth */
    out: Vec3;
    /** the periosteal elevator along its way (tip, out of the bone, along the bone to the free edge); the retractor */
    elevator: { p: Vec3; n: Vec3; d: Vec3 }[];
    retractor: { p: Vec3; n: Vec3; along: Vec3 };
  };
  /** root-end surgery */
  apical?: {
    /** the bone that is opened */
    bone: string;
    /** round window: centre on the bone, direction out of it, u/v across it; hollow behind it; height of its edge */
    window: { centre: Vec3; dir: Vec3; u: Vec3; v: Vec3; radius: number; depth: number; rim: number[] };
    /** the cut across the root: middle, direction to the tip, q (out of the bone) and u in the plane; radius from q */
    cut: { centre: Vec3; normal: Vec3; q: Vec3; u: Vec3; outline: number[] };
    /** the root-end cavity: direction into the root */
    cavity: { dir: Vec3; radius: number; depth: number };
    /** the old root filling's middle line, from near the tip down (schematic) */
    canal: Vec3[];
    lesion: { pos: BinRef; centre: Vec3 };
    elevator: { p: Vec3; n: Vec3; d: Vec3 }[];
    retractor: { p: Vec3; n: Vec3; along: Vec3; /** the handle leaves along n × along (not flipped by the app) */ up?: boolean };
  };
  /** an abscess in the fold beside a lower tooth, cut open and drained (abscessPhase in motion.ts) */
  abscess?: {
    /** the mucosa over it: flat and swollen shape with their normals; `lip`: how far each point goes up (+) or down (−)
     *  when the cut opens; `alpha`: its edge fades out into the gum */
    sheet: { flat: BinRef; full: BinRef; nFlat: BinRef; nFull: BinRef; lip: BinRef; alpha: BinRef; tris: BinRef };
    /** the sheet's points along the cut: upper lip, then lower lip */
    seam: BinRef;
    /** thickness of the mucosa */
    skin: number;
    /** out of the jaw, to the cheek */
    out: Vec3;
    /** the hollow: its points on the bone, and how far in front of them its wall lies (flat, swollen) */
    hollow: { inner: BinRef; flat: BinRef; full: BinRef; tris: BinRef };
    /** where the pus comes from: the root tip, its hole in the bone; the tooth's pulp */
    source: { apex: Vec3; hole: Vec3; pulp: BinRef };
    /** the clamp: tip in the hollow, direction to its handle, how far each half opens, along which two lines, way in */
    clamp: { rest: Vec3; dir: Vec3; degrees: number; turns: [Vec3, Vec3]; depth: number };
    /** the drain: rows from its inner end outwards, `cols` points across; the thread that holds it */
    drain: { strip: BinRef; cols: number; side: Vec3; stitch: Vec3[] };
    /** the pus on its way down from the cut (swollen, flat) */
    flow: [Vec3[], Vec3[]];
    /** the middle of the cut (swollen, flat) */
    mouth: [Vec3, Vec3];
  };
  /** a hole into the sinus, closed with a flap from the cheek side */
  closure?: {
    bone: { source: string; sourceTris: number; drop: BinRef };
    /** the socket, narrowing to the hole; tone: 1 = bone, 0 = deep and raw */
    socket: { pos: BinRef; tone: BinRef; tris: BinRef };
    /** the edge of the gum round the socket */
    cuff: { pos: BinRef; alpha: BinRef; tris: BinRef };
    /** the mucosa round the flap; `shift`: how far it follows when the flap is drawn down */
    outer: { pos: BinRef; shift: BinRef; alpha: BinRef; tris: BinRef };
    /** the flap as a grid (cols × rows, row 0 at its base) in `raise` + 1 pictures going up and `draw` more over the socket;
     *  inner: on which side of the grid's normal the periosteum lies; score: the row where it is cut */
    flap: { frames: BinRef; cols: number; rows: number; raise: number; draw: number; inner: 1 | -1; thick: number; score: number };
    sinus: { pos: BinRef; tris: BinRef };
    hole: { centre: Vec3; ra: number; rb: number };
    out: Vec3;
    along: Vec3;
    lifter: Vec3[];
    scoreLine: Vec3[];
  };
  /** distances measured on the model, drawn in the planning view and in the look through the bone */
  measures?: { a: Vec3; b: Vec3; text: string; /** only while planning */ planOnly?: boolean }[];
  /** …which no longer apply once this has happened (the tip has been cut off) */
  measuresUntil?: keyof VisualState;
  /** … and, while looking through the bone, only from this change on (the thing measured is not there before) */
  measuresFrom?: keyof VisualState;
  /** a structure drawn without some of its triangles (the lost tooth's nerve branches) */
  trim?: { id: string; sourceTris: number; drop: BinRef };
  /** incision, in cutting order, on the tissue surface */
  /** the flap turns about this line (its base) */
  flap?: { hinge: [Vec3, Vec3] };
  incision: Vec3[];
  /** a cut round a tooth: how the scalpel is held along it (tip → handle), clear of the crowns */
  blade?: Vec3[];
  section?: { point: Vec3; normal: Vec3 };
  crown: KitMotion | null;
  roots: KitMotion | null;
  whole: KitMotion | null;
  /** simple extraction: the luxation rocking, how the tooth is turned to inspect its root, the instruments, the gauze */
  extraction?: {
    /** rocked ±degrees about axis through pivot while loosened (checked: socket compressed ≤ 0.5 mm, neighbours untouched) */
    luxate: { axis: Vec3; pivot: Vec3; degrees: number };
    /** at the end of the way out the tooth turns about axis (through its centre there) to show its root tip */
    inspect: { axis: Vec3; degrees: number };
    /** elevator tip (between tooth and bone) and its shaft direction (towards the handle) */
    elevator: { tip: Vec3; dir: Vec3 };
    /** forceps beaks: grip points on the cheek and tongue side of the root (at rest) and the handle direction */
    forceps: { buccal: Vec3; lingual: Vec3; dir: Vec3 };
    /** folded gauze over the socket: centre and its three half-axes (cm) */
    gauze: { centre: Vec3; axes: [Vec3, Vec3, Vec3] };
    /** the socket's lining (triangles, unindexed; front faces look into the socket) */
    lining: BinRef;
  };
  /** folded gauze over the socket: centre and its three half-axes (cm) */
  gauze?: { centre: Vec3; axes: [Vec3, Vec3, Vec3] };
  /** a molar taken out in two halves: `crown` is the way out of the half that leaves first, `roots` of the other */
  sectioned?: {
    first: 'mesial' | 'distal';
    /** the tooth's triangles of its outer surface (the model's teeth hold their dentin and pulp surfaces inside) */
    outer: BinRef;
    /** the cut face on the mesial and the distal half; layer per vertex: 0 enamel, 1 dentin, 2 pulp */
    faces: [{ pos: BinRef; tris: BinRef; layer: BinRef }, { pos: BinRef; tris: BinRef; layer: BinRef }];
    /** the cut: its plane, how the bur is held (`from`: tip → handle), the strokes' depths along `from`, each from its x0 to its x1 along `across` */
    kerf: { point: Vec3; normal: Vec3; across: Vec3; from: Vec3; x0: number[]; x1: number[]; z: number[]; top: number; half: number };
    /** once split, the halves (mesial, distal) are rocked against each other */
    lux: { axis: Vec3; degrees: number; pivots: [Vec3, Vec3] };
    /** the forceps' grip on the mesial and the distal half */
    grips: [{ buccal: Vec3; lingual: Vec3; dir: Vec3 }, { buccal: Vec3; lingual: Vec3; dir: Vec3 }];
    /** at the end both are held side by side above the socket, turned to show their roots */
    inspect: { axis: Vec3; degrees: number; /** first turned like the pages of a book: cut faces to the cheek side */ open: number; lift: number; gap: number; pivots: [Vec3, Vec3]; mesial: Vec3; up: Vec3 };
    /** the wall of the two root sockets; tone = 1 on the crest of the bone between the roots */
    socket: { pos: BinRef; nrm: BinRef; tris: BinRef; tone: BinRef };
    /** height of the gum margin along the tooth's axis (from its centre) */
    margin: number;
  };
  /** filling: the biting surface of the tooth as a fine patch, with the cavity carved into it */
  restoration?: {
    /** the tooth's triangles the patch replaces */
    drop: BinRef;
    /** patch: original surface, prepared cavity (same vertices), caries stain (0…1), cavity depth (cm), triangles */
    pos: BinRef;
    cav: BinRef;
    caries: BinRef;
    depth: BinRef;
    /** 1 where the cavity's surface lies in dentin (below the enamel–dentin junction) */
    dentin: BinRef;
    /** the tooth's own smooth normal at each patch vertex (the untouched surface is shaded like the rest) */
    nrm: BinRef;
    tris: BinRef;
    /** the cavity's shape: an ellipse round `top` (half-axes at the rim; × `foot` at the floor), the floor's middle, and
     *  how far up its walls the dentin reaches (cm) — the renderer draws clean walls and floor from it */
    outline: { bottom: Vec3; top: Vec3; half: [number, number]; foot: number; mesial: Vec3; buccal: Vec3; dentin: number };
    /** the bur's path over the cavity floor, in cutting order */
    bur: Vec3[];
    /** direction the instruments come from (along the long axis, up) */
    up: Vec3;
    /** the cotton rolls: end points and radius */
    rolls: { a: Vec3; b: Vec3; r: number }[];
  };
  /** root canal treatment */
  endo?: {
    /** the tooth's triangles of each shell (the outer surface is drawn see-through; the pulp is drawn inside it) */
    outerTris: BinRef;
    pulpTris: BinRef;
    /** the long axis (up, towards the bite) and the heights along it (cm from the tooth's centre): root tips,
     *  canal orifices (where the chamber floor turns into the canals), chamber roof, top of the crown */
    up: Vec3;
    centre: Vec3;
    heights: { apex: number; orifice: number; roof: number; top: number };
    /** each canal's centre line from the orifice to the working length (0.5–1 mm short of the root tip) */
    canals: { name: string; path: Vec3[]; lengthMm: number }[];
    /** the access cavity: an elliptical tapered opening from the biting surface into the chamber */
    access: { top: Vec3; bottom: Vec3; topR: [number, number]; bottomR: [number, number]; mesial: Vec3; buccal: Vec3 };
    /** the rubber dam sheet (triangles, indexed) */
    dam: { pos: BinRef; tris: BinRef };
  };
  /** sinus lift: the sinus (its surface is the lining; `rise` = how far each point is raised, `delay` = how late), the oval
   *  window and its wall, the graft grains (x, y, z, radius; in the order they are packed), the collagen membrane over the
   *  window, and the way of the elevator's tip under the lining */
  lift?: {
    sinus: { pos: BinRef; tris: BinRef; rise: BinRef; delay: BinRef };
    volumeMl: number;
    window: { centre: Vec3; normal: Vec3; u: Vec3; v: Vec3; a: number; b: number };
    wall: { pos: BinRef; tris: BinRef };
    grains: BinRef;
    cover: { pos: BinRef; tris: BinRef };
    way: Vec3[];
    /** grains on the cheek side of the implant (1): left out when looking inside, so that the implant shows */
    front: BinRef;
    /** the old floor of the sinus, along the arch */
    floorLine: Vec3[];
    /** label places: the raised lining, the sinus */
    roof: Vec3;
    air: Vec3;
  };
  /** Caldwell-Luc: the (derived, schematic) maxillary sinus, the bony window into it, its wall, and the root tip
   *  (local mesh, its resting place on the sinus floor, and its way out: to just behind the window, then out) */
  antrum?: {
    sinus: { pos: BinRef; tris: BinRef };
    volumeMl: number;
    window: { centre: Vec3; normal: Vec3; u: Vec3; v: Vec3; a: number; b: number };
    wall: { pos: BinRef; tris: BinRef };
    /** the extracted tooth's socket (unindexed; front faces look into it) and the neighbours' roots (unindexed) */
    /** periosteal elevator tip on the flap's free edge as the flap rises (11 samples, flap 0 → 1), and the retractor
     *  blade holding the raised flap (centre, outward normal, direction away from the hinge, along the arch) */
    tools?: { elevator: { p: Vec3; n: Vec3; d?: Vec3 }[]; retractor: { p: Vec3; n: Vec3; up: Vec3; along: Vec3 } };
    socket?: BinRef;
    roots?: BinRef;
    fragment: { pos: BinRef; tris: BinRef; rest: Vec3; quat: [number, number, number, number]; via?: Vec3; behind: Vec3; out: Vec3 };
  };
  needle: { entry: Vec3; tip: Vec3; barrel: Vec3 } | null;
  /** several injections, given one after the other while `needle` runs 0 → 1 (each goes in, stays, comes out) */
  needles?: { label: string; entry: Vec3; tip: Vec3; barrel: Vec3 }[];
  /** structures the nerve block numbs (tinted while numb) */
  numb: string[];
  sutures: { p: Vec3; n: Vec3; t: Vec3 }[];
  checks: KitCheck[];
  stats: Record<string, number>;
  /** per main step: the camera chosen by the visibility search for each screen type, and what must be seen */
  /** the camera while looking through the bone ("See inside"), when it is not the step's own direction */
  inside?: { phone: View; desktop: View };
  views?: {
    phone: View;
    desktop: View;
    /** runner-up cameras (the app's exact measurement may pick one: `npm run surgery -- seen <id> --pick`) */
    alt?: { phone: View[]; desktop: View[] };
    /** set by --pick: which camera the exact measurement chose */
    picked?: { phone?: string; desktop?: string };
    targets: SeenTarget[];
  }[];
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
  /** coronectomy: the stump of the roots ground down below the edge of the bone */
  trim?: number;
  wholeOut?: number;
  /** simple extraction: the tooth rocked loose (0→1 plays the rocking; it ends back in place) */
  luxate?: number;
  /** the extracted tooth turned to show its root */
  inspect?: number;
  /** the extracted tooth put away (fades out) */
  away?: number;
  /** gauze on the socket */
  gauze?: number;
  sutures: number;
  /** filling: isolation (cotton rolls) in place */
  isolate?: number;
  /** filling: the cavity prepared (caries removed) */
  prep?: number;
  /** filling: etch gel on (0 → 0.5), rinsed and dried (→ 1) */
  etch?: number;
  /** filling: bonding agent applied and cured */
  bond?: number;
  /** filling: composite placed, layer by layer, each cured */
  fill?: number;
  /** filling: shaped and polished */
  finish?: number;
  /** root canal: the tooth drawn see-through (radiograph look; the pulp and the files inside it show) */
  xray?: number;
  /** root canal: rubber dam on */
  dam?: number;
  /** root canal: access cavity opened into the pulp chamber */
  access?: number;
  /** root canal: files in the canals to the working length */
  files?: number;
  /** root canal: the pulp removed from the canals (cleaned and shaped) */
  shape?: number;
  /** root canal: the canals filled with gutta-percha (from the tips up) */
  obturate?: number;
  /** root canal: the access sealed (and the tooth solid again) */
  seal?: number;
  /** Caldwell-Luc: the root tip lifted out of the sinus through the window */
  retrieve?: number;
  /** root-end surgery: the inflamed tissue scooped out */
  curette?: number;
  /** root-end surgery: the root cut (→ 0.5), its tip lifted out (→ 1) */
  resect?: number;
  /** root-end surgery: the cavity in the root end, by ultrasonic tip */
  retro?: number;
  /** root-end surgery: the cavity filled */
  retrofill?: number;
  /** sinus lift: the lining raised off the floor (0 → 1), and lifted by a breath to test it */
  lift?: number;
  /** sinus lift: graft packed (0.5 = the inner half, before the implant) */
  graft?: number;
  /** sinus lift: collagen membrane laid over the window */
  cover?: number;
  /** implant: the pilot drill, down and out again */
  drill?: number;
  /** implant: the wider drills, one after the other */
  widen?: number;
  /** implant: screwed in */
  fixture?: number;
  /** implant: the healing cap screwed on */
  cap?: number;
  /** implant: weeks later (stitches out, bone grown on) */
  healed?: number;
  /** implant: the cap taken off, the crown fitted */
  crown?: number;
  /** sinus opening: the nose test, air bubbling through the socket */
  blow?: number;
  /** flap: its periosteum cut across */
  score?: number;
  /** flap: drawn over the socket */
  draw?: number;
  /** abscess: the clamp goes in closed, opens, comes out open; again, turned; the pus runs out */
  spread?: number;
  /** abscess: rinsed with saline */
  rinse?: number;
  /** abscess: the rubber drain laid into the cut */
  drain?: number;
  /** abscess: the tooth that causes it treated (its dead pulp cleaned out) */
  cause?: number;
}

/** The effects in the order they play within one step, with their durations (s). */
export const VISUAL_ORDER: [keyof VisualState, number][] = [
  ['solid', 0.9],
  ['needle', 2.4],
  ['numb', 2.2],
  ['incision', 2.8],
  ['flap', 2.4],
  ['score', 3.4],
  ['draw', 3.4],
  ['bone', 3.0],
  ['cut', 2.4],
  ['crownOut', 2.2],
  ['rootsOut', 2.4],
  ['trim', 3.6],
  ['luxate', 3.0],
  ['wholeOut', 2.4],
  ['inspect', 1.8],
  ['away', 0.8],
  ['gauze', 1.8],
  ['spread', 7.5],
  ['rinse', 4.0],
  ['drain', 2.4],
  ['sutures', 2.6],
  ['isolate', 1.6],
  ['prep', 3.2],
  ['etch', 2.4],
  ['bond', 1.8],
  ['fill', 3.6],
  ['finish', 1.8],
  ['dam', 1.8],
  ['access', 3.0],
  ['files', 2.6],
  ['shape', 3.4],
  ['obturate', 3.2],
  ['seal', 2.2],
  ['xray', 1.0], // last: the crown is drilled (or sealed) as a solid tooth, then turns see-through (or solid)
  ['retrieve', 3.0],
  ['curette', 3.2],
  ['resect', 3.8],
  ['retro', 3.8],
  ['retrofill', 4.2],
  ['lift', 5.0],
  ['drill', 4.0],
  ['widen', 7.5],
  ['fixture', 4.5],
  ['cap', 2.6],
  ['graft', 3.6],
  ['cover', 2.0],
  ['healed', 1.6],
  ['crown', 3.6],
  ['cause', 3.0],
  ['blow', 4.0],
];

/** The state half-way through effect `key` when moving from `prev` to `next` (earlier effects done). */
export function midState(prev: VisualState, next: VisualState, key: keyof VisualState): VisualState {
  const out = { ...prev };
  for (const [k] of VISUAL_ORDER) {
    if (k === key) {
      out[k] = ((prev[k] ?? 0) + (next[k] ?? 0)) / 2;
      break;
    }
    out[k] = next[k] ?? 0;
  }
  return out;
}

export const VISUAL_ZERO: VisualState = { solid: 0, needle: 0, numb: 0, incision: 0, flap: 0, bone: 0, cut: 0, crownOut: 0, rootsOut: 0, trim: 0, wholeOut: 0, luxate: 0, inspect: 0, away: 0, gauze: 0, sutures: 0, isolate: 0, prep: 0, etch: 0, bond: 0, fill: 0, finish: 0, xray: 0, dam: 0, access: 0, files: 0, shape: 0, obturate: 0, seal: 0, retrieve: 0, curette: 0, resect: 0, retro: 0, retrofill: 0, drill: 0, widen: 0, fixture: 0, cap: 0, healed: 0, crown: 0 };

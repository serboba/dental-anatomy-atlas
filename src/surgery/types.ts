// Surgeries as checked state machines.
//
// A surgery is a set of named state variables (what the operator can see: is the patient numb, is the flap up,
// is the tooth out…), steps that each REQUIRE some values and SET others, and safety RULES that must hold in
// every reachable state. tools/surgery turns this into a TLA+ model and the statechart skill proves the rules
// (and draws the state chart). Each step also carries its picture: a guide step (colour groups + camera) on
// the atlas model, so authors and agents preview it with `npm run surgery -- shots <id>`.
// Clinical text needs the owner's review (docs/CONTENT.md).
import type { StepDef } from '../atlas/guides';
import type { VisualState } from './kit';

/** Values a state variable can take, e.g. flap: ['closed', 'incised', 'raised', 'sutured']. The first is the start. */
export type StateVars = Record<string, readonly string[]>;
/** A condition: each variable must have this value (or one of these values). */
export type Condition = Record<string, string | readonly string[]>;

export interface SurgeryStep {
  /** TLA+ action name: letters only, starts with a capital (e.g. "RaiseFlap") */
  action: string;
  /** what must be true before the step */
  requires: Condition;
  /** what the step changes */
  sets: Record<string, string>;
  /** the picture: highlighted structures (model ids / names / FDI), camera (look "buccal@38" or exact) */
  scene: StepDef;
  /** structures at risk in this step (model ids): drawn red in the picture */
  atRisk?: string[];
  /** the nerves at risk are drawn only with "See inside" (over an open wound they would look as if they lay in it) */
  risksInside?: boolean;
  /** the step opens with "See inside" on: what it does happens behind the bone */
  inside?: boolean;
  goal: string;
  actions: string;
  instruments: string[];
  risks: string;
  pearl?: string;
  /** optional steps are alternatives the chart shows but the main walkthrough skips */
  optional?: boolean;
}

export interface SafetyRule {
  /** TLA+ name, e.g. "NoCutWithoutAnaesthesia" */
  id: string;
  /** the rule in plain words */
  text: string;
  /** whenever this holds… */
  when: Condition;
  /** …this must hold too */
  then: Condition;
}

/** The surgical field around the operated tooth (tools/surgery/field.ts): rules that choose what is cut. */
export interface FieldSpec {
  /** the operated tooth (FDI) */
  tooth: number;
  /** erupted neighbours whose soft tissue must not be cut (FDI) */
  neighbours: number[];
  /** flap depth below the crest (cm): its base lies in the vestibule */
  vestibule: number;
  /** how far the distal incision runs behind the tooth (cm) */
  distal: number;
  /** the incision keeps at least this distance (cm, along the gum) from a neighbour's gum */
  margin: number;
  /** neighbours (FDI) whose gum MARGIN may be incised (sulcular incision, envelope flap): their cheek-side gum joins
   *  the flap, cut only along the gum edge at the crown — never across that gum (the flap stays attached there) */
  sulcular?: number[];
}

/** A simple (closed) extraction: the tooth is loosened and lifted out of its socket (tools/surgery/extraction.ts). */
export interface ExtractionSpec {
  /** the tooth (FDI) */
  tooth: number;
  /** its neighbours (FDI): they must not be pushed or entered */
  neighbours: number[];
}

/** One injection: in which order is given by its place in the list, where exactly by the kit (needle entry and tip). */
export interface Injection {
  name: string;
  /** in a few words, for the player */
  short: string;
  /** where the needle goes in, as one finds it in the mouth */
  into: string;
  /** where the solution is placed */
  to: string;
  /** nerves that go numb from there (ids without the side) */
  nerves: string[];
  /** an infiltration: how far its solution works (cm); a block works on everything further out */
  reach?: number;
  /** the numbness also goes upwards from the point (towards the eye) */
  up?: boolean;
}

export interface SurgeryDef {
  id: string;
  /** hidden: never listed (a test case); draft: listed only in the preview (?drafts) until the owner has reviewed the
   *  text; reviewed: listed under Procedures */
  status: 'hidden' | 'draft' | 'reviewed';
  title: string;
  summary: string;
  state: StateVars;
  /** the end: the procedure is finished when this holds */
  done: Condition;
  steps: SurgeryStep[];
  rules: SafetyRule[];
  /** measurable facts the 3D model must satisfy for the pictures to be truthful (checked by tools/surgery) */
  anatomy?: { a: string; b: string; minMm?: number; maxMm?: number; why: string }[];
  /** plain-English name of a state, for the chart (statechart view) */
  describe: (s: Record<string, string>) => string;
  /** 3D animation: how far each effect of the kit (src/surgery/kit.ts) has gone in a state. Pure function of
   *  the state, so every animation frame shows a checked state. */
  visual?: (s: Record<string, string>) => VisualState;
  /** the surgical field: which tissue belongs to the operated tooth and may be cut */
  field?: FieldSpec;
  /** or a simple extraction (no flap, no bone removal) */
  extraction?: ExtractionSpec;
  /** or a filling: a cavity in the tooth's biting surface, restored (tools/surgery/filling.ts) */
  restoration?: { tooth: number; neighbours: number[] };
  /** or a root canal treatment: the pulp opened, cleaned, shaped, filled and sealed (tools/surgery/endo.ts) */
  endo?: { tooth: number; neighbours: number[] };
  /** or the maxillary sinus opened through its front wall (Caldwell-Luc) to retrieve a root tip of `tooth`
   *  (tools/surgery/antrum.ts); `teeth`: whose roots the window must keep clear of */
  antrum?: { tooth: number; teeth: number[] };
  /** or a dental implant in a healed gap (tools/surgery/implant.ts) in place of `tooth` */
  implant?: { tooth: number; neighbours: number[] };
  /** or a sinus lift through the cheek wall, with an implant, in place of `tooth` (tools/surgery/lift.ts) */
  lift?: { tooth: number; neighbours: number[] };
  /** or root-end surgery (tools/surgery/apical.ts); `neighbours`: mesial, distal */
  apical?: { tooth: number; neighbours: number[] };
  /** or an impacted lower wisdom tooth taken out in pieces (tools/surgery/wisdom.ts); `neighbours`: 37, 36 */
  wisdom?: {
    tooth: number;
    neighbours: number[];
    /** the tooth in another position than in the atlas: turned more upright (degrees), moved (cm) up, back and to the
     *  cheek, its roots this much longer (the atlas's wisdom tooth is a shortened stand-in) */
    pose?: { upright: number; up: number; back: number; cheek: number; roots: number };
    /** coronectomy: the roots stay, their stump is cut down to this far (cm) below the edge of the bone */
    stumpBelow?: number;
  };
  /** or a lower molar cut in two between its roots and taken out half by half (tools/surgery/sectioned.ts); `neighbours`: mesial, distal */
  sectioned?: { tooth: number; neighbours: number[]; first: 'mesial' | 'distal' };
  /** or an abscess in the fold beside a lower molar, cut open and drained (tools/surgery/abscess.ts); `neighbours`: mesial, distal */
  abscess?: { tooth: number; neighbours: number[] };
  /** or a hole into the sinus after an upper molar, closed with a flap from the cheek side (tools/surgery/closure.ts) */
  closure?: { tooth: number; neighbours: number[] };
  /** what the step player says instead of its own words for an effect (src/atlas/player.ts) */
  words?: Partial<Record<keyof VisualState, [string, string]>>;
  /** the injections, in the order of the kit's needles (src/surgery/injections.ts) */
  injections?: Injection[];
  sources: { title: string; url: string }[];
}

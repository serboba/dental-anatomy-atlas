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

export interface SurgeryDef {
  id: string;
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
  sources: { title: string; url: string }[];
}

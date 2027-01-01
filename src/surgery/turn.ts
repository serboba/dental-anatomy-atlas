// "Test yourself": the student says what comes next. Right: the step is done in 3D. Wrong: the safety rule that it would
// break says why not. Made from the same checked steps and rules as the walkthrough; the extra questions come from
// src/surgery/questions.ts.
import { holds, mainSteps, walk } from './logic.ts';
import { QUESTIONS } from './questions.ts';
import type { SurgeryDef } from './types';

export interface Choice {
  text: string;
  right: boolean;
  /** why (not) */
  why: string;
}
export interface Task {
  /** the step (from 0) the 3D view shows while it is asked */
  at: number;
  ask: string;
  choices: Choice[];
  /** a right answer does the next step in 3D */
  does?: boolean;
}

/** Orders that other surgeons use (the step texts say so): never offered as a mistake. */
const ALSO_DONE: Record<string, string[]> = {
  'simple-extraction': ['CheckSocket'],
  'sectioned-molar': ['TakeOutFrontHalf', 'CheckSocket'],
  'sinus-lift': ['PlaceImplant', 'GraftInside', 'Heal'], // (healing is no action: it would give itself away)
  filling: ['Prepare'],
};
/** A plainer reason than the rule's own text. */
const WHY: Record<string, string> = { 'filling/Finish': 'There is no filling to check yet: first etch and bond, then fill.' };

/** What comes after step i: the right step, and up to two later ones that must not be done yet. */
function nextStep(d: SurgeryDef, i: number): Task | null {
  const main = mainSteps(d), s = walk(d).states[i + 1], next = main[i + 1];
  if (!next) return null;
  const wrong = main.slice(i + 2).flatMap((st) => {
    if (ALSO_DONE[d.id]?.includes(st.action)) return [];
    const after = { ...s, ...st.sets };
    const rule = d.rules.find((r) => holds(r.when, after) && !holds(r.then, after));
    // (a step that could be done now as well is no wrong answer)
    if (!rule && holds(st.requires, s)) return [];
    return [{ text: st.scene.title, right: false, why: WHY[`${d.id}/${st.action}`] ?? (rule ? `${rule.text}.` : `Too early: first “${next.scene.title}”.`), rule: rule?.id }];
  });
  if (!wrong.length) return null;
  // two that break different rules, the nearer one first (the most tempting mistakes)
  const first = wrong[0], second = wrong.slice(1).find((w) => w.rule !== first.rule) ?? wrong[1];
  const choices = [{ text: next.scene.title, right: true, why: `Aim: ${next.goal}` }, first, ...(second ? [second] : [])];
  return { at: i, ask: 'What comes next?', does: true, choices: choices.map(({ text, right, why }) => ({ text, right, why })) };
}

export function tasksOf(d: SurgeryDef): Task[] {
  const own = QUESTIONS[d.id] ?? [];
  return mainSteps(d).flatMap((_, i) => {
    const asked = own
      .filter((q) => q.step === i + 1)
      .map((q): Task => ({ at: i, ask: q.ask, choices: [{ text: q.right, right: true, why: q.why }, ...q.wrong.map((w) => ({ text: w, right: false, why: '' }))] }));
    const next = nextStep(d, i);
    return next ? [...asked, next] : asked;
  });
}

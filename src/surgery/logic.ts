// Pure functions on SurgeryDef: walk the main path, export TLA+ for the statechart skill, build picture steps.
// No runtime imports, so tools/surgery can run this file directly in Node.
import type { GuideDef } from '../atlas/guides';
import type { Condition, SurgeryDef, SurgeryStep } from './types';

export type State = Record<string, string>;

export const initialState = (d: SurgeryDef): State => Object.fromEntries(Object.entries(d.state).map(([k, v]) => [k, v[0]]));
export const holds = (c: Condition, s: State) => Object.entries(c).every(([k, v]) => (Array.isArray(v) ? v.includes(s[k]) : s[k] === v));
export const mainSteps = (d: SurgeryDef) => d.steps.filter((st) => !st.optional);

/** Structural problems: unknown variables/values, bad action names, duplicate ids. */
export function lint(d: SurgeryDef): string[] {
  const errs: string[] = [];
  const checkCond = (where: string, c: Condition) => {
    for (const [k, v] of Object.entries(c)) {
      if (!d.state[k]) errs.push(`${where}: unknown state variable "${k}"`);
      else for (const x of Array.isArray(v) ? v : [v]) if (!d.state[k].includes(x)) errs.push(`${where}: "${k}" has no value "${x}"`);
    }
  };
  const names = new Set<string>();
  for (const st of d.steps) {
    if (!/^[A-Z][A-Za-z]*$/.test(st.action)) errs.push(`step "${st.action}": action must be letters only, starting with a capital`);
    if (names.has(st.action)) errs.push(`duplicate action ${st.action}`);
    names.add(st.action);
    checkCond(`${st.action}.requires`, st.requires);
    checkCond(`${st.action}.sets`, st.sets);
  }
  for (const r of d.rules) {
    if (!/^[A-Z][A-Za-z]*$/.test(r.id)) errs.push(`rule "${r.id}": id must be letters only, starting with a capital`);
    checkCond(`${r.id}.when`, r.when);
    checkCond(`${r.id}.then`, r.then);
  }
  checkCond('done', d.done);
  return errs;
}

/** Walk the main (non-optional) steps in order: every step must be allowed, every rule hold, and it must end done. */
export function walk(d: SurgeryDef): { states: State[]; errors: string[] } {
  let s = initialState(d);
  const states = [s];
  const errors: string[] = [];
  for (const st of mainSteps(d)) {
    if (!holds(st.requires, s)) errors.push(`${st.action} is not allowed after the previous steps (needs ${JSON.stringify(st.requires)}, state ${JSON.stringify(s)})`);
    s = { ...s, ...st.sets };
    states.push(s);
    for (const r of d.rules) if (holds(r.when, s) && !holds(r.then, s)) errors.push(`after ${st.action}: rule ${r.id} breaks — ${r.text}`);
  }
  if (!holds(d.done, s)) errors.push(`the main steps do not end the procedure (${JSON.stringify(d.done)})`);
  return { states, errors };
}

const tlaValue = (v: string | readonly string[]) => (Array.isArray(v) ? `\\in {${v.map((x) => `"${x}"`).join(', ')}}` : `= "${v}"`);
const tlaCond = (c: Condition) => {
  const parts = Object.entries(c).map(([k, v]) => `${k} ${tlaValue(v)}`);
  return parts.length ? parts.join(' /\\ ') : 'TRUE';
};

/** TLA+ module + TLC config: one action per step, every rule an INVARIANT, a no-op Done so the end is not a deadlock. */
export function toTla(d: SurgeryDef, moduleName: string): { tla: string; cfg: string } {
  const vars = Object.keys(d.state);
  const action = (st: SurgeryStep) => {
    const changed = Object.keys(st.sets);
    const unchanged = vars.filter((v) => !changed.includes(v));
    return [
      `${st.action} ==`,
      `  /\\ ${tlaCond(st.requires)}`,
      ...changed.map((v) => `  /\\ ${v}' = "${st.sets[v]}"`),
      ...(unchanged.length ? [`  /\\ UNCHANGED <<${unchanged.join(', ')}>>`] : []),
    ].join('\n');
  };
  const tla = [
    `---- MODULE ${moduleName} ----`,
    `\\* Generated from src/surgery (${d.id}) by tools/surgery — do not edit by hand.`,
    `VARIABLES ${vars.join(', ')}`,
    `vars == <<${vars.join(', ')}>>`,
    '',
    `TypeOK == ${vars.map((v) => `${v} \\in {${d.state[v].map((x) => `"${x}"`).join(', ')}}`).join(' /\\ ')}`,
    `Init == ${vars.map((v) => `${v} = "${d.state[v][0]}"`).join(' /\\ ')}`,
    '',
    ...d.steps.map(action),
    '',
    `Done == ${tlaCond(d.done)} /\\ UNCHANGED vars`,
    `Next == ${[...d.steps.map((s) => s.action), 'Done'].join(' \\/ ')}`,
    'Spec == Init /\\ [][Next]_vars',
    '',
    ...d.rules.map((r) => `\\* ${r.text}\n${r.id} == (${tlaCond(r.when)}) => (${tlaCond(r.then)})`),
    '====',
    '',
  ].join('\n');
  const cfg = ['INIT Init', 'NEXT Next', 'INVARIANT TypeOK', ...d.rules.map((r) => `INVARIANT ${r.id}`), ''].join('\n');
  return { tla, cfg };
}

/** "lingual_nerve_left" → "Lingual nerve" (model ids of the at-risk list) */
const TOOTH = /^(upper|lower)_(central_incisor|lateral_incisor|canine|first_premolar|second_premolar|first_molar|second_molar|third_molar)_tooth_(left|right)$/;
const TOOTH_KIND = ['central_incisor', 'lateral_incisor', 'canine', 'first_premolar', 'second_premolar', 'first_molar', 'second_molar', 'third_molar'];
/** "lower_second_molar_tooth_left" → 37 */
const fdiOf = (id: string) => {
  const t = TOOTH.exec(id);
  return t ? 10 * (t[1] === 'upper' ? (t[3] === 'right' ? 1 : 2) : t[3] === 'left' ? 3 : 4) + 1 + TOOTH_KIND.indexOf(t[2]) : null;
};
const readable = (id: string) => {
  const fdi = fdiOf(id);
  if (fdi) return String(fdi);
  const t = id.replace(/_(left|right)$/, '').replace(/_/g, ' ');
  return t.charAt(0).toUpperCase() + t.slice(1);
};

/** The teeth a procedure speaks of by number. */
export function teethOf(d: SurgeryDef): number[] {
  const out = new Set<number>();
  const add = (x?: { tooth: number; neighbours?: number[]; teeth?: number[] }) => x && [x.tooth, ...(x.neighbours ?? []), ...(x.teeth ?? [])].forEach((t) => out.add(t));
  [d.field as { tooth: number; neighbours?: number[] } | undefined, d.extraction, d.restoration, d.endo, d.antrum, d.implant, d.lift, d.apical, d.wisdom, d.sectioned, d.abscess, d.closure].forEach(add);
  for (const s of d.steps) for (const g of s.scene.groups) g.fdi?.forEach((t) => out.add(t));
  return [...out];
}

/** The main steps as a visual guide (pictures on the atlas model); structures at risk are added in red (the lingual nerve in green: every nerve
 *  of the lower jaw keeps its colour through all steps). */
export function toGuide(d: SurgeryDef, id = `surgery-${d.id}`): GuideDef {
  const { states } = walk(d);
  return {
    id,
    title: d.title,
    blurb: d.summary,
    // the state AFTER each step is what its picture shows
    ...(d.visual
      ? {
          surgery: {
            kit: d.id,
            status: d.status,
            words: d.words,
            injections: d.injections,
            teeth: teethOf(d),
            inside: mainSteps(d).some((x) => x.inside) ? mainSteps(d).map((x) => !!x.inside) : undefined,
            visual: states.slice(1).map((s) => d.visual!(s)),
            notes: mainSteps(d).map(({ goal, actions, instruments, risks, pearl }) => ({ goal, actions, instruments, risks, pearl })),
          },
        }
      : {}),
    steps: mainSteps(d).map((st) => {
      const shown = new Set(st.scene.groups.flatMap((g) => [...(g.ids ?? []), ...(g.fdi ?? [])] as (string | number)[]));
      const risks = (st.atRisk ?? []).filter((x) => !(st.risksInside && x.includes('_nerve')) && !shown.has(x) && !shown.has(fdiOf(x) ?? ''));
      return {
        ...st.scene,
        groups: [...st.scene.groups, ...risks.map((r) => ({ label: `${readable(r)} (at risk)`, color: r.startsWith('lingual_nerve') ? 'green' : 'red', ids: [r] }))],
      };
    }),
  };
}

/** Breadth-first search over every order of steps (small models only): first rule broken, with its path. */
export function explore(d: SurgeryDef, steps = d.steps): { states: number; broken: { rule: string; path: string[] } | null } {
  const key = (s: State) => JSON.stringify(s);
  const start = initialState(d);
  const seen = new Map<string, string[]>([[key(start), []]]);
  const queue: State[] = [start];
  while (queue.length) {
    const s = queue.shift()!;
    for (const st of steps) {
      if (!holds(st.requires, s)) continue;
      const n = { ...s, ...st.sets };
      const k = key(n);
      if (seen.has(k)) continue;
      const path = [...seen.get(key(s))!, st.action];
      seen.set(k, path);
      const r = d.rules.find((x) => holds(x.when, n) && !holds(x.then, n));
      if (r) return { states: seen.size, broken: { rule: r.id, path } };
      queue.push(n);
    }
  }
  return { states: seen.size, broken: null };
}

/**
 * Are the rules strong enough? Drop each precondition of each step in turn: if no rule breaks, nothing
 * would catch an author who forgets it — either it is not needed, or a safety rule is missing.
 */
export function unguardedPreconditions(d: SurgeryDef): string[] {
  const out: string[] = [];
  for (const st of d.steps)
    // a step's guard on the variable it changes only stops it being done twice: not a safety question
    for (const k of Object.keys(st.requires).filter((k) => !(k in st.sets))) {
      const { [k]: _dropped, ...rest } = st.requires;
      void _dropped;
      const mutated = d.steps.map((x) => (x === st ? { ...x, requires: rest } : x));
      if (!explore(d, mutated).broken) out.push(`${st.action} needs ${k}=${JSON.stringify(st.requires[k])}`);
    }
  return out;
}

// The player of a procedure step: the step's movement as one timeline (each effect in its turn, in the order of
// VISUAL_ORDER) that can be played again, paused and dragged, and the see-through view. SurgeryLayer.tsx drives the
// 3D from it, StepPlayer.tsx shows it in the step card. One procedure is on screen at a time, so one player.
import { useSyncExternalStore } from 'react';
import { VISUAL_ORDER, VISUAL_ZERO, type VisualState } from '../surgery/kit';

type Key = keyof VisualState;
export interface Phase {
  key: Key;
  from: number;
  to: number;
  start: number;
  dur: number;
}
export const ease = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/** What changes from one step's picture to the next, one effect after another. */
export function timeline(prev: VisualState, next: VisualState): { phases: Phase[]; total: number } {
  let start = 0;
  const phases: Phase[] = [];
  for (const [key, dur] of VISUAL_ORDER) {
    const from = prev[key] ?? 0, to = next[key] ?? 0;
    if (from === to) continue;
    phases.push({ key, from, to, start, dur });
    start += dur;
  }
  return { phases, total: start };
}

/** The visual state at time t (s) of a timeline that ends in `next`. */
export function stateAt(phases: Phase[], next: VisualState, t: number): VisualState {
  const out: VisualState = { ...VISUAL_ZERO, ...next };
  for (const p of phases) out[p.key] = p.from + (p.to - p.from) * ease((t - p.start) / p.dur);
  return out;
}

export const player = {
  phases: [] as Phase[],
  total: 0,
  t: 0,
  playing: false,
  /** the user dragged or restarted: SurgeryLayer shows time t even when not playing */
  moved: false,
  /** the surgical view can be looked through (it is not already a see-through picture) */
  canSee: false,
  seeThrough: false,
  /** seeThrough, eased 0 → 1 (SurgeryLayer) */
  see: 0,
  /** the injection picked in the card (StepPlayer): the others step back */
  shot: null as number | null,
};
let version = 0;
const subs = new Set<() => void>();
export const bump = () => {
  version++;
  subs.forEach((f) => f());
};
export const usePlayer = () => {
  useSyncExternalStore((f) => (subs.add(f), () => void subs.delete(f)), () => version, () => 0);
  return player;
};

/** How solid bone and gum are drawn: the picture's own solidity, less while the user looks through. */
export const solidity = (c: VisualState) => c.solid * (1 - 0.88 * player.see);
/** How much is seen of the inside: the picture's own x-ray view, or the user's. */
export const inside = (c: VisualState) => Math.max(c.xray ?? 0, player.see);

/** What is happening, in a few words: [while it goes up, while it goes back]. */
const WORDS: Record<Key, [string, string]> = {
  solid: ['From the planning view to the mouth', 'Looking through the bone'],
  needle: ['The needle goes in', 'The needle comes out'],
  numb: ['Blue = numb', 'The feeling returns'],
  incision: ['The blade cuts down to the bone', 'The cut is closed'],
  flap: ['The gum is lifted off the bone', 'The gum is laid down again'],
  bone: ['The bur opens the bone', 'The bone is closed'],
  cut: ['The tooth is divided', 'The tooth is whole'],
  crownOut: ['The crown comes out', 'The crown goes back'],
  rootsOut: ['The roots come out', 'The roots go back'],
  trim: ['The stump is ground down', 'The stump is as before'],
  luxate: ['The tooth is rocked loose', 'The tooth is firm'],
  wholeOut: ['The tooth comes out', 'The tooth goes back'],
  inspect: ['The root is checked: is it whole?', 'The tooth is put down'],
  away: ['The tooth is put away', 'The tooth comes back'],
  gauze: ['Gauze is pressed on the socket', 'The gauze is taken off'],
  sutures: ['The stitches are placed', 'The stitches are taken out'],
  isolate: ['The tooth is kept dry', 'The cotton is taken out'],
  prep: ['The decay is drilled out', 'The cavity is closed'],
  etch: ['The gel etches the enamel', 'The gel is washed off'],
  bond: ['The bonding agent is applied and cured', 'The bond is taken off'],
  fill: ['The filling goes in, layer by layer', 'The filling is taken out'],
  finish: ['The bite is checked and polished', 'The filling is unpolished'],
  xray: ['Looking inside', 'Back to the outside'],
  dam: ['The rubber dam goes on', 'The rubber dam comes off'],
  access: ['The crown is opened to the pulp', 'The opening is closed'],
  files: ['The files go down to the root tips', 'The files come out'],
  shape: ['The canals are cleaned and widened', 'The canals are as before'],
  obturate: ['The canals are filled from the tip up', 'The canal filling is taken out'],
  seal: ['The crown is sealed', 'The crown is opened again'],
  curette: ['The inflamed tissue is scooped out', 'The tissue is back'],
  resect: ['The root is cut, the tip lifted out', 'The tip is back'],
  retro: ['The canal is hollowed out', 'The canal is as before'],
  retrofill: ['Cement is pressed in, bit by bit', 'The cement is taken out'],
  lift: ['The lining is raised', 'The lining sinks back'],
  graft: ['The graft is packed', 'The graft comes out'],
  cover: ['The membrane is laid on', 'The membrane comes off'],
  drill: ['The pilot drill goes down to its mark', 'The pilot hole is closed'],
  widen: ['Wider drills, one after the other', 'The hole is narrow again'],
  fixture: ['The implant is screwed in', 'The implant is turned back out'],
  cap: ['The healing cap is screwed on', 'The healing cap comes off'],
  healed: ['2–3 months later: bone holds the implant', 'Back to the day of surgery'],
  crown: ['Cap off, crown on', 'The crown comes off'],
  blow: ['Air bubbles through the socket', 'The test is over'],
  score: ['The periosteum is cut across', 'The periosteum is whole'],
  draw: ['The flap is drawn over the hole', 'The flap goes back'],
  spread: ['In closed, out open: the pus runs out', 'The cut is closed again'],
  rinse: ['The hollow is rinsed with saline', 'The hollow is as before'],
  drain: ['The drain goes into the cut', 'The drain is taken out'],
  cause: ['The dead pulp is cleaned out', 'The tooth is as before'],
  retrieve: ['The root tip is lifted out', 'The root tip goes back'],
};
/** The moment of this step at which injection k of n is being given. */
export function shotTime(k: number, n: number): number | null {
  const p = player.phases.find((x) => x.key === 'needle' && x.to > x.from);
  if (!p) return null;
  if (n === 1) return p.start + p.dur * 0.98;
  let lo = 0, hi = 1;
  for (let i = 0; i < 20; i++) {
    const mid = (lo + hi) / 2;
    if (ease(mid) * n < k + 0.66) lo = mid;
    else hi = mid;
  }
  return p.start + p.dur * lo;
}
export function phaseText(t: number, words?: Partial<Record<Key, [string, string]>>, injections?: { short: string }[]): string {
  const p = player.phases.find((x) => t < x.start + x.dur) ?? player.phases[player.phases.length - 1];
  if (p?.key === 'needle' && injections && p.to > p.from) {
    const k = Math.min(injections.length - 1, Math.floor(ease((t - p.start) / p.dur) * injections.length));
    return injections.length > 1 ? `${k + 1} of ${injections.length}: ${injections[k].short}` : `The needle goes in: ${injections[0].short}`;
  }
  return p ? (words?.[p.key] ?? WORDS[p.key])[p.to > p.from ? 0 : 1] : '';
}

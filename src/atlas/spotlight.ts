// The explained word that is open right now (src/atlas/glossary.ts): the text marks it (Terms.tsx), the 3D view lights
// it up (Spotlight.tsx), and the 3D view reports back whether there is something to see.
import { useSyncExternalStore } from 'react';
import type { Term } from './glossary';

export const spot = {
  term: null as Term | null,
  /** the word in the text (the box is placed beside it) */
  el: null as HTMLElement | null,
  /** opened with a click or tap: stays until closed */
  pinned: false,
  /** lit: something lights up; away: known to the model, but not in this picture; null: nothing to show */
  seen: null as 'lit' | 'away' | null,
  /** where it is, if that point is outside the picture */
  outside: null as [number, number, number] | null,
};
let version = 0;
const subs = new Set<() => void>();
export const spotChanged = () => {
  version++;
  subs.forEach((f) => f());
};
export const useSpot = () => {
  useSyncExternalStore((f) => (subs.add(f), () => void subs.delete(f)), () => version, () => 0);
  return spot;
};
export function openSpot(term: Term, el: HTMLElement, pinned: boolean) {
  Object.assign(spot, { term, el, pinned, seen: null, outside: null });
  spotChanged();
}
export function closeSpot() {
  if (!spot.term) return;
  Object.assign(spot, { term: null, el: null, pinned: false, seen: null, outside: null });
  spotChanged();
}

// What the voice reads in each step, in order. One source for the app (which part is being read) and for the tool that
// makes the audio (tools/voice/): a recording is only offered while it says exactly what stands on the card.
import type { GuideDef } from './guides';

export interface VoicePart {
  /** the place on the card it belongs to */
  at: string;
  text: string;
}

/** "Do this. Then that." → the lines under "How" */
export const howLines = (actions: string) => actions.split(/(?<=\.)\s+(?=[A-Z])/);

const ORDINAL = ['First', 'Second', 'Third', 'Fourth'];

/** The step that numbs the area tells where each needle goes. */
export const isNumbing = (g: Pick<GuideDef, 'surgery'>, step: number) => {
  const v = g.surgery?.visual;
  return !!v?.[step]?.needle && !v[step - 1]?.needle;
};

export function voiceParts(g: { steps: { title: string; caption: string }[] } & Pick<GuideDef, 'surgery'>, step: number): VoicePart[] {
  const s = g.steps[step], n = g.surgery?.notes?.[step];
  const out: VoicePart[] = [{ at: 'title', text: s.title }, { at: 'caption', text: s.caption }];
  if (g.surgery?.injections && isNumbing(g, step))
    g.surgery.injections.forEach((x, i) => {
      const many = g.surgery!.injections!.length > 1;
      out.push({ at: `into-${i}`, text: `${many ? `${ORDINAL[i]} injection` : 'The injection'}: ${x.name}. Goes in: ${x.into}` }, { at: `to-${i}`, text: `Target: ${x.to}` });
    });
  if (n) {
    out.push({ at: 'goal', text: `The goal: ${n.goal}` });
    howLines(n.actions).forEach((t, i) => out.push({ at: `how-${i}`, text: i ? t : `How it is done. ${t}` }));
    out.push({ at: 'risks', text: `Risks: ${n.risks}` });
    if (n.pearl) out.push({ at: 'pearl', text: `A tip: ${n.pearl}` });
  }
  return out;
}

/** Short fingerprint of a step's words (FNV-1a). */
export function voiceKey(parts: VoicePart[]): string {
  let h = 0x811c9dc5;
  for (const c of parts.map((p) => p.text).join('\n')) h = Math.imul(h ^ c.codePointAt(0)!, 0x01000193) >>> 0;
  return h.toString(36);
}

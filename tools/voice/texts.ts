// What the voice has to read: every step of the public guides and procedures.
import { GUIDES } from '../../src/atlas/guides.ts';
import { voiceKey, voiceParts } from '../../src/atlas/voiceScript.ts';
import { SURGERIES } from '../../src/surgery/index.ts';
import { toGuide } from '../../src/surgery/logic.ts';

export const spoken = () =>
  [...GUIDES, ...SURGERIES.filter((d) => d.status === 'reviewed').map((d) => toGuide(d))].flatMap((g) =>
    g.steps.map((_, step) => {
      const parts = voiceParts(g, step);
      return { guide: g.id, step: step + 1, key: voiceKey(parts), parts: parts.map((p) => p.text) };
    }),
  );

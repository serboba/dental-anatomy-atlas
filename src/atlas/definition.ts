// Parsing of imported (Wikipedia-based) definitions. Shared by the app and the static SEO pages.

export type Block = { kind: 'h'; text: string } | { kind: 'p'; lines: string[] };
export interface Section {
  title: string;
  blocks: Block[];
}

// Encyclopedia sections that are off-topic for dental students.
const DROP_SECTION = /^(history|other animals|other mammals|other vertebrates|mammal evolution|etymology|external links|references|additional images|see also|society and culture|cosmetics|in animals|evolution)$/i;
const DROP_SUB = /^(tribosphenic|quadrate|bunodont|hypsodont|brachydont|zalambdodont|dilambdodont|lophodont|selenodont|secodont|other animals|other mammals|etymology|cosmetics|history)$/i;

/**
 * Parse an imported definition (wiki-style "== Heading ==", "=== Sub-heading ===")
 * into a summary and collapsible sections. Headings may be glued to the end of a
 * paragraph in the source, so they are first moved onto their own line.
 */
export function parseDefinition(text: string) {
  const norm = text.replace(/(={2,})\s*([^=\n]{1,80}?)\s*\1/g, '\n$1 $2 $1\n');
  const summary: string[] = [];
  const sections: Section[] = [];
  let cur: Section | null = null;
  let skipSection = false;
  let skipSub = false;
  for (const raw of norm.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const h = line.match(/^(={2,})\s*(.+?)\s*\1$/);
    if (h) {
      const level = h[1].length;
      const title = h[2];
      if (level === 2) {
        skipSection = DROP_SECTION.test(title);
        skipSub = false;
        cur = skipSection ? null : { title, blocks: [] };
        if (cur) sections.push(cur);
      } else {
        skipSub = DROP_SUB.test(title);
        if (cur && !skipSection && !skipSub) cur.blocks.push({ kind: 'h', text: title });
      }
      continue;
    }
    if (skipSection || skipSub) continue;
    if (!cur) {
      summary.push(line);
      continue;
    }
    const last = cur.blocks[cur.blocks.length - 1];
    if (last && last.kind === 'p') last.lines.push(line);
    else cur.blocks.push({ kind: 'p', lines: [line] });
  }
  return { summary, sections: sections.filter((s) => s.blocks.some((b) => b.kind === 'p')) };
}

/** Merge one-sentence lines into readable paragraphs (the source has one sentence per line). */
export function paragraphs(lines: string[], max = 99) {
  const out: string[] = [];
  let cur = '';
  for (const l of lines) {
    cur = cur ? `${cur} ${l}` : l;
    if (cur.length > 260) {
      out.push(cur);
      cur = '';
    }
  }
  if (cur) out.push(cur);
  return out.slice(0, max);
}


/**
 * Corrections to imported Wikipedia text, found in an independent dental review (2026-12-05).
 * [base name, line pattern, replacement (null = drop the line)]. Listed in docs/CONTENT.md.
 */
export const WIKI_FIXES: [string, RegExp, string | null][] = [
  ['Buccal nerve', /and from the second and third molar teeth\./, 'and from the buccal gingiva and mucosa of the lower molars (it does not supply the teeth themselves).'],
  ['Nasopalatine nerve', /surgery on the hard palate or the soft palate/, 'surgery on the anterior hard palate (behind the incisors and canines)'],
  ['Nasopalatine nerve', /\bperforms\b/, 'perform'],
  ['Incisive foramen', /infratrochlear|pterygoopalatine/i, null],
  ['Mandibular notch', /may be palpated to locate the parotid duct/, null],
  // factual audit 2026-12 (docs/AUDIT-2026-12.md)
  ['Infra-orbital nerve', /Within the infraorbital canal it has three branches,? the posterior superior alveolar nerve, middle superior alveolar nerve and anterior superior alveolar nerve\.?/i, 'In the infra-orbital groove and canal it gives off the middle superior alveolar nerve (when present) and the anterior superior alveolar nerve; the posterior superior alveolar nerve has already left the maxillary nerve in the pterygopalatine fossa.'],
  ['Infra-orbital nerve', /^\s*posterior superior alveolar nerve\.?\s*$/i, null],
  ['Infra-orbital nerve', /\bposterior superior alveolar nerve\.\s*(?=middle superior)/i, ''],
  ['Infra-orbital nerve', /Within infraorbital canal from proximal to distal:/, 'Within the infra-orbital groove and canal:'],
  ['Mental nerve', /It is a branch of the posterior trunk of the inferior alveolar nerve, which is itself a branch of the mandibular division of the trigeminal nerve \(CN V\)/, 'It is a terminal branch of the inferior alveolar nerve, which comes from the posterior trunk of the mandibular division of the trigeminal nerve (V3)'],
  ['Submandibular gland', /The superficial lobe comprises most of the gland, with the mylohyoid muscle runs under it\.?/, 'The superficial lobe, which is most of the gland, lies below the mylohyoid; the small deep lobe lies above it.'],
  ['Facial nerve (VII)', / \(the labyrinthine segment\)/, ''],
  ['Posterior superior alveolar nerve', /\(all but the mesiobuccal root\)/, '(the mesiobuccal root is supplied by the middle superior alveolar nerve in some people)'],
];
/** Sections of imported text that are wrong or garbled for a page (dropped entirely). */
export const WIKI_DROP_SECTIONS = new Set(['Incisive foramen']);

/** Tidy imported text: stripped citations leave "teeth.Anteriorly", "()", stray "<" and catalogue numbers. */
export function cleanText(t: string) {
  return t
    .split('\n')
    .filter((l) => !/^\s*Feneis\b/.test(l))
    .join('\n')
    .replace(/\s*<(?=[.\s,;]|$)/gm, '')
    .replace(/([a-z)])\.([A-Z])/g, '$1. $2')
    .replace(/\(\s*(English:\s*)?\)/g, '')
    .replace(/ {2,}/g, ' ')
    .replace(/ ([.,;])/g, '$1');
}

export function fixLines(base: string, lines: string[]) {
  const fixes = WIKI_FIXES.filter((f) => f[0] === base);
  if (!fixes.length) return lines;
  const out: string[] = [];
  for (let l of lines) {
    let drop = false;
    for (const [, re, to] of fixes) {
      if (!re.test(l)) continue;
      if (to === null) drop = true;
      else l = l.replace(re, to);
    }
    if (!drop) out.push(l);
  }
  return out;
}

/** Split an imported definition into text + its Wikipedia source URL. */
export function splitSource(def: string) {
  const url = def.match(/https?:\/\/[a-z]+\.wikipedia\.org\/wiki\/\S+/)?.[0];
  return { text: cleanText(def.replace(/https?:\/\/\S+/g, '').trim()), url };
}

/** Off-topic comparative-anatomy sentences (e.g. molars "in mammals"). */
export const OFF_TOPIC = /mammal|vertebrate|animals|species|opossum|armadillo/i;

/** Everything the app shows from an imported definition: cleaned, corrected, sectioned. */
export function prepareDefinition(base: string, raw: string) {
  const { text, url } = splitSource(raw);
  const parsed = parseDefinition(text);
  const summary = fixLines(base, parsed.summary).filter((l) => !OFF_TOPIC.test(l));
  const sections = WIKI_DROP_SECTIONS.has(base)
    ? []
    : parsed.sections
        .map((sec) => ({ ...sec, blocks: sec.blocks.map((b) => (b.kind === 'p' ? { ...b, lines: fixLines(base, b.lines).filter((l) => !OFF_TOPIC.test(l)) } : b)) }))
        .filter((sec) => sec.blocks.some((b) => b.kind === 'p' && b.lines.length));
  return { summary, sections, url };
}

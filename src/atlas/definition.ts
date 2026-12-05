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


// npm run glossary [-- -v]: checks the explained words (src/atlas/glossary.ts) against the model and against all texts they appear in.
import fs from 'node:fs';
import { SURGERIES } from '../src/surgery/index.ts';
import { teethOf } from '../src/surgery/logic.ts';
import { instrumentPicture } from '../src/surgery/instruments.ts';
import { TERMS, markTerms } from '../src/atlas/glossary.ts';

const verbose = process.argv.includes('-v');
const m = JSON.parse(fs.readFileSync(new URL('../public/models/head.manifest.json', import.meta.url), 'utf8'));
const layer = ['SurgeryLayer.tsx', 'instruments.tsx'].map((f) => fs.readFileSync(new URL(`../src/atlas/${f}`, import.meta.url), 'utf8')).join('');
const bad: string[] = [];
const bases = new Set(m.structures.map((s: { base: string }) => s.base)), marks = new Set(m.landmarks.map((l: { id: string }) => l.id));
const ids = new Set<string>();
for (const t of TERMS) {
  if (ids.has(t.id)) bad.push(`${t.id}: twice`);
  ids.add(t.id);
  for (const b of t.show?.bases ?? []) if (!bases.has(b)) bad.push(`${t.id}: no structure "${b}"`);
  for (const l of t.show?.marks ?? []) if (!marks.has(l) && !marks.has(`${l}_left`)) bad.push(`${t.id}: no landmark ${l}`);
  for (const p of t.show?.parts ?? []) if (!new RegExp(`seen(?:: |=)["']${p}["']|'${p}'`).test(layer)) bad.push(`${t.id}: nothing in the surgery layer is tagged "${p}"`);
  if (t.pic && !instrumentPicture(t.pic)) bad.push(`${t.id}: no picture "${t.pic}"`);
  if (!t.what && !t.pic) bad.push(`${t.id}: no text`);
}
const where = new Map<string, string[]>();
const guides = fs.readFileSync(new URL('../src/atlas/guides.ts', import.meta.url), 'utf8');
const note = (guide: string, text: string, teeth: Set<number>, used: Set<string>) => {
  for (const x of markTerms(text, { guide, teeth }, used)) if (x.term) where.set(x.term.id, [...(where.get(x.term.id) ?? []), `${guide}: ${text.slice(Math.max(0, text.indexOf(x.text) - 30), text.indexOf(x.text))}[${x.text}]`]);
};
let steps = 0, words = 0;
for (const d of SURGERIES) {
  if (d.status === 'hidden') continue;
  const teeth = new Set(teethOf(d));
  for (const s of d.steps) {
    const a = new Set<string>(), b = new Set<string>();
    note(`surgery-${d.id}`, s.scene.caption, teeth, a);
    for (const t of [s.goal, ...s.actions.split(/(?<=\.)\s+(?=[A-Z])/), s.risks, s.pearl ?? '']) note(`surgery-${d.id}`, t, teeth, b);
    for (const i of s.action === 'Anaesthetise' ? (d.injections ?? []) : []) for (const t of [i.into, i.to]) note(`surgery-${d.id}`, t, teeth, b);
    steps++;
    words += a.size + b.size;
  }
}
for (const [, c] of guides.matchAll(/caption: '((?:[^'\\]|\\.)*)'/g)) note('guide', c, new Set(), new Set());
for (const t of TERMS) if (!where.has(t.id)) bad.push(`${t.id}: not used in any text`);
if (verbose) for (const [id, w] of where) console.log(`${id} (${w.length})\n   ${[...new Set(w)].slice(0, 6).join('\n   ')}`);
console.log(`${TERMS.length} words, ${steps} procedure steps, on average ${(words / steps).toFixed(1)} underlined per step`);
for (const b of bad) console.log(`  ✗ ${b}`);
console.log(bad.length ? `${bad.length} problems` : '  ✓ every word exists in the model (or says nothing about it) and is used');
process.exit(bad.length ? 1 : 0);

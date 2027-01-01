// npm run voice -- texts   what the voice has to read, as JSON (input of speak.py)
// npm run voice -- check   every step has a recording of exactly the words on its card
import fs from 'node:fs';
import { spoken } from './texts.ts';

const all = spoken();
if (process.argv[2] === 'texts') console.log(JSON.stringify(all, null, 1));
else {
  const file = (p: string) => new URL(`../../${p}`, import.meta.url);
  const index = JSON.parse(fs.readFileSync(file('src/atlas/voice.json'), 'utf8')) as Record<string, ({ key: string; file: string; starts: number[] } | null)[]>;
  const bad = all.flatMap((x) => {
    const r = index[x.guide]?.[x.step - 1];
    if (!r) return [`${x.guide}/${x.step}: no recording`];
    if (r.key !== x.key) return [`${x.guide}/${x.step}: the text has changed since it was recorded (the Listen button is hidden)`];
    if (r.starts.length !== x.parts.length || !fs.existsSync(file(`public/voice/${r.file}`))) return [`${x.guide}/${x.step}: ${r.file} is missing or incomplete`];
    return [];
  });
  for (const b of bad) console.log(`  ✗ ${b}`);
  console.log(bad.length ? `${bad.length} of ${all.length} steps need a new recording: tools/voice/README.md` : `  ✓ ${all.length} steps, each with a recording of its words`);
  process.exit(bad.length ? 1 : 0);
}

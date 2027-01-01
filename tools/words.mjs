// Opens every underlined word of every step in a real browser and says whether something lit up in the 3D view.
// npm run preview:local, then: node tools/words.mjs [guide id …]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const base = 'http://127.0.0.1:4173';
const all = ['simple-extraction', 'filling', 'root-canal', 'caldwell-luc', 'implant', 'apicoectomy', 'wisdom-tooth', 'sectioned-molar', 'sinus-lift'];
const ids = process.argv.slice(2).length ? process.argv.slice(2) : all;
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const rows = new Map();
let errors = 0;
const jobs = [...ids];
const t0 = Date.now();
const run = async () => {
  const p = await b.newPage({ viewport: { width: 1110, height: 400 } });
  p.on('pageerror', (e) => (errors++, console.log('ERR', e.message)));
  for (let id; (id = jobs.shift()); ) {
    await p.goto('about:blank');
    await p.goto(`${base}/#g=surgery-${id}/1`);
    await p.waitForFunction(() => window.__odontSurgery && !window.__odontSurgery.busy(), null, { timeout: 60000 });
    console.log(id, Math.round((Date.now() - t0) / 1000), 's');
    const steps = await p.locator('.atlas-guide-dots button').count();
    for (let s = 1; s <= steps; s++) {
      if (process.env.V) console.log(`  ${id}/${s}`, Math.round((Date.now() - t0) / 1000), 's');
      await p.evaluate((h) => void (location.hash = h), `#g=surgery-${id}/${s}`);
      await p.waitForTimeout(600);
      const got = await p.evaluate(async () => {
        document.querySelector('.atlas-guide-details')?.setAttribute('open', '');
        const out = [], seen = new Set(), wait = (ms) => new Promise((r) => setTimeout(r, ms));
        for (const w of document.querySelectorAll('.atlas-term')) {
          w.click();
          await wait(20);
          for (let i = 0; i < 40 && document.querySelector('.atlas-term-box')?.dataset.where === 'wait'; i++) await wait(50);
          const box = document.querySelector('.atlas-term-box');
          const name = box?.querySelector('h3')?.textContent ?? '(no box)';
          const where = [...(box?.querySelectorAll('.atlas-term-where') ?? [])].map((x) => x.textContent).join(' ') || `text only (${box?.dataset.where})`;
          const turn = box?.querySelector('.atlas-btn-tonal') ? ' (outside the picture)' : '';
          w.click();
          await wait(40);
          if (!seen.has(name)) out.push([name, where + turn]);
          seen.add(name);
        }
        return out;
      });
      for (const [name, where] of got) {
        const r = rows.get(name) ?? rows.set(name, new Map()).get(name);
        r.set(where, [...(r.get(where) ?? []), `${id}/${s}`]);
      }
    }
  }
};
await Promise.all([run(), run(), run()]);
await b.close();
for (const [name, r] of [...rows].sort()) console.log(name, '\n  ' + [...r].map(([w, at]) => `${w}: ${at.join(' ')}`).join('\n  '));
console.log(`${rows.size} words, ${errors} errors`);

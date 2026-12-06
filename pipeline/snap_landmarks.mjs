// Put landmarks that float off the bone onto the nearest bone surface and mark them approximate.
//   npm run build && npm run preview:local   # other terminal
//   node pipeline/snap_landmarks.mjs [--dry]
// Z-Anatomy stores some landmarks as label anchors 0.5–3 cm away from the bone. Landmarks further
// than SNAP_MIN from the bone are moved to the closest bone point and get `approx: true` (shown in
// the UI as "Approximate position"). Those further than HIDE_OVER are marked `hidden: true`
// (their source position is too far off to place them meaningfully) — review them by eye.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILE = path.join(ROOT, 'public/models/head.manifest.json');
const SNAP_MIN = 0.3; // cm
const HIDE_OVER = Number(process.env.HIDE_OVER ?? 99); // cm
const DRY = process.argv.includes('--dry');
// Checked by eye (2026-12-06): source positions far behind the chin — snapping can't fix them. Hidden until
// placed by hand (genial tubercles / genion belong on the inner surface of the symphysis).
const HIDE_IDS = new Set(['lm_genion', 'lm_inferior_mental_spine', 'lm_superior_mental_spine']);
const CHROME = process.env.CHROME || ['/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((p) => fs.existsSync(p));
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--no-proxy-server', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage();
await p.goto('http://127.0.0.1:4173/?shot', { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => window.__odontSnap, { timeout: 60000 });
const res = await p.evaluate(() => window.__odontSnap());
await b.close();

const m = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const round = (v) => Math.round(v * 1000) / 1000;
for (const r of res) {
  const l = m.landmarks.find((x) => x.id === r.id);
  if (l && HIDE_IDS.has(l.id)) {
    l.hidden = true;
    continue;
  }
  if (!l || r.distance === null || r.distance < SNAP_MIN || l.computed) continue;
  console.log(`${r.id.padEnd(44)} ${r.distance.toFixed(2)} cm → ${r.distance > HIDE_OVER ? 'hidden' : 'snapped'}`);
  if (r.distance > HIDE_OVER) l.hidden = true;
  else {
    l.position = r.point.map(round);
    l.approx = true;
  }
}
// same layout as the Blender pipeline writes (python json indent=0): one value per line
if (!DRY) fs.writeFileSync(FILE, JSON.stringify(m, null, '\u0000').replace(/\n\u0000+/g, '\n'));

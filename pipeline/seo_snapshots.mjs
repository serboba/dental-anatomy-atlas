// Pictures + measured neighbours for the static SEO pages (/anatomy/<slug>/).
//
//   npm run build && npm run preview:local          # in another terminal
//   node pipeline/seo_snapshots.mjs [baseURL] [--only=id,id] [--force]
//
// For every page (one per structure name, left side preferred; one per landmark) it opens
// `/?shot#s=<id>` (clean render, selection isolated), saves a 1200×630 JPEG to
// public/shots/<id>.jpg and the neighbours measured by the app to src/seo/neighbours.json.
// Re-run after changing the 3D model. Existing pictures are skipped unless --force.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const BASE = (args.find((a) => !a.startsWith('--')) || 'http://127.0.0.1:4173/').replace(/\/?$/, '/');
const ONLY = args.find((a) => a.startsWith('--only='))?.slice(7).split(',');
const FORCE = args.includes('--force');
// --nb-only: recompute neighbours.json without new pictures (after changing src/atlas/neighbours.ts)
const NB_ONLY = args.includes('--nb-only');
const SHOTS = path.join(ROOT, 'public/shots');
const NB_FILE = path.join(ROOT, 'src/seo/neighbours.json');
fs.mkdirSync(SHOTS, { recursive: true });

const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/models/head.manifest.json'), 'utf8'));
// One representative per page: the left (or unpaired) one. Attachment areas get no page.
const seen = new Set();
const ids = [];
const pick = (key, id, isRight) => {
  if (seen.has(key) || isRight) return;
  seen.add(key);
  ids.push(id);
};
for (const s of manifest.structures) if (s.system !== 'attachments') pick('s:' + s.base, s.id, s.side === 'right');
for (const l of manifest.landmarks) pick('l:' + l.name.replace(/ \((left|right)\)$/, ''), l.id, / \(right\)$/.test(l.name));
const todo = ONLY ?? ids;

const nb = fs.existsSync(NB_FILE) ? JSON.parse(fs.readFileSync(NB_FILE, 'utf8')) : {};
const CHROME = process.env.CHROME || ['/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((p) => fs.existsSync(p));
const GPU = process.env.GPU === '1' ? ['--use-angle=gl', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--no-proxy-server', ...GPU] });
const page = await browser.newPage();
await page.setViewport({ width: 1200, height: 630 });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

let done = 0;
for (const id of todo) {
  const file = path.join(SHOTS, `${id}.jpg`);
  const isLandmark = id.startsWith('lm_');
  if (NB_ONLY && isLandmark) continue;
  if (!NB_ONLY && !FORCE && fs.existsSync(file) && (isLandmark || nb[id])) continue;
  try {
    await page.goto('about:blank');
    await page.goto(`${BASE}?shot#s=${id}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForSelector('canvas', { timeout: 60000 });
    if (!isLandmark) {
      await page.waitForFunction((x) => window.__odontNeighbours?.forId === x, { timeout: 60000 }, id);
      const n = await page.evaluate(() => window.__odontNeighbours);
      nb[id] = { inside: n.inside, touches: n.touches, near: n.near };
    }
    if (!NB_ONLY) {
      await wait(1800); // camera move + fades
      await page.screenshot({ path: file, type: 'jpeg', quality: 78 });
    }
    done++;
    if (done % 10 === 0) {
      fs.writeFileSync(NB_FILE, JSON.stringify(nb));
      console.log(`${done} done`);
    }
  } catch (e) {
    console.error(`✗ ${id}: ${e.message}`);
  }
}
fs.writeFileSync(NB_FILE, JSON.stringify(nb));
console.log(`finished: ${done} new pictures, ${Object.keys(nb).length} neighbour sets`);

// Visual guides: one picture per step → public/shots/guides/<guide>-<step>.jpg
if ((!ONLY || args.includes('--guides')) && !NB_ONLY) {
  const GDIR = path.join(SHOTS, 'guides');
  fs.mkdirSync(GDIR, { recursive: true });
  await page.goto(`${BASE}?shot`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__odontGuides, { timeout: 60000 });
  const guides = await page.evaluate(() => window.__odontGuides);
  let g = 0;
  for (const { id, steps } of guides) {
    for (let n = 1; n <= steps; n++) {
      const file = path.join(GDIR, `${id}-${n}.jpg`);
      if (!FORCE && fs.existsSync(file)) continue;
      await page.goto('about:blank');
      await page.goto(`${BASE}?shot#g=${id}/${n}`, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('canvas', { timeout: 60000 });
      await wait(3000);
      await page.screenshot({ path: file, type: 'jpeg', quality: 80 });
      g++;
    }
  }
  console.log(`guides: ${g} new step pictures`);
}
await browser.close();

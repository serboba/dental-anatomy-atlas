import { createRequire } from 'node:module';
const require = createRequire('/home/user/dental-anatomy-atlas/package.json');
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path');
const ROOT = '/home/user/dental-anatomy-atlas';
const OUT = path.join(ROOT, 'public/shots/topics');
fs.mkdirSync(OUT, { recursive: true });
const only = process.argv[2];
const pages = [];
const walk = (d) => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else if (f === 'index.html') pages.push(p); } };
walk(path.join(ROOT, 'dist'));
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
for (const f of pages) {
  const html = fs.readFileSync(f, 'utf8');
  const m = html.match(/<a class="btn big" href="\/#scene=([^"]+)">See it in 3D/);
  if (!m) continue;
  const slug = path.relative(path.join(ROOT, 'dist'), path.dirname(f)).replace(/\//g, '-');
  if (only && !slug.includes(only)) continue;
  const p = await b.newPage({ viewport: { width: 1200, height: 630 } });
  await p.goto(`http://127.0.0.1:4173/?shot#scene=${m[1].replace(/&amp;/g, '&')}&step=1`);
  await p.waitForSelector('canvas', { timeout: 60000 });
  await p.waitForFunction(() => window.__odontScene, null, { timeout: 60000 });
  await p.waitForTimeout(3000);
  const rep = JSON.parse(await p.evaluate(() => window.__odontScene));
  await p.screenshot({ path: path.join(OUT, slug + '.jpg'), type: 'jpeg', quality: 80 });
  console.log(slug, rep.missing?.length ? 'MISSING ' + JSON.stringify(rep.missing) : 'ok');
  await p.close();
}
await b.close();

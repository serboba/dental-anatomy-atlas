// Pictures of the instruments for the step card (public/shots/instruments/<id>.png, transparent), from our own models:
//   node pipeline/instrument_shots.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { createServer } from 'vite';
const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'public/shots/instruments');
fs.mkdirSync(OUT, { recursive: true });
const server = await createServer({ root: ROOT, logLevel: 'error', server: { port: 5199 } });
await server.listen();
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const p = await b.newPage();
  p.on('pageerror', (e) => console.error(e.message));
  await p.goto(`${server.resolvedUrls.local[0]}pipeline/instrument_shots.html`);
  await p.waitForFunction(() => window.pictures, null, { timeout: 60000 });
  for (const id of await p.evaluate(() => window.pictures)) {
    const url = await p.evaluate((x) => window.shot(x), id);
    fs.writeFileSync(path.join(OUT, `${id}.png`), Buffer.from(url.split(',')[1], 'base64'));
  }
} finally {
  await b.close();
  await server.close();
}

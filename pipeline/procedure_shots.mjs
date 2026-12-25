// Pictures of the procedure pages (public/shots/procedures/<slug>-<step>.jpg, 1200×630) — taken in the middle of the
// action, with the instrument at work.   npm run build && npm run preview:local; node pipeline/procedure_shots.mjs [slug]
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// per step: the pose the picture shows (null = the end of the step)
const P = {
  'simple-tooth-extraction': ['simple-extraction', [null, { needle: 1, numb: 0.3 }, { incision: 0.55 }, { luxate: 0.36 }, { wholeOut: 0.16 }, null, null, null]],
  'composite-filling': ['filling', [null, { needle: 1, numb: 0.3 }, null, { prep: 0.5 }, { etch: 0.4 }, { fill: 0.5 }, null]],
};
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--hide-scrollbars'] });
const p = await b.newPage({ viewport: { width: 1200, height: 630 } });
for (const [slug, [id, poses]] of Object.entries(P)) {
  if (process.argv[2] && process.argv[2] !== slug) continue;
  for (const [i, pose] of poses.entries()) {
    await p.goto('about:blank');
    await p.goto(`http://127.0.0.1:4173/?shot#g=surgery-${id}/${i + 1}`);
    await p.waitForFunction(() => window.__odontSurgery && !window.__odontSurgery.busy(), null, { timeout: 240000 });
    await p.waitForTimeout(2500);
    if (pose) await p.evaluate((s) => window.__odontSurgery.pose({ ...window.__odontSurgery.state(), ...s }), pose);
    await p.waitForTimeout(1500);
    await p.screenshot({ path: path.join(ROOT, `public/shots/procedures/${slug}-${i + 1}.jpg`), type: 'jpeg', quality: 80 });
  }
}
await b.close();

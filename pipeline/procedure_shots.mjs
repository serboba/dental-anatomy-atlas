// Pictures of the procedure pages (public/shots/procedures/<slug>-<step>.jpg, 1200×630) — taken in the middle of the
// action, with the instrument at work.   npm run build && npm run preview:local; node pipeline/procedure_shots.mjs [slug]
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// a camera round tooth 36 (its own axes, from the root canal kit): direction [cheek, front, up], distance, height of the target
const cam36 = (d, dist, h) => {
  const C = [2.28, -1.44, 1.45], U = [-0.2531, 0.8984, 0.3589], B = [0.9239, 0.1145, 0.3651], M = [-0.2869, -0.424, 0.859];
  const v = [0, 1, 2].map((i) => B[i] * d[0] + M[i] * d[1] + U[i] * d[2]), l = Math.hypot(...v);
  const target = C.map((x, i) => x + U[i] * h);
  return { target, eye: target.map((x, i) => x + (v[i] / l) * dist) };
};
// a camera on the window of the sinus lift (its centre from the kit), from the cheek and a little below
const camWindow = (dist) => {
  const target = [3.2, 1.0, 1.75], v = [0.94, -0.3, 0.12], l = Math.hypot(...v);
  return { target, eye: target.map((x, i) => x + (v[i] / l) * dist) };
};
// per step: the pose the picture shows (null = the end of the step)
const P = {
  'simple-tooth-extraction': ['simple-extraction', [null, { needle: 1, numb: 0.3 }, { incision: 0.3 }, { luxate: 0.36 }, { wholeOut: 0.16 }, null, null, null]],
  'composite-filling': ['filling', [null, { needle: 1, numb: 0.3 }, null, { prep: 0.5 }, { etch: 0.4 }, { fill: 0.5 }, null]],
  'root-canal-treatment': ['root-canal', [null, { needle: 1, numb: 0.3 }, null, { access: 0.75, xray: 0 }, null, { shape: 0.5 }, { obturate: 0.6 }, null], { 1: cam36([1, 0.1, 0.2], 5.2, -0.1), 4: cam36([0.3, 0.12, 1], 4.4, 0.5), 5: cam36([1, 0.1, 0.25], 5, 0), 6: cam36([1, 0.1, 0.2], 4.6, -0.2), 7: cam36([1, 0.1, 0.2], 4.6, -0.2), 8: cam36([0.6, -0.5, 1], 6, 0.4) }],
  'dental-implant': ['implant', [null, { needle: 0.3, numb: 0.3 }, { incision: 0.5 }, null, { drill: 0.5 }, { widen: 0.5 }, { fixture: 0.45 }, null, null, null]],
  apicoectomy: ['apicoectomy', [null, { needle: 0.6, numb: 0.3 }, { incision: 0.5 }, { flap: 0.6 }, { bone: 0.6 }, { curette: 0.5 }, { resect: 0.42 }, { retro: 0.5 }, { retrofill: 0.5 }, null]],
  'wisdom-tooth-removal': ['wisdom-tooth', [null, { needle: 0.3, numb: 0.3 }, { incision: 0.5 }, { flap: 0.75 }, { bone: 0.6 }, { cut: 0.5 }, { crownOut: 0.5 }, { rootsOut: 0.5 }, null, null]],
  'sectioned-tooth-extraction': ['sectioned-molar', [null, { needle: 0.3, numb: 0.3 }, { incision: 0.5 }, { cut: 0.6 }, { luxate: 0.6 }, { crownOut: 0.5 }, { rootsOut: 0.5 }, null, null, null]],
  'sinus-lift': ['sinus-lift', [null, { needle: 0.3, numb: 0.3 }, { flap: 0.6 }, { bone: 0.6 }, { lift: 0.6 }, { widen: 0.5 }, { graft: 0.3 }, { fixture: 0.45 }, null, null, null], { 4: camWindow(4.6), 9: camWindow(4.6) }],
  'caldwell-luc': ['caldwell-luc', [null, { needle: 0.3, numb: 0.3 }, { incision: 0.45 }, { flap: 0.55 }, { bone: 0.6 }, { retrieve: 0.6 }, null]],
};
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--hide-scrollbars'] });
const p = await b.newPage({ viewport: { width: 1200, height: 630 } });
for (const [slug, [id, poses, cams]] of Object.entries(P)) {
  if (process.argv[2] && process.argv[2] !== slug) continue;
  for (const [i, pose] of poses.entries()) {
    if (process.argv[3] && !process.argv[3].split(',').includes(String(i + 1))) continue;
    await p.goto('about:blank');
    await p.goto(`http://127.0.0.1:4173/?shot#g=surgery-${id}/${i + 1}`);
    await p.waitForFunction(() => window.__odontSurgery && !window.__odontSurgery.busy(), null, { timeout: 240000 });
    await p.waitForTimeout(2500);
    if (pose) await p.evaluate((s) => window.__odontSurgery.pose({ ...window.__odontSurgery.state(), ...s }), pose);
    const cam = cams?.[i + 1];
    if (cam) await p.evaluate((c) => window.__odontSurgery.lookAt(c.eye, c.target), cam);
    await p.waitForTimeout(1500);
    await p.screenshot({ path: path.join(ROOT, `public/shots/procedures/${slug}-${i + 1}.jpg`), type: 'jpeg', quality: 80 });
  }
}
await b.close();

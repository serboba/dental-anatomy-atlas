// Records a surgery walkthrough as a video, frame by frame on a virtual clock (smooth even without a GPU).
//   npm run build && npm run preview:local          # other terminal
//   node pipeline/record_surgery.mjs <surgery id> <frames dir> [--size 1280x720] [--dpr 1.5] [--phone]
//   ffmpeg -framerate 30 -i <frames>/%05d.jpg -c:v libx264 -crf 20 -pix_fmt yuv420p media/<id>.mp4
// Each step: the card appears, the 3D animation of that step plays (driven by the checked surgery state),
// then the picture holds so the caption can be read.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire('/opt/node-tools/node_modules/');
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = await import('playwright')); }

const [id = 'third-molar', OUT = 'media/frames'] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const phone = process.argv.includes('--phone');
const [W, H] = (arg('size', phone ? '440x956' : '1280x720')).split('x').map(Number);
const DPR = Number(arg('dpr', phone ? '2' : '1.5'));
const FPS = 30;
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--hide-scrollbars'] });
const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DPR, isMobile: phone, hasTouch: phone });
await ctx.addInitScript(() => { try { localStorage.setItem('atlas-notice-dismissed-v1', '1'); localStorage.setItem('atlas-tour-done-v1', '1'); } catch {} });
const p = await ctx.newPage();
await p.clock.install();
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
await p.goto(`http://127.0.0.1:4173/#g=surgery-${id}/1`);
// let it load on the real network, while the virtual clock ticks
for (let i = 0; i < 200; i++) {
  await p.clock.runFor(100);
  if (await p.evaluate(() => !!document.querySelector('.atlas-canvas canvas') && !document.querySelector('.atlas-stage .atlas-status') && !!window.__odontSurgery)) break;
  await new Promise((r) => setTimeout(r, 100));
}
// from here on time only moves when we say so (the clock would otherwise flow on while a frame is captured)
await p.clock.pauseAt(new Date((await p.evaluate(() => Date.now())) + 1500));
let n = 0;
const frame = async () => {
  await p.clock.runFor(1000 / FPS);
  await p.screenshot({ path: path.join(OUT, String(n++).padStart(5, '0') + '.jpg'), type: 'jpeg', quality: 90 });
};
const hold = async (s) => { for (let i = 0; i < s * FPS; i++) await frame(); };
const busy = () => p.evaluate(() => window.__odontSurgery?.busy() ?? false);
const steps = await p.evaluate(() => document.querySelectorAll('.atlas-guide-dots button').length);
console.log('steps', steps);
await hold(1.5);
for (let s = 0; s < steps; s++) {
  if (s > 0) await p.keyboard.press('ArrowRight');
  await hold(0.6);
  let guard = 0;
  while ((await busy()) && guard++ < 20 * FPS) await frame();
  await hold(phone ? 3.2 : 2.8);
  console.log('step', s + 1, 'frames', n);
}
await hold(1);
await b.close();
console.log(errs.length ? errs : 'no page errors', n, 'frames');

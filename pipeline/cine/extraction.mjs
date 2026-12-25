// Cinematic reel: simple extraction of 35. node extraction.mjs [--stills]
import fs from 'node:fs';
import path from 'node:path';
import { open, set, lerp, ease, norm, add } from './lib.mjs';
const S = process.env.CINE_OUT ?? '/tmp/odont-cine/'; fs.mkdirSync(S, { recursive: true });
const STILLS = process.argv.includes('--stills');
const FPS = 30;
// jump the app's own step animation in one frame: each software-rendered frame is slow
const goStep = async (p, id, step) => {
  await p.evaluate((h) => { location.hash = h; }, `#g=surgery-${id}/${step}`);
  for (let i = 0; i < 3; i++) await p.clock.fastForward(1500);
};
const B = [0.916, 0, 0.4], M = [-0.4, 0, 0.916], O = [0, 1, 0];
const dir = (b, m, o) => norm([B[0] * b + M[0] * m + O[0] * o, B[1] * b + M[1] * m + O[1] * o, B[2] * b + M[2] * m + O[2] * o]);
const cam = (target, d, dist) => ({ target, eye: add(target, d, dist) });
const lerpCam = (a, b, t) => {
  // orbit-ish: interpolate direction and distance separately (smooth arcs, no dip through the target)
  const da = norm(a.eye.map((x, i) => x - a.target[i])), db = norm(b.eye.map((x, i) => x - b.target[i]));
  const ra = Math.hypot(...a.eye.map((x, i) => x - a.target[i])), rb = Math.hypot(...b.eye.map((x, i) => x - b.target[i]));
  const target = lerp(a.target, b.target, t);
  return { target, eye: add(target, norm(lerp(da, db, t)), ra + (rb - ra) * t) };
};
const BASE = { solid: 1, needle: 0, numb: 1, incision: 1, luxate: 1, wholeOut: 0, inspect: 0, away: 0, gauze: 0 };
const SHOTS = [
  { step: 1, dur: 4.5, cap: ['Tooth 35', 'lower second premolar'],
    a: cam([1.7, -1.7, 2.3], dir(0.7, 0.75, 0.35), 15), b: cam([2.0, -1.85, 2.18], dir(1, 0.15, 0.18), 8.5),
    pose: () => ({ solid: 0 }) },
  { step: 2, dur: 4.5, cap: ['Numb it', 'inferior alveolar nerve block'],
    a: cam([1.9, -0.5, 0.6], norm([-0.35, 0.55, 1]), 24), b: cam([2.5, -0.2, 0], norm([-0.25, 0.5, 1]), 18),
    pose: (t) => ({ solid: 0, needle: ease(t / 0.5), numb: ease((t - 0.35) / 0.6) }) },
  { step: 3, dur: 3.5, cap: ['Release the gum', 'around the neck of the tooth'],
    a: cam([2.05, -0.75, 2.25], dir(0.85, 0.6, 0.75), 11), b: cam([2.0, -1.0, 2.2], dir(0.95, 0.1, 0.7), 7),
    pose: (t) => ({ ...BASE, luxate: 0, incision: ease(t / 0.85) }) },
  { step: 4, dur: 4, cap: ['Loosen it', 'gently, with an elevator'],
    a: cam([2.1, -0.95, 2.4], dir(1, 0.55, 0.45), 11), b: cam([2.0, -1.15, 2.25], dir(1, 0.25, 0.35), 7.5),
    pose: (t) => ({ ...BASE, luxate: Math.min(0.999, t) }) },
  { step: 5, dur: 5.5, cap: ['Lift it out', 'along the root — no bone removed'],
    a: cam([2.0, -1.4, 2.2], dir(1, 0.45, 0.15), 8.5), b: cam([1.9, -0.2, 2.5], dir(1, 0.35, 0.3), 14),
    pose: (t) => ({ ...BASE, wholeOut: ease((t - 0.1) / 0.85) }) },
  { step: 6, dur: 3.5, cap: ['Check the root', 'complete, nothing left behind'],
    a: cam([2.6, -0.05, 3.1], dir(0.9, 0.2, 0.4), 9), b: cam([2.6, -0.05, 3.1], dir(0.9, -0.2, 0.35), 7),
    pose: (t) => ({ ...BASE, wholeOut: 1, inspect: ease(t / 0.7) }) },
  { step: 7, dur: 3.5, cap: ['Check the socket', 'clean, and filling with blood'],
    a: cam([1.97, -1.15, 2.2], dir(0.75, 0.35, 1), 7), b: cam([1.97, -1.4, 2.2], dir(0.45, 0.1, 1), 5),
    pose: () => ({ ...BASE, wholeOut: 1, inspect: 1, away: 1 }) },
  { step: 8, dur: 4.5, cap: ['Bite on gauze', 'free 3D dental anatomy · odont.app'],
    a: cam([1.97, -1.1, 2.3], dir(0.6, 0.3, 1), 7), b: cam([1.8, -1.2, 2.1], dir(0.75, 0.5, 0.75), 11),
    pose: (t) => ({ ...BASE, wholeOut: 1, inspect: 1, away: 1, gauze: 0.45 + 0.55 * ease(t / 0.4) }) },
];

const { b, p } = await open('simple-extraction', 1);
await p.evaluate(() => {
  const d = document.createElement('div');
  d.id = 'cap';
  d.innerHTML = '<b></b><span></span>';
  d.style.cssText = 'position:fixed;left:0;right:0;top:0;padding:8% 0 9%;background:linear-gradient(rgba(240,246,248,.92) 0,rgba(240,246,248,.85) 62%,rgba(240,246,248,0) 100%);text-align:center;font-family:Inter,system-ui,sans-serif;color:#10242c;pointer-events:none;z-index:99;transition:none';
  d.querySelector('b').style.cssText = 'display:block;font-size:88px;font-weight:650;letter-spacing:-1.5px;text-shadow:0 2px 24px rgba(255,255,255,.9)';
  d.querySelector('span').style.cssText = 'display:block;margin-top:14px;font-size:46px;font-weight:450;color:#3d5560;text-shadow:0 2px 18px rgba(255,255,255,.95)';
  document.body.appendChild(d);
});
const caption = (c, o) => p.evaluate(({ c, o }) => { const d = document.getElementById('cap'); d.querySelector('b').textContent = c[0]; d.querySelector('span').textContent = c[1]; d.style.opacity = o; }, { c, o });
const OUT = S + 'frames-ext';
if (!STILLS) { fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true }); }
let n = 0;
const ONLY = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',').map(Number);
for (const [i, sh] of SHOTS.entries()) {
  if (ONLY && !ONLY.includes(i + 1)) continue;
  await goStep(p, 'simple-extraction', sh.step);
  const N = Math.round(sh.dur * FPS);
  const ts = STILLS ? [0, 0.5, 1] : [...Array(N).keys()].map((k) => k / (N - 1));
  for (const t of ts) {
    const c = lerpCam(sh.a, sh.b, ease(t));
    await set(p, c, sh.pose(t));
    await caption(sh.cap, Math.min(1, t * sh.dur / 0.35, (1 - t) * sh.dur / 0.25 + (i === SHOTS.length - 1 ? 1 : 0)));
    await p.clock.fastForward(1000 / FPS);
    await set(p, c, null);
    if (STILLS) await p.clock.fastForward(300);
    await p.screenshot({ path: STILLS ? `${S}ex-${i + 1}-${t}.jpg` : path.join(OUT, String(n++).padStart(5, '0') + '.jpg'), type: 'jpeg', quality: 90 });
  }
  console.log('shot', i + 1, 'frames', n);
}
await b.close();

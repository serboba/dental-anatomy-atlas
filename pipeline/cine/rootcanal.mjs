// Cinematic reel: root canal treatment of 36. node rootcanal.mjs [--stills] [--only=1,2]
import fs from 'node:fs';
import path from 'node:path';
import { open, set, lerp, ease, norm, add } from './lib.mjs';
const S = process.env.CINE_OUT ?? '/tmp/odont-cine/'; fs.mkdirSync(S, { recursive: true });
const STILLS = process.argv.includes('--stills');
const FPS = 30;
const ID = 'root-canal';
// tooth frame of 36, from the kit (public/models/surgery/root-canal.json → endo)
const C = [2.28, -1.44, 1.45];
const U = [-0.2531, 0.8984, 0.3589], B = [0.9239, 0.1145, 0.3651], M = [-0.2869, -0.424, 0.859];
const dir = (b, m, u) => norm([0, 1, 2].map((i) => B[i] * b + M[i] * m + U[i] * u));
const at = (b, m, u) => [0, 1, 2].map((i) => C[i] + B[i] * b + M[i] * m + U[i] * u);
// jump the app's own step animation (0.9 s camera move) in one frame: each software-rendered frame is slow
const goStep = async (p, id, step) => {
  await p.evaluate((h) => { location.hash = h; }, `#g=surgery-${id}/${step}`);
  for (let i = 0; i < 3; i++) await p.clock.fastForward(1500);
};
const cam = (target, d, dist) => ({ target, eye: add(target, d, dist) });
const lerpCam = (a, b, t) => {
  const da = norm(a.eye.map((x, i) => x - a.target[i])), db = norm(b.eye.map((x, i) => x - b.target[i]));
  const ra = Math.hypot(...a.eye.map((x, i) => x - a.target[i])), rb = Math.hypot(...b.eye.map((x, i) => x - b.target[i]));
  const target = lerp(a.target, b.target, t);
  return { target, eye: add(target, norm(lerp(da, db, t)), ra + (rb - ra) * t) };
};
const Z = { solid: 0, needle: 0, numb: 0, xray: 0, dam: 0, access: 0, files: 0, shape: 0, obturate: 0, seal: 0 };
const OPEN = { ...Z, numb: 1, xray: 1, dam: 0.25, access: 1 }; // dam faint: side views look through it // working view: tooth see-through, dam on
const SHOTS = [
  { step: 1, dur: 4.5, cap: ['Tooth 36', 'inflamed pulp — root canal treatment'],
    a: cam(at(0, 0, 0.2), dir(0.8, 0.6, 0.45), 11), b: cam(at(0, 0, -0.2), dir(1, 0.1, 0.2), 7),
    pose: (t) => ({ ...Z, solid: 1 - ease(t / 0.4), xray: ease((t - 0.2) / 0.5) }) },
  { step: 2, dur: 4, cap: ['Numb it', 'inferior alveolar nerve block'],
    a: cam([1.9, -0.5, 0.6], norm([-0.35, 0.55, 1]), 24), b: cam([2.5, -0.2, 0], norm([-0.25, 0.5, 1]), 18),
    pose: (t) => ({ ...Z, needle: ease(t / 0.5), numb: ease((t - 0.35) / 0.6) }) },
  { step: 3, dur: 3.5, cap: ['Rubber dam', 'only the tooth comes through'],
    a: cam(at(0, 0, 0.6), dir(0.7, 0.5, 0.9), 13), b: cam(at(0, 0, 0.6), dir(0.6, -0.1, 1), 12),
   
    pose: (t) => ({ ...Z, solid: 1 - ease((t - 0.55) / 0.35), numb: 1, dam: ease(t / 0.8) }) },
  { step: 4, dur: 4.5, cap: ['Open the pulp chamber', 'straight in through the biting surface'],
    a: cam(at(0, 0, 0.7), dir(0.55, 0.15, 1), 10), b: cam(at(0, 0, 0.5), dir(0.22, 0.1, 1), 5.5),
   
    pose: (t) => ({ ...Z, numb: 1, dam: 1, access: Math.min(0.999, ease(t / 0.95)) }) },
  { step: 4, dur: 3.5, cap: ['The chamber floor', 'here the canals begin'],
    a: cam(at(0, 0, 0.5), dir(0.22, 0.1, 1), 5.5), b: cam(at(0, 0, 0.2), dir(0.1, 0.02, 1), 4.2),
   
    pose: (t) => ({ ...Z, numb: 1, dam: 1, access: 1, shape: 0.62 * ease((t - 0.1) / 0.5) }) },
  { step: 5, dur: 4.5, cap: ['Measure each canal', 'files stop just short of the root tip'],
    a: cam(at(0, 0, -0.3), dir(1, 0.25, 0.35), 6), b: cam(at(0, 0, -0.5), dir(1, -0.1, 0.15), 5.2),
    pose: (t) => ({ ...OPEN, xray: ease(t / 0.2), files: ease((t - 0.1) / 0.65) }) },
  { step: 6, dur: 4.5, cap: ['Clean and shape', 'the infected pulp is removed'],
    a: cam(at(0, 0, -0.5), dir(1, -0.1, 0.15), 5.2), b: cam(at(0, 0, -0.5), dir(0.95, 0.3, 0.1), 5.2),
    pose: (t) => ({ ...OPEN, files: 1, shape: ease(t / 0.9) }) },
  { step: 7, dur: 4.5, cap: ['Fill the canals', 'gutta-percha, sealed to the tip'],
    a: cam(at(0, 0, -0.5), dir(0.95, 0.3, 0.1), 5.2), b: cam(at(0, 0, -0.3), dir(0.9, 0.5, 0.3), 5.6),
    pose: (t) => ({ ...OPEN, shape: 1, files: 1 - ease(t / 0.3), obturate: ease((t - 0.2) / 0.75) }) },
  { step: 8, dur: 5, cap: ['Seal it', 'free 3D dental anatomy · odont.app'],
    a: cam(at(0, 0, -0.3), dir(0.9, 0.5, 0.3), 5.6), b: cam(at(0, 0, 0), dir(0.8, 0.6, 0.45), 9),
    pose: (t) => ({ ...OPEN, shape: 1, obturate: 1, seal: ease(t / 0.3), dam: 0.25 * (1 - ease(t / 0.3)),
      xray: 1 - ease((t - 0.45) / 0.35), solid: ease((t - 0.45) / 0.35) }) },
];

const T0 = Date.now();
const { b, p } = await open(ID, 1);
console.log('open', ((Date.now() - T0) / 1000).toFixed(0) + 's');
await p.evaluate(() => {
  const d = document.createElement('div');
  d.id = 'cap';
  d.innerHTML = '<b></b><span></span>';
  d.style.cssText = 'position:fixed;left:0;right:0;top:0;padding:8% 0 9%;background:linear-gradient(rgba(240,246,248,.92) 0,rgba(240,246,248,.85) 62%,rgba(240,246,248,0) 100%);text-align:center;font-family:Inter,system-ui,sans-serif;color:#10242c;pointer-events:none;z-index:99;transition:none';
  d.querySelector('b').style.cssText = 'display:block;font-size:84px;font-weight:650;letter-spacing:-1.5px;text-shadow:0 2px 24px rgba(255,255,255,.9)';
  d.querySelector('span').style.cssText = 'display:block;margin-top:14px;font-size:44px;font-weight:450;color:#3d5560;text-shadow:0 2px 18px rgba(255,255,255,.95)';
  document.body.appendChild(d);
});
const caption = (c, o) => p.evaluate(({ c, o }) => { const d = document.getElementById('cap'); d.querySelector('b').textContent = c[0]; d.querySelector('span').textContent = c[1]; d.style.opacity = o; }, { c, o });
const OUT = S + 'frames-rc';
if (!STILLS) { fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true }); }
let n = 0;
const ONLY = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',').map(Number);
for (const [i, sh] of SHOTS.entries()) {
  if (ONLY && !ONLY.includes(i + 1)) continue;
  await goStep(p, ID, sh.step);
  const N = Math.round(sh.dur * FPS);
  const ts = STILLS ? [0, 0.5, 1] : [...Array(N).keys()].map((k) => k / (N - 1));
  for (const t of ts) {
    const c = lerpCam(sh.a, sh.b, ease(t));
    // from above: cut the upper jaw away in front of the camera
    if (sh.near) c.near = Math.hypot(...c.eye.map((x, i) => x - c.target[i])) - sh.near;
    await set(p, c, sh.pose(t));
    await caption(sh.cap, Math.min(1, t * sh.dur / 0.35, (1 - t) * sh.dur / 0.25 + (i === SHOTS.length - 1 ? 1 : 0)));
    await p.clock.fastForward(1000 / FPS);
    await set(p, c, null);
    if (STILLS) await p.clock.fastForward(300);
    await p.screenshot({ path: STILLS ? `${S}rc-${i + 1}-${t}.jpg` : path.join(OUT, String(n++).padStart(5, '0') + '.jpg'), type: 'jpeg', quality: 90 });
  }
  console.log('shot', i + 1, 'frames', n, ((Date.now() - T0) / 1000).toFixed(0) + 's');
}
await b.close();

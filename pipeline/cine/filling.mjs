// Cinematic reel: composite filling in 36. node filling.mjs [--stills] [--only=1,2]
import fs from 'node:fs';
import path from 'node:path';
import { open, set, lerp, ease, norm, add } from './lib.mjs';
const S = process.env.CINE_OUT ?? '/tmp/odont-cine/'; fs.mkdirSync(S, { recursive: true });
const STILLS = process.argv.includes('--stills');
const FPS = 30;
const ID = 'filling';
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
const Z = { solid: 1, needle: 0, numb: 0, isolate: 0, prep: 0, etch: 0, bond: 0, fill: 0, finish: 0 };
const DRY = { ...Z, numb: 1, isolate: 1 };
const SHOTS = [
  { step: 1, dur: 4, cap: ['Caries in 36', 'a stained, softened fissure'],
    a: cam(at(0, 0, 0.4), dir(0.7, -0.5, 0.9), 13), b: cam(at(0, 0, 0.7), dir(0.35, -0.25, 1), 5.5),
    pose: () => Z },
  { step: 2, dur: 4, cap: ['Numb it', 'inferior alveolar nerve block'],
    a: cam([1.9, -0.5, 0.6], norm([-0.35, 0.55, 1]), 24), b: cam([2.5, -0.2, 0], norm([-0.25, 0.5, 1]), 18),
    pose: (t) => ({ ...Z, needle: ease(t / 0.5), numb: ease((t - 0.35) / 0.6) }) },
  { step: 3, dur: 3.5, cap: ['Keep it dry', 'cotton rolls on the cheek and tongue side'],
    a: cam(at(0, 0, 0.5), dir(0.6, -0.5, 1), 15), b: cam(at(0, 0, 0.5), dir(0.35, -0.3, 1), 11),
    pose: (t) => ({ ...Z, numb: 1, isolate: ease(t / 0.7) }) },
  { step: 4, dur: 5, cap: ['Remove the caries', 'no more tooth than needed'],
    a: cam(at(0, 0, 0.6), dir(0.5, -0.35, 1), 9), b: cam(at(0, 0, 0.6), dir(0.3, 0.2, 1), 5.2),
    pose: (t) => ({ ...DRY, prep: ease(t / 0.9) }) },
  { step: 5, dur: 4.5, cap: ['Etch and bond', 'so that the filling holds'],
    a: cam(at(0, 0, 0.6), dir(0.3, 0.2, 1), 5.2), b: cam(at(0, 0, 0.6), dir(0.4, -0.15, 1), 4.6),
    pose: (t) => ({ ...DRY, prep: 1, etch: ease(t / 0.5), bond: ease((t - 0.5) / 0.45) }) },
  { step: 6, dur: 5, cap: ['Fill in layers', 'each one cured with blue light'],
    a: cam(at(0, 0, 0.6), dir(0.4, -0.15, 1), 5.2), b: cam(at(0, 0, 0.6), dir(0.55, 0.25, 1), 5.6),
    pose: (t) => ({ ...DRY, prep: 1, etch: 1, bond: 1, fill: ease(t / 0.92) }) },
  { step: 7, dur: 4.5, cap: ['Shape it, check the bite', 'free 3D dental anatomy · odont.app'],
    a: cam(at(0, 0, 0.6), dir(0.5, 0.2, 1), 5.2), b: cam(at(0, 0, 0.3), dir(0.7, -0.5, 0.9), 11),
    pose: (t) => ({ ...DRY, prep: 1, etch: 1, bond: 1, fill: 1, isolate: 0, finish: ease((t - 0.1) / 0.5) }) },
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
const OUT = S + 'frames-fi';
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
    await p.screenshot({ path: STILLS ? `${S}fi-${i + 1}-${t}.jpg` : path.join(OUT, String(n++).padStart(5, '0') + '.jpg'), type: 'jpeg', quality: 90 });
  }
  console.log('shot', i + 1, 'frames', n, ((Date.now() - T0) / 1000).toFixed(0) + 's');
}
await b.close();

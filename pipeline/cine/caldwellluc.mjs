// Cinematic reel: Caldwell-Luc (root tip of 26 out of the left maxillary sinus). node caldwellluc.mjs [--stills] [--only=1,2]
import fs from 'node:fs';
import path from 'node:path';
import { open, set, lerp, ease, norm, add } from './lib.mjs';
const S = process.env.CINE_OUT ?? '/tmp/odont-cine/'; fs.mkdirSync(S, { recursive: true });
const STILLS = process.argv.includes('--stills');
const FPS = 30;
const ID = 'caldwell-luc';
// geometry read from the kit (window, and the centres the app's own step views frame)
const KIT = JSON.parse(fs.readFileSync(new URL('../../public/models/surgery/caldwell-luc.json', import.meta.url)));
const WIN = KIT.antrum.window.centre;
const [SINUS, , INC, FLAP, , TIP] = KIT.views.map((v) => v.phone.centre);
const goStep = async (p, id, step) => {
  await p.evaluate((h) => { location.hash = h; }, `#g=surgery-${id}/${step}`);
  for (let i = 0; i < 3; i++) await p.clock.fastForward(1500);
};
const cam = (target, d, dist) => ({ target, eye: add(target, norm(d), dist) });
const lerpCam = (a, b, t) => {
  const da = norm(a.eye.map((x, i) => x - a.target[i])), db = norm(b.eye.map((x, i) => x - b.target[i]));
  const ra = Math.hypot(...a.eye.map((x, i) => x - a.target[i])), rb = Math.hypot(...b.eye.map((x, i) => x - b.target[i]));
  const target = lerp(a.target, b.target, t);
  return { target, eye: add(target, norm(lerp(da, db, t)), ra + (rb - ra) * t) };
};
const Z = { solid: 1, xray: 0, needle: 0, numb: 0, incision: 0, flap: 0, bone: 0, cut: 0, crownOut: 0, rootsOut: 0, retrieve: 0, sutures: 0 };
const N1 = { ...Z, numb: 1 };
const SHOTS = [
  { step: 1, dur: 5.5, cap: ['Root tip in the sinus', '1 cm in front of the empty socket of 26'],
    a: cam(SINUS, [0.45, 0.05, 1], 20), b: cam(SINUS, [0.727, 0.107, 0.679], 11),
    pose: (t) => ({ ...Z, solid: 1 - ease(t / 0.3), xray: ease(t / 0.3) }) },
  { step: 2, dur: 6.5, cap: ['Numb it', 'infra-orbital + posterior superior alveolar blocks'],
    a: cam([2.4, 1.2, 1.9], [0.95, -0.15, 0.35], 17), b: cam([2.4, 1.2, 1.9], [0.9, -0.2, 0.45], 14),
    pose: (t) => ({ ...Z, needle: ease(t / 0.8), numb: ease((t - 0.55) / 0.4) }) },
  { step: 3, dur: 4, cap: ['Incision', 'high in the vestibule, canine to first molar'],
    a: cam(INC, [0.6, 0.3, 0.75], 11), b: cam(INC, [0.85, 0.472, 0.233], 9),
    pose: (t) => ({ ...N1, incision: ease((t - 0.1) / 0.75) }) },
  { step: 4, dur: 4.5, cap: ['Raise the flap', 'periosteal elevator, up to the foramen'],
    a: cam(FLAP, [0.85, 0.3, 0.45], 10.5), b: cam(FLAP, [0.757, 0.371, 0.538], 10),
    pose: (t) => ({ ...N1, incision: 1, flap: Math.min(1, ease((t - 0.05) / 0.8)) }) },
  { step: 5, dur: 5.5, cap: ['Open a bony window', 'above the roots (grey), below the foramen'],
    a: cam(lerp(FLAP, WIN, 0.5), [0.6, 0.0, 0.8], 9), b: cam(WIN, [0.318, -0.258, 0.912], 6.2),
    pose: (t) => ({ ...N1, incision: 1, flap: 1, bone: ease((t - 0.2) / 0.7) }) },
  { step: 6, dur: 5.5, cap: ['Lift out the root tip', 'curette and suction through the window'],
    a: cam(TIP, [0.318, -0.258, 0.912], 6), b: cam(TIP, [-0.1, -0.25, 0.9], 5.6),
    pose: (t) => ({ ...N1, incision: 1, flap: 1, bone: 1, retrieve: ease((t - 0.08) / 0.84) }) },
  { step: 7, dur: 5.5, cap: ['Close over sound bone', 'free 3D dental anatomy · odont.app'],
    a: cam(INC, [0.452, 0.006, 0.892], 9.5), b: cam(SINUS, [0.55, 0.1, 0.85], 16),
    pose: (t) => ({ ...N1, incision: 1, bone: 1, retrieve: 1, flap: 1 - ease(t / 0.35), sutures: ease((t - 0.3) / 0.4) }) },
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
const OUT = S + 'frames-cl';
if (!STILLS) { fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true }); }
let n = 0;
const ONLY = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',').map(Number);
for (const [i, sh] of SHOTS.entries()) {
  if (ONLY && !ONLY.includes(i + 1)) continue;
  await goStep(p, ID, sh.step);
  const N = Math.round(sh.dur * FPS);
  const ts = STILLS ? (process.argv.find((x) => x.startsWith('--ts='))?.slice(5).split(',').map(Number) ?? [0, 0.5, 1]) : [...Array(N).keys()].map((k) => k / (N - 1));
  for (const t of ts) {
    const c = lerpCam(sh.a, sh.b, ease(t));
    await set(p, c, sh.pose(t));
    await caption(sh.cap, Math.min(1, t * sh.dur / 0.35, (1 - t) * sh.dur / 0.25 + (i === SHOTS.length - 1 ? 1 : 0)));
    await p.clock.fastForward(1000 / FPS);
    await set(p, c, null);
    if (STILLS) await p.clock.fastForward(300);
    await p.screenshot({ path: STILLS ? `${S}cl-${i + 1}-${t}.jpg` : path.join(OUT, String(n++).padStart(5, '0') + '.jpg'), type: 'jpeg', quality: 90 });
  }
  console.log('shot', i + 1, 'frames', n, ((Date.now() - T0) / 1000).toFixed(0) + 's');
}
await b.close();

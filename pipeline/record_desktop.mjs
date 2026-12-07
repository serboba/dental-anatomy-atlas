// ~45 s desktop feature video (16:9, 1920×1080: 1440×810 CSS @ 4/3) for Reddit / YouTube / X.
// Needs puppeteer-core + the production preview on :4173 (npm run build && npm run preview:local).
//   node pipeline/record_desktop.mjs <frames_dir>
//   ffmpeg -f concat -safe 0 -i <frames_dir>/list.ffconcat -f lavfi -i anullsrc=r=44100:cl=stereo \
//     -vf "setpts=PTS/$SLOW*<speed>,fps=30,format=yuv420p" -c:v libx264 -crf 18 -c:a aac -shortest -t 30 media/odont_desktop_30s.mp4
// GPU=1 (default here) records in real time; without a GPU use GPU=0 SLOW=5 (time slowed 5×, sped up in ffmpeg).
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const SLOW = Number(process.env.SLOW ?? 1);
const OUT = process.argv[2];
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
const W = 1440, H = 810, DPR = 4 / 3;
const GPU = process.env.GPU === '0' ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-angle=gl', '--enable-gpu', '--ignore-gpu-blocklist'];

const b = await puppeteer.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--no-proxy-server', ...GPU, '--hide-scrollbars', `--force-device-scale-factor=${DPR}`],
});
const p = await b.newPage();
await p.setViewport({ width: W, height: H, deviceScaleFactor: DPR });
await p.evaluateOnNewDocument((slow) => {
  try {
    localStorage.setItem('atlas-notice-dismissed-v1', '1');
    localStorage.setItem('odont-tour-seen-v1', '1');
  } catch {}
  if (slow === 1) return;
  const pn = performance.now.bind(performance), t0 = pn();
  performance.now = () => t0 + (pn() - t0) / slow;
  const dn = Date.now, d0 = dn();
  Date.now = () => d0 + (dn() - d0) / slow;
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => raf((ts) => cb(t0 + (ts - t0) / slow));
}, SLOW);
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
if (SLOW !== 1) {
  const a = await p.createCDPSession();
  await a.send('Animation.enable');
  await a.send('Animation.setPlaybackRate', { playbackRate: 1 / SLOW });
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms * SLOW));

await p.goto('http://127.0.0.1:4173/', { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => document.querySelector('.atlas-canvas canvas') && !document.querySelector('.atlas-stage .atlas-status'), { timeout: 60000 });
await new Promise((r) => setTimeout(r, 2500));

// ---------- overlays (pointer-events: none) ----------
await p.evaluate(() => {
  const css = document.createElement('style');
  css.textContent = `
  #cap{position:fixed;left:calc(50% - 10px);bottom:86px;transform:translateX(-50%);z-index:9999;text-align:center;white-space:nowrap;
    background:rgba(14,22,30,.88);color:#fff;font:650 24px/1.2 'Inter Variable',system-ui,sans-serif;padding:12px 24px;border-radius:999px;
    letter-spacing:-.015em;transition:opacity .3s;opacity:0;box-shadow:0 10px 30px rgba(0,0,0,.22);pointer-events:none}
  #card{position:fixed;inset:0;z-index:10000;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;
    background:linear-gradient(180deg,#0f2a33,#12161c);color:#dce8ee;font:500 24px/1.45 'Inter Variable',system-ui,sans-serif;
    transition:opacity .45s;opacity:0;pointer-events:none}
  #card img{width:92px;height:92px;border-radius:26px;margin-bottom:24px}
  #card h1{font-size:60px;line-height:1.05;margin:0 0 14px;letter-spacing:-.03em;color:#fff;font-weight:650}
  #card .pill{display:inline-block;margin-top:26px;padding:12px 26px;border-radius:999px;background:#2a8fb8;color:#fff;font-weight:700}
  #card .muted{color:#9fb4c0;font-size:17px;margin-top:18px}
  .click{position:fixed;width:38px;height:38px;margin:-19px 0 0 -19px;border-radius:50%;z-index:9998;pointer-events:none;
    background:rgba(42,143,184,.3);border:3px solid rgba(255,255,255,.95);box-shadow:0 0 0 1px rgba(0,0,0,.15);animation:clk .7s ease-out forwards}
  @keyframes clk{from{transform:scale(.4);opacity:1}to{transform:scale(1.4);opacity:0}}
  .atlas-hover{display:none!important} /* no hover labels flickering during camera drags */`;
  document.head.appendChild(css);
  for (const id of ['cap', 'card']) {
    const d = document.createElement('div');
    d.id = id;
    document.body.appendChild(d);
  }
  const t = document.createElement('div'); // keeps frames flowing while still
  t.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;z-index:99999';
  document.body.appendChild(t);
  let i = 0;
  setInterval(() => (t.style.background = i++ % 2 ? '#fff' : '#fefefe'), 40);
});
const caption = (h) => p.evaluate((h) => { const c = document.getElementById('cap'); if (h) c.innerHTML = h; c.style.opacity = h ? 1 : 0; }, h);
const card = (h) => p.evaluate((h) => { const c = document.getElementById('card'); if (h) c.innerHTML = h; c.style.opacity = h ? 1 : 0; }, h);
const mark = (x, y) => p.evaluate((x, y) => { const d = document.createElement('div'); d.className = 'click'; d.style.left = x + 'px'; d.style.top = y + 'px'; document.body.appendChild(d); setTimeout(() => d.remove(), 3000); }, x, y);
async function clickEl(selector, text) {
  const box = await p.evaluate((sel, txt) => {
    const el = [...document.querySelectorAll(sel)].find((e) => !txt || e.textContent.trim().includes(txt));
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, selector, text ?? null);
  if (!box) throw new Error('not found: ' + selector + ' ' + (text ?? ''));
  await mark(box.x, box.y);
  await wait(150);
  await p.mouse.click(box.x, box.y);
}
async function drag(dx, dy, ms) {
  const x0 = 760 - dx / 2, y0 = 420, n = Math.round(ms / 25);
  await p.mouse.move(x0, y0);
  await p.mouse.down();
  for (let i = 1; i <= n; i++) {
    await p.mouse.move(x0 + (dx * i) / n, y0 + (dy * i) / n);
    await wait(25);
  }
  await p.mouse.up();
  await p.mouse.move(W - 5, H - 5); // park the pointer off the model
}
const typeSlow = (t) => p.keyboard.type(t, { delay: 95 * SLOW });

// ---------- screencast ----------
const cdp = await p.createCDPSession();
const frames = [];
cdp.on('Page.screencastFrame', async ({ data, metadata, sessionId }) => {
  const f = path.join(OUT, `f${String(frames.length).padStart(5, '0')}.jpg`);
  fs.writeFileSync(f, Buffer.from(data, 'base64'));
  frames.push({ f, t: metadata.timestamp });
  try { await cdp.send('Page.screencastFrameAck', { sessionId }); } catch {}
});

// ================= STORYBOARD (~46 s; one short line per scene) =================
const closeDetails = () => p.evaluate(() => document.querySelector('.atlas-details button[aria-label="Close details"]')?.click());
const closeGuide = () => p.evaluate(() => document.querySelector('.atlas-guide [aria-label="Close guide"]')?.click());
const layer = async (name, idx) => {
  await p.evaluate(() => document.querySelector('.atlas-search button[aria-label="Clear search"]')?.click());
  await wait(150); // let React show the layer list again
  return p.evaluate((name, idx) => {
    const s = [...document.querySelectorAll('.atlas-system')].find((x) => x.querySelector('.atlas-system-name')?.textContent === name);
    if (!s) throw new Error('layer not found: ' + name);
    s.querySelectorAll('.atlas-seg button')[idx].click();
  }, name, idx);
};
const search = async (q) => {
  await clickEl('#atlas-search-input');
  await p.evaluate(() => document.querySelector('#atlas-search-input').select());
  await typeSlow(q);
  await wait(450);
  await p.keyboard.press('Enter');
};
const step = (n) => clickEl(`.atlas-guide-dots button[aria-label="Step ${n}"]`);

await card(`<img src="/icon-512.png" alt=""><h1>Odont</h1><div>Free 3D dental anatomy in your browser</div>`);
await new Promise((r) => setTimeout(r, 800));
await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 90, maxWidth: Math.round(W * DPR), maxHeight: Math.round(H * DPR), everyNthFrame: 1 });
await wait(2400);
await card('');
await wait(300);

// 1 rotate
await caption('Skull, teeth and nerves in 3D');
await drag(300, 0, 1600);
await drag(-300, 10, 1300);

// 2 nerve supply guide (colour-coded)
await caption('Which nerve supplies which tooth?');
await clickEl('.atlas-guides-btn');
await wait(700);
await clickEl('.atlas-guide-item', 'Which nerve supplies');
await wait(1800);
await step(2);
await wait(1600);
await step(6);
await wait(1800);
await closeGuide();

// 3 tooth → nerve supply → nerve in 3D
await caption('Tap a tooth: which nerve to numb');
await search('36');
await wait(1000);
await p.evaluate(() => document.querySelector('.atlas-nerve-box')?.scrollIntoView({ block: 'center' }));
await wait(1400);
await clickEl('.atlas-nerve-box dd button', 'Inferior alveolar');
await caption('Nerves shown right through the bone');
await wait(2000);

// 4 neighbours
await caption('See what each structure touches');
await clickEl('.atlas-details button', 'Highlight neighbours');
await wait(2300);
await closeDetails();

// 5 IAN block guide
await caption('Local anaesthesia guides');
await clickEl('.atlas-guides-btn');
await wait(600);
await clickEl('.atlas-guide-item', 'IAN block');
await wait(1800);
await step(3);
await wait(1800);
await step(5);
await caption('…and what goes wrong if you go too deep');
await wait(2300);
await closeGuide();

// 6 wisdom teeth inside the bone
await caption('Wisdom teeth inside the bone');
await clickEl('#atlas-search-input');
await p.evaluate(() => document.querySelector('#atlas-search-input').select());
await typeSlow('wisdom tooth');
await wait(500);
await clickEl('.atlas-browser button', 'Lower third molar'); // pick the tooth itself (Enter lands on the info note)
await wait(600);
await clickEl('.atlas-toolbar button', 'See-through');
await wait(2400);
await clickEl('.atlas-toolbar button', 'See-through');
await closeDetails();

// 7 muscle attachments
await caption('Where every jaw muscle attaches');
await layer('Muscle attachments', 0);
await clickEl('.atlas-toolbar button', 'Left');
await wait(2400);
await layer('Muscle attachments', 2);

// 8 muscles, lymph, regions
await caption('Muscles, lymph nodes, regions and more');
await layer('Muscles', 0);
await wait(1500);
await layer('Muscles', 2);
await layer('Lymph nodes', 0);
await layer('Regions & triangles', 0);
await clickEl('.atlas-toolbar button', 'Front');
await wait(1200);
await drag(220, 0, 1300);

// end card
await caption('');
await card(`<img src="/icon-512.png" alt=""><h1>odont.app</h1><div>Free · no sign-up · made by a dental student</div>
  <div class="muted">3D data: Z-Anatomy / BodyParts3D (CC BY-SA) · not medical advice</div>`);
await wait(3400);

await cdp.send('Page.stopScreencast');
const lines = ['ffconcat version 1.0'];
for (let i = 0; i < frames.length; i++) {
  const d = i + 1 < frames.length ? frames[i + 1].t - frames[i].t : 0.2;
  lines.push(`file '${path.basename(frames[i].f)}'`, `duration ${d.toFixed(4)}`);
}
lines.push(`file '${path.basename(frames[frames.length - 1].f)}'`);
fs.writeFileSync(path.join(OUT, 'list.ffconcat'), lines.join('\n'));
const real = frames.length ? frames[frames.length - 1].t - frames[0].t : 0;
console.log(`${frames.length} frames over ${real.toFixed(1)} s real = ${(real / SLOW).toFixed(1)} s video; errors: ${errs.length ? errs.join(' | ') : 'none'}`);
await b.close();

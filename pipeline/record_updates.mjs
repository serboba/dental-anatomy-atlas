// ~59 s Instagram story "What's new" (visual guides, nerve supply per tooth) at iPhone 17 Pro Max size
// (440×956 @3x = 1320×2868). Needs puppeteer-core + the production preview on :4173.
//   node pipeline/record_updates.mjs <frames_dir>
//   ffmpeg -f concat -safe 0 -i <frames_dir>/list.ffconcat -f lavfi -i anullsrc=r=44100:cl=stereo \
//     -vf "setpts=PTS/5,fps=30,format=yuv420p" -c:v libx264 -crf 19 -level 5.1 -c:a aac -shortest -t 59.5 media/odont_updates_60s.mp4
//
// Machines without a GPU render 3D at ~4 fps. Time is therefore SLOWED 5× while recording (JS clock,
// requestAnimationFrame and CSS animations) and the video is sped up 5× when encoding → smooth motion.
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const SLOW = Number(process.env.SLOW ?? 5);
const OUT = process.argv[2];
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
const W = 440, H = 956, DPR = 3;
const GPU = process.env.GPU === '1' ? ['--use-angle=gl', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];

const b = await puppeteer.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--no-proxy-server', ...GPU, '--hide-scrollbars', `--force-device-scale-factor=${DPR}`],
});
const p = await b.newPage();
await p.setUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1');
await p.setViewport({ width: W, height: H, deviceScaleFactor: DPR, isMobile: true, hasTouch: true });
await p.evaluateOnNewDocument((slow) => {
  try {
    localStorage.setItem('atlas-notice-dismissed-v1', '1');
    localStorage.setItem('odont-tour-seen-v1', '1');
  } catch {}
  // slow JS time: performance.now / Date.now / rAF timestamps run 1/slow as fast
  const pn = performance.now.bind(performance);
  const t0 = pn();
  performance.now = () => t0 + (pn() - t0) / slow;
  const dn = Date.now;
  const d0 = dn();
  Date.now = () => d0 + (dn() - d0) / slow;
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => raf((ts) => cb(t0 + (ts - t0) / slow));
}, SLOW);
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
const cdpAnim = await p.createCDPSession();
await cdpAnim.send('Animation.enable');
await cdpAnim.send('Animation.setPlaybackRate', { playbackRate: 1 / SLOW }); // CSS transitions/animations

// real-time wait for `ms` of *video* time
const wait = (ms) => new Promise((r) => setTimeout(r, ms * SLOW));

await p.goto('http://127.0.0.1:4173/#g=nerve-supply-of-the-teeth/1', { waitUntil: 'domcontentloaded' });
await p.waitForSelector('.atlas-guide', { timeout: 60000 });
await new Promise((r) => setTimeout(r, 6000));

// ---------- overlays: captions, cards, tap marks (pointer-events: none) ----------
await p.evaluate(() => {
  const css = document.createElement('style');
  css.textContent = `
  #cap{position:fixed;left:50%;top:118px;transform:translateX(-50%);width:calc(100% - 36px);z-index:9999;text-align:center;
    background:rgba(14,22,30,.88);color:#fff;font:700 25px/1.2 'Inter Variable',system-ui,sans-serif;padding:13px 16px 14px;border-radius:20px;
    letter-spacing:-.015em;transition:opacity .3s;opacity:0;box-shadow:0 10px 30px rgba(0,0,0,.25);pointer-events:none}
  #cap small{display:block;font-weight:500;font-size:16.5px;color:#c4d6e0;margin-top:5px;letter-spacing:0}
  #cap .new{display:inline-block;background:#f0b429;color:#1d1d1d;font-size:13px;font-weight:800;padding:3px 9px;border-radius:999px;margin-right:8px;vertical-align:3px;letter-spacing:.02em}
  #card{position:fixed;inset:0;z-index:10000;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;
    padding:0 34px;background:linear-gradient(180deg,#0f2a33,#12161c);color:#eef4f7;font:500 20px/1.45 'Inter Variable',system-ui,sans-serif;
    transition:opacity .4s;opacity:0;pointer-events:none}
  #card img{width:76px;height:76px;border-radius:22px;margin-bottom:22px}
  #card h1{font-size:42px;line-height:1.08;margin:0 0 14px;letter-spacing:-.03em;color:#fff;font-weight:650}
  #card ul{list-style:none;padding:0;margin:8px 0 0;font-size:20px;line-height:1.7;color:#dce8ee}
  #card .pill{display:inline-block;margin-top:26px;padding:12px 22px;border-radius:999px;background:#2a8fb8;color:#fff;font-weight:700;font-size:22px}
  #card .muted{color:#9fb4c0;font-size:15px;margin-top:16px}
  .tap{position:fixed;width:46px;height:46px;margin:-23px 0 0 -23px;border-radius:50%;z-index:9998;pointer-events:none;
    background:rgba(42,143,184,.35);border:3px solid rgba(255,255,255,.95);animation:tap .7s ease-out forwards}
  @keyframes tap{from{transform:scale(.4);opacity:1}to{transform:scale(1.5);opacity:0}}`;
  document.head.appendChild(css);
  for (const id of ['cap', 'card']) {
    const d = document.createElement('div');
    d.id = id;
    document.body.appendChild(d);
  }
  // keep frames flowing while the scene is still
  const t = document.createElement('div');
  t.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;z-index:99999';
  document.body.appendChild(t);
  let i = 0;
  setInterval(() => (t.style.background = i++ % 2 ? '#fff' : '#fefefe'), 40);
});
const caption = (h) => p.evaluate((h) => { const c = document.getElementById('cap'); if (h) c.innerHTML = h; c.style.opacity = h ? 1 : 0; }, h);
const card = (h) => p.evaluate((h) => { const c = document.getElementById('card'); if (h) c.innerHTML = h; c.style.opacity = h ? 1 : 0; }, h);
const tapMark = (x, y) => p.evaluate((x, y) => { const d = document.createElement('div'); d.className = 'tap'; d.style.left = x + 'px'; d.style.top = y + 'px'; document.body.appendChild(d); setTimeout(() => d.remove(), 4000); }, x, y);
async function tapEl(selector, text) {
  const box = await p.evaluate((sel, txt) => {
    const el = [...document.querySelectorAll(sel)].find((e) => !txt || e.textContent.trim().includes(txt));
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, selector, text ?? null);
  if (!box) throw new Error('not found: ' + selector + ' ' + (text ?? ''));
  await tapMark(box.x, box.y);
  await wait(120);
  await p.touchscreen.tap(box.x, box.y);
}

// ---------- screencast ----------
const cdp = await p.createCDPSession();
const frames = [];
cdp.on('Page.screencastFrame', async ({ data, metadata, sessionId }) => {
  const f = path.join(OUT, `f${String(frames.length).padStart(5, '0')}.jpg`);
  fs.writeFileSync(f, Buffer.from(data, 'base64'));
  frames.push({ f, t: metadata.timestamp });
  try { await cdp.send('Page.screencastFrameAck', { sessionId }); } catch {}
});

// ================= STORYBOARD (≈59 s; times are video seconds) =================
// Calm pacing: one idea per scene, captions stay ~3–4 s, a pause on every result.
const typeSlow = async (text) => p.keyboard.type(text, { delay: 140 * SLOW });
const closeGuide = () => p.evaluate(() => document.querySelector('.atlas-guide [aria-label="Close guide"]')?.click());
const sheetTo = async (pos) => {
  for (let k = 0; k < 3; k++) {
    const cur = await p.evaluate(() => (document.querySelector('.atlas-root').className.match(/sheet-(\w+)/) || [])[1]);
    if (cur === pos) return;
    await p.evaluate(() => document.querySelector('.atlas-grabber')?.click()); // peek → half → full → peek
    await wait(350);
  }
};
const searchFor = async (q) => {
  await p.evaluate(() => [...document.querySelectorAll('.atlas-tabs button')].find((b) => b.textContent.trim() === 'Browse')?.click());
  await sheetTo('half');
  await tapEl('#atlas-search-input');
  await p.evaluate(() => { const i = document.querySelector('#atlas-search-input'); i.select(); });
  await wait(300);
  await typeSlow(q);
};

// 0–3.5 title
await card(`<img src="/icon-512.png" alt=""><h1>What’s new<br>on Odont</h1><div>Free 3D dental anatomy<br>for dental students</div>`);
await new Promise((r) => setTimeout(r, 1500));
await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 88, maxWidth: W * DPR, maxHeight: H * DPR, everyNthFrame: 1 });
await wait(3000);
await closeGuide();
await card('');
await wait(500);

// 3.5–10 the 1-minute tour
await caption('<span class="new">NEW</span>A 1-minute tour<small>shows first-time visitors around</small>');
await p.evaluate(() => window.dispatchEvent(new Event('odont:tour')));
await wait(2300);
await tapEl('.atlas-tour-next');
await wait(2000);
await tapEl('.atlas-tour-next');
await wait(1800);
await p.evaluate(() => document.querySelector('.atlas-tour-close')?.click());
await caption('');
await wait(400);

// 10–24 visual guides
await caption('<span class="new">NEW</span>Visual guides<small>short picture stories</small>');
await tapEl('.atlas-tabs button', 'Guides');
await wait(2200);
await tapEl('.atlas-guide-item', 'Which nerve supplies');
await wait(1200);
await caption('A nerve and its teeth<br>share one colour');
await wait(3000);
await caption('');
await wait(1000);
await tapEl('.atlas-guide-nav button', 'Next');
await caption('Upper molars ← PSA nerve');
await wait(2600);
await caption('');
await wait(600);
await tapEl('.atlas-guide-dots button[aria-label="Step 6"]');
await caption('All lower teeth ← IAN');
await wait(2600);
await caption('');
await wait(700);

// 24–37 tooth → which nerve to numb
await closeGuide();
await wait(500);
await caption('<span class="new">NEW</span>Tap any tooth<small>→ which nerve to numb</small>');
await searchFor('36');
await wait(900);
await p.keyboard.press('Enter');
await wait(900);
await p.evaluate(() => [...document.querySelectorAll('.atlas-tabs button')].find((b) => b.textContent.trim() === 'Details')?.click());
await sheetTo('half');
await p.evaluate(() => document.querySelector('.atlas-nerve-box')?.scrollIntoView({ block: 'center' }));
await caption('Tooth 36<small>nerve supply for the tooth and both sides of the gum</small>');
await wait(3400);
await caption('…tap a nerve to see it in 3D');
await tapEl('.atlas-nerve-box dd button', 'Inferior alveolar');
await wait(500);
await sheetTo('peek');
await wait(1800);
await caption('');
await wait(1500);

// 37–47 the IAN block
await p.evaluate(() => { location.hash = '#g=inferior-alveolar-nerve-block/1'; });
await caption('The IAN block<small>where the needle goes</small>');
await wait(3200);
await tapEl('.atlas-guide-dots button[aria-label="Step 3"]');
await caption('What goes numb');
await wait(3000);
await tapEl('.atlas-guide-nav button', 'Next');
await caption('…and what does NOT<small>the buccal nerve needs its own injection</small>');
await wait(3200);
await closeGuide();
await caption('');
await wait(500);

// 47–54 smarter search
await caption('Search the way you think');
await searchFor('wisdom tooth');
await wait(2600);
await p.evaluate(() => { const i = document.querySelector('#atlas-search-input'); i.select(); });
await typeSlow('#30');
await caption('US tooth numbers work too<small>#30 = FDI 46</small>');
await wait(2400);

// 54–59 end card
await card(`<img src="/icon-512.png" alt=""><h1>odont.app</h1>
  <ul><li>Visual guides</li><li>Nerve supply for every tooth</li><li>A 1-minute tour</li><li>A page for every structure</li></ul>
  <div class="pill">Free · no sign-up</div><div class="muted">made by a dental student · not medical advice</div>`);
await caption('');
await wait(4600);

await cdp.send('Page.stopScreencast');
// ffconcat with real frame durations (video time = real time / SLOW, applied by setpts=PTS/SLOW)
const lines = ['ffconcat version 1.0'];
for (let i = 0; i < frames.length; i++) {
  const d = i + 1 < frames.length ? frames[i + 1].t - frames[i].t : 0.2;
  lines.push(`file '${path.basename(frames[i].f)}'`, `duration ${d.toFixed(4)}`);
}
lines.push(`file '${path.basename(frames[frames.length - 1].f)}'`);
fs.writeFileSync(path.join(OUT, 'list.ffconcat'), lines.join('\n'));
const real = frames.length ? frames[frames.length - 1].t - frames[0].t : 0;
console.log(`${frames.length} frames over ${real.toFixed(1)} s real = ${(real / SLOW).toFixed(1)} s video (${(frames.length / (real / SLOW)).toFixed(1)} fps); errors: ${errs.length ? errs.join(' | ') : 'none'}`);
await b.close();

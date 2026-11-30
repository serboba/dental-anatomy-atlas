// Records the 9:16 Instagram-story walkthrough. Needs: npm i puppeteer-core; production preview on :4173 (npm run build && npx vite preview --port 4173).
// Encode: ffmpeg -f concat -safe 0 -i <frames>/list.ffconcat -vf "setpts=PTS*0.87,fps=30,format=yuv420p" -c:v libx264 -crf 20 -t 59.6 media/instagram_story.mp4
// Records a 9:16 Instagram-story walkthrough of the atlas (phone layout, 1080x1920).
// usage: node story.mjs <frames_dir>
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const OUT = process.argv[2];
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
const W = 360, H = 640, DPR = 3;

const b = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--use-angle=gl', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars', '--force-device-scale-factor=3'],
});
const p = await b.newPage();
await p.setUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1');
await p.setViewport({ width: W, height: H, deviceScaleFactor: DPR, isMobile: true, hasTouch: true });
await p.evaluateOnNewDocument(() => { try { localStorage.setItem('atlas-notice-dismissed-v1', '1'); } catch {} });
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
await p.goto('http://127.0.0.1:4173/', { waitUntil: 'networkidle0' });
await p.waitForFunction(() => document.querySelector('.atlas-canvas canvas') && !document.querySelector('.atlas-stage .atlas-status'), { timeout: 30000 });

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
await wait(1500);

// ---------- overlay: captions, title/end cards, tap indicator ----------
await p.evaluate(() => {
  const css = document.createElement('style');
  css.textContent = `
  #cap{position:fixed;left:50%;top:78px;transform:translateX(-50%);width:calc(100% - 36px);z-index:9999;text-align:center;
    background:rgba(14,22,30,.86);color:#fff;font:700 21px/1.25 'Inter Variable',system-ui,sans-serif;padding:12px 16px;border-radius:18px;
    letter-spacing:-.01em;transition:opacity .35s, transform .35s;opacity:0;box-shadow:0 10px 30px rgba(0,0,0,.25);pointer-events:none}
  #cap small{display:block;font-weight:500;font-size:14.5px;color:#bcd0dc;margin-top:4px;letter-spacing:0}
  #card{position:fixed;inset:0;z-index:10000;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;
    padding:0 30px;background:linear-gradient(180deg,#0f2a33,#12161c);color:#eef4f7;font:500 17px/1.45 'Inter Variable',system-ui,sans-serif;
    transition:opacity .5s;opacity:0;pointer-events:none}
  #card .logo{width:64px;height:64px;border-radius:20px;margin-bottom:22px;
    background:radial-gradient(circle at 35% 30%,#fff 0 27%,transparent 28%),#2a8fb8}
  #card h1{font-size:34px;line-height:1.1;margin:0 0 14px;letter-spacing:-.03em;color:#fff}
  #card .pill{display:inline-block;margin-top:22px;padding:10px 18px;border-radius:999px;background:#2a8fb8;color:#fff;font-weight:700}
  #card .muted{color:#9fb4c0;font-size:14px;margin-top:18px}
  .tap{position:fixed;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;z-index:9998;pointer-events:none;
    background:rgba(42,143,184,.35);border:3px solid rgba(255,255,255,.95);animation:tap .7s ease-out forwards}
  @keyframes tap{from{transform:scale(.4);opacity:1}to{transform:scale(1.5);opacity:0}}`;
  document.head.appendChild(css);
  for (const id of ['cap', 'card']) { const d = document.createElement('div'); d.id = id; document.body.appendChild(d); }
  // keep frames flowing even when the scene is still
  const t = document.createElement('div');
  t.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;z-index:99999';
  document.body.appendChild(t);
  let i = 0; setInterval(() => { t.style.background = i++ % 2 ? '#fff' : '#fefefe'; }, 40);
});
const caption = (h) => p.evaluate((h) => { const c = document.getElementById('cap'); if (h) c.innerHTML = h; c.style.opacity = h ? 1 : 0; }, h);
const card = (h) => p.evaluate((h) => { const c = document.getElementById('card'); if (h) c.innerHTML = h; c.style.opacity = h ? 1 : 0; }, h);
const tapMark = (x, y) => p.evaluate((x, y) => { const d = document.createElement('div'); d.className = 'tap'; d.style.left = x + 'px'; d.style.top = y + 'px'; document.body.appendChild(d); setTimeout(() => d.remove(), 800); }, x, y);

async function tapEl(selector, textMatch) {
  const box = await p.evaluate((sel, txt) => {
    const el = [...document.querySelectorAll(sel)].find((e) => !txt || e.textContent.trim().includes(txt));
    if (!el) return null;
    el.scrollIntoView({ block: 'nearest' });
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, selector, textMatch ?? null);
  if (!box) throw new Error('not found: ' + selector + ' ' + textMatch);
  await tapMark(box.x, box.y);
  await wait(180);
  await p.touchscreen.tap(box.x, box.y);
}
async function clearSearch() {
  const has = await p.evaluate(() => !!document.querySelector('.atlas-search button[aria-label="Clear search"]'));
  if (has) { await p.evaluate(() => document.querySelector('.atlas-search button[aria-label="Clear search"]').click()); await wait(150); }
}
async function collapse() {
  const expanded = await p.evaluate(() => document.querySelector('.atlas-root').classList.contains('sheet-expanded'));
  if (expanded) { await tapEl('.atlas-grabber'); }
  await wait(450); // sheet animation
}
async function systemVis(label, which) {
  // which: 0 show, 1 see-through, 2 hide — tap the real button so the viewer sees it
  await tapEl('.atlas-tabs button', 'Browse');
  await clearSearch();
  await p.evaluate(() => document.activeElement?.blur());
  await collapse();
  const box = await p.evaluate((label, which) => {
    const s = [...document.querySelectorAll('.atlas-system')].find((x) => x.querySelector('.atlas-system-name')?.textContent === label);
    s.scrollIntoView({ block: 'start' });
    const r = s.querySelectorAll('.atlas-seg button')[which].getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, label, which);
  await wait(250);
  await tapMark(box.x, box.y);
  await wait(150);
  await p.touchscreen.tap(box.x, box.y);
}
async function drag(dx, dy, ms) {
  const x0 = W / 2, y0 = 190, n = Math.round(ms / 25);
  await p.mouse.move(x0, y0);
  await p.mouse.down();
  for (let i = 1; i <= n; i++) { await p.mouse.move(x0 + (dx * i) / n, y0 + (dy * i) / n); await wait(25); }
  await p.mouse.up();
}
async function search(q) {
  await tapEl('.atlas-search-fab');
  await wait(300);
  await clearSearch();
  await p.focus('.atlas-search input');
  await wait(200);
  await p.keyboard.type(q, { delay: 110 });
  await wait(700);
}
const setView = (v) => p.select('.atlas-tb-select select', v);

// ---------- screencast ----------
const cdp = await p.createCDPSession();
const frames = [];
cdp.on('Page.screencastFrame', async ({ data, metadata, sessionId }) => {
  const f = path.join(OUT, `f${String(frames.length).padStart(5, '0')}.jpg`);
  fs.writeFileSync(f, Buffer.from(data, 'base64'));
  frames.push({ f, t: metadata.timestamp });
  try { await cdp.send('Page.screencastFrameAck', { sessionId }); } catch {}
});
await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 90, maxWidth: W * DPR, maxHeight: H * DPR, everyNthFrame: 1 });


const sheetPos = () => p.evaluate(() => (document.querySelector('.atlas-root').className.match(/sheet-(\w+)/) || [])[1]);
async function swipeBar(dy) {
  const bar = await p.evaluate(() => { const r = document.querySelector('.atlas-tabs').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + 30 }; });
  await p.evaluate((x, y) => { const d = document.createElement('div'); d.className = 'tap'; d.style.left = x + 'px'; d.style.top = y + 'px'; document.body.appendChild(d); setTimeout(() => d.remove(), 800); }, bar.x, bar.y);
  await p.touchscreen.touchStart(bar.x, bar.y);
  for (let i = 1; i <= 8; i++) { await p.touchscreen.touchMove(bar.x, bar.y + (dy * i) / 8); await wait(18); }
  await p.touchscreen.touchEnd();
  await wait(420);
}
async function sheet(pos) {
  const order = ['peek', 'half', 'full'];
  for (let k = 0; k < 3; k++) {
    const cur = await sheetPos();
    if (cur === pos) return;
    await swipeBar(order.indexOf(pos) > order.indexOf(cur) ? -90 : 90);
  }
}
async function toggleSystem(label, which) {
  await sheet('half');
  await tapEl('.atlas-tabs button', 'Browse');
  await clearSearch();
  await p.evaluate(() => document.activeElement?.blur());
  await wait(300);
  // scroll only the list container (scrollIntoView would also shift the page)
  await p.evaluate((label) => {
    const s = [...document.querySelectorAll('.atlas-system')].find((x) => x.querySelector('.atlas-system-name')?.textContent === label);
    const sc = s.closest('.atlas-scroll');
    sc.scrollTop = s.offsetTop - sc.offsetTop - 4;
  }, label);
  await wait(350);
  const box = await p.evaluate((label, which) => {
    const s = [...document.querySelectorAll('.atlas-system')].find((x) => x.querySelector('.atlas-system-name')?.textContent === label);
    const r = s.querySelectorAll('.atlas-seg button')[which].getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, label, which);
  await tapMark(box.x, box.y);
  await wait(150);
  await p.touchscreen.tap(box.x, box.y);
  await wait(400);
}
const quietToggle = (label, which) => p.evaluate((label, which) => {
  const s = [...document.querySelectorAll('.atlas-system')].find((x) => x.querySelector('.atlas-system-name')?.textContent === label);
  s.querySelectorAll('.atlas-seg button')[which].click();
}, label, which);

// ================= STORY =================
await card(`<div class="logo"></div><h1>Dental Anatomy Atlas</h1>
  <div>Head &amp; jaws in interactive 3D<br>made for dental students</div><div class="pill">Free · in your browser</div>`);
await sheet('peek');
await wait(3000);
await card('');

await caption('Rotate the skull in 3D<small>bones · teeth · nerves</small>');
await wait(500);
await drag(150, 0, 1600);
await drag(-240, 20, 2200);
await wait(300);

await caption('Search anything<small>IAN · TMJ · tooth 36 · masseter</small>');
await search('IAN');
await wait(400);
await tapEl('.atlas-list .atlas-row-main');
await wait(500);
await sheet('peek');
await caption('Inferior alveolar nerve<small>seen right through the mandible</small>');
await wait(1800);
await drag(-110, 0, 1400);
await wait(500);

await caption('Dental notes for every structure<small>why it matters in the clinic</small>');
await sheet('full');
await wait(2400);
await p.evaluate(() => document.querySelector('.atlas-panel-right').scrollBy({ top: 150, behavior: 'smooth' }));
await wait(1400);
await p.evaluate(() => document.querySelector('.atlas-details button[aria-label="Close details"]')?.click());

await caption('Switch on muscles<small>masseter, pterygoids, temporalis…</small>');
await toggleSystem('Muscles', 0);
await sheet('peek');
await p.select('.atlas-tb-select select', 'left');
await wait(2600);

await caption('Muscle attachments<small>red = origin · blue = insertion</small>');
await quietToggle('Muscles', 2);
await toggleSystem('Muscle attachments', 0);
await sheet('peek');
await wait(2600);
await quietToggle('Muscle attachments', 2);

await caption('Every tooth by FDI number<small>roots · cusps · eruption age</small>');
await search('36');
await tapEl('.atlas-list .atlas-row-main');
await wait(400);
await sheet('peek');
await wait(1700);
await sheet('full');
await wait(2000);
await p.evaluate(() => document.querySelector('.atlas-details button[aria-label="Close details"]')?.click());

await caption('Landmarks for local anaesthesia<small>mandibular foramen · lingula · foramina</small>');
await search('mandibular foramen');
await tapEl('.atlas-list button.atlas-row');
await wait(300);
await tapEl('.atlas-toolbar button', 'X-ray');
await sheet('peek');
await wait(2600);
await tapEl('.atlas-toolbar button', 'X-ray');
await p.evaluate(() => { document.querySelector('.atlas-details button[aria-label="Close details"]')?.click(); [...document.querySelectorAll('.atlas-toolbar button')].find(b => b.textContent === 'Landmarks' && b.getAttribute('aria-pressed') === 'true')?.click(); });

await caption('Lymph nodes &amp; neck triangles<small>plus vessels, glands, TMJ, facial regions</small>');
await toggleSystem('Lymph nodes', 0);
await quietToggle('Regions & triangles', 0);
await sheet('peek');
await p.select('.atlas-tb-select select', 'front');
await wait(1500);
await drag(130, 0, 1500);
await wait(600);

await caption('');
await card(`<div class="logo"></div><h1>400+ structures.<br>Free.</h1>
  <div>No ads · no account · works on your phone</div><div class="pill">Link in bio</div>
  <div class="muted">3D data: Z-Anatomy / BodyParts3D (CC BY-SA)<br>Educational use only — not medical advice</div>`);
await wait(4000);

await cdp.send('Page.stopScreencast');
await b.close();

const lines = ['ffconcat version 1.0'];
for (let i = 0; i < frames.length; i++) {
  const d = i < frames.length - 1 ? Math.max(0.001, frames[i + 1].t - frames[i].t) : 0.5;
  lines.push(`file '${path.resolve(frames[i].f)}'`, `duration ${d.toFixed(4)}`);
}
lines.push(`file '${path.resolve(frames.at(-1).f)}'`);
fs.writeFileSync(path.join(OUT, 'list.ffconcat'), lines.join('\n'));
const span = frames.at(-1).t - frames[0].t;
console.log(`frames=${frames.length} seconds=${span.toFixed(1)} fps=${(frames.length / span).toFixed(1)} errors=${JSON.stringify(errs)}`);

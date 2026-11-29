// Records a captioned walkthrough of the Dental Surgery Atlas dev server.
// Needs: npm i puppeteer-core (uses /usr/bin/google-chrome + GPU), dev server on :5199.
// Then: ffmpeg -f concat -safe 0 -i <frames>/list.ffconcat -vf fps=30,format=yuv420p -c:v libx264 -crf 22 media/walkthrough.mp4
// usage: node record.mjs <frames_dir>
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const OUT = process.argv[2];
fs.mkdirSync(OUT, { recursive: true });
const W = 1280, H = 720;

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--use-angle=gl', '--enable-gpu', '--ignore-gpu-blocklist', `--window-size=${W},${H}`],
  defaultViewport: { width: W, height: H },
});
const page = await browser.newPage();
await page.goto('http://localhost:5199/', { waitUntil: 'networkidle0' });
await page.waitForSelector('canvas');
await new Promise((r) => setTimeout(r, 4000)); // model load

// Caption + full-screen card overlay
await page.evaluate(() => {
  const css = document.createElement('style');
  css.textContent = `
  #cap{position:fixed;left:24px;bottom:22px;max-width:720px;z-index:9999;background:rgba(18,24,32,.88);color:#fff;
    font:600 19px/1.4 Inter,system-ui,sans-serif;padding:12px 18px;border-radius:12px;transition:opacity .4s;opacity:0}
  #cap small{display:block;font-weight:500;font-size:14.5px;color:#b9c6d3;margin-top:4px}
  #card{position:fixed;inset:0;z-index:10000;display:flex;flex-direction:column;justify-content:center;padding:0 110px;
    background:#12161c;color:#e8ebf0;font:500 22px/1.5 Inter,system-ui,sans-serif;transition:opacity .5s;opacity:0;pointer-events:none}
  #card h1{font-size:40px;margin:0 0 14px;letter-spacing:-.02em;color:#fff}
  #card .k{color:#5cc3d4;font-size:15px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;margin-bottom:10px}
  #card ul{margin:8px 0 0;padding-left:26px} #card li{margin:6px 0}`;
  document.head.appendChild(css);
  const cap = document.createElement('div'); cap.id = 'cap'; document.body.appendChild(cap);
  const card = document.createElement('div'); card.id = 'card'; document.body.appendChild(card);
});
const caption = (html) => page.evaluate((h) => { const c = document.getElementById('cap'); c.innerHTML = h; c.style.opacity = h ? 1 : 0; }, html);
const card = (html) => page.evaluate((h) => { const c = document.getElementById('card'); if (h) c.innerHTML = h; c.style.opacity = h ? 1 : 0; }, html);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const clickText = (sel, text) =>
  page.evaluate((s, t) => { const b = [...document.querySelectorAll(s)].find((e) => e.textContent.trim() === t); b?.click(); return !!b; }, sel, text);

// --- screencast capture ---
const cdp = await page.createCDPSession();
const frames = [];
cdp.on('Page.screencastFrame', async ({ data, metadata, sessionId }) => {
  const f = path.join(OUT, `f${String(frames.length).padStart(5, '0')}.jpg`);
  fs.writeFileSync(f, Buffer.from(data, 'base64'));
  frames.push({ f, t: metadata.timestamp });
  try { await cdp.send('Page.screencastFrameAck', { sessionId }); } catch {}
});
await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 88, maxWidth: W, maxHeight: H, everyNthFrame: 1 });

// Keep frames flowing while static (screencast only emits on change): tiny invisible ticker.
await page.evaluate(() => {
  const d = document.createElement('div');
  d.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;z-index:99999';
  document.body.appendChild(d);
  let i = 0; setInterval(() => { d.style.background = i++ % 2 ? '#e9ecef' : '#e9ecee'; }, 50);
});

const drag = async (dx, dy, ms = 2500) => {
  const x0 = 500, y0 = 380, n = 40;
  await page.mouse.move(x0, y0);
  await page.mouse.down();
  for (let i = 1; i <= n; i++) { await page.mouse.move(x0 + (dx * i) / n, y0 + (dy * i) / n); await wait(ms / n); }
  await page.mouse.up();
};

// ===== Script =====
await card(`<div class="k">Prototype walkthrough</div><h1>Dental Surgery Atlas</h1>
  <div>An interactive 3D visual dictionary for dental students.<br>First procedure: <b>surgical removal of an impacted lower wisdom tooth (38)</b>.</div>
  <div style="margin-top:18px;color:#9aa4b2;font-size:17px">Real jaw anatomy (BodyParts3D, CC BY 4.0) · content from RCS England 2020 + open-access papers</div>`);
await wait(5500);
await card('');
await caption('Explore mode — the lower jaw, left side<small>Drag to rotate, scroll to zoom, click any structure</small>');
await wait(3000);
await drag(260, -40, 3000);
await wait(800);
await drag(-260, 40, 2500);
await wait(1000);

await caption('Click a structure → description + why it matters in this surgery');
await clickText('.list button', 'Lower left third molar (38, wisdom tooth)');
await wait(5000);
await caption('Structures inside the bone turn the bone see-through<small>Inferior alveolar nerve: the root apex of 38 is only ~2–3 mm from the canal</small>');
await clickText('.list button', 'Inferior alveolar nerve (IAN)');
await wait(6000);
await caption('Lingual nerve — seen from inside the arch, where the tongue would be<small>On average ~2 mm medial and ~3 mm below the lingual crest at the third molar</small>');
await clickText('.list button', 'Lingual nerve');
await wait(6000);
await clickText('.list button', 'Mandible (body and ramus)');
await caption('Layers: each can be visible, see-through, or hidden');
await wait(2500);
await page.evaluate(() => [...document.querySelectorAll('.layer')].find((b) => b.textContent.includes('Bone'))?.click());
await wait(1500);
await page.evaluate(() => [...document.querySelectorAll('.layer')].find((b) => b.textContent.includes('Soft tissue'))?.click());
await wait(3500);
await page.evaluate(() => { for (const n of ['Bone', 'Soft tissue']) for (let i = 0; i < 2; i++) [...document.querySelectorAll('.layer')].find((b) => b.textContent.includes(n))?.click(); });
await page.evaluate(() => document.querySelector('.list button[aria-current="true"]')?.click());
await wait(1500);

// Procedure
await caption('Procedure mode — 9 animated steps<small>Structures at risk pulse red · instruments, pearls and sources in the side panel</small>');
await clickText('.tabs button', 'Procedure');
await wait(1000);
const steps = await page.evaluate(() => [...document.querySelectorAll('.steps button')].map((b) => b.title));
const notes = [
  'Winter: mesioangular · Pell & Gregory: II B · X-ray view of root–canal relationship',
  'IAN block from the opposite premolars + long buccal injection',
  'Distal incision angled buccally, away from the lingual nerve',
  'Full-thickness mucoperiosteal flap reflected buccally',
  'Buccal guttering with a bur under saline — lingual plate left intact',
  'Crown sectioned at the cervical level (bur, then elevator to split)  [please verify]',
  'Elevator against bone, not 37 — crown out, then the roots',
  'Curette follicle remnants, smooth bone, irrigate with saline',
  'Flap repositioned and sutured · aftercare',
];
for (let i = 0; i < steps.length; i++) {
  await page.evaluate((k) => document.querySelectorAll('.steps button')[k].click(), i);
  await caption(`Step ${i + 1} — ${steps[i]}<small>${notes[i]}</small>`);
  await wait(i === 6 ? 9500 : 7000);
}
await caption('');

// Questions
const q = (k, title, body) => `<div class="k">Question ${k} for you</div><h1>${title}</h1><div>${body}</div>`;
await card(q(1, 'Is the medical content right?', `Please read the step texts and the glossary. Especially the <b>[verify]</b> items:
  <ul><li>Mesioangular 38: section the crown at the cervical line (as shown), or remove only the distal part of the crown?</li>
  <li>Anything your course teaches differently (flap type, instruments, order of steps)?</li></ul>`));
await wait(10000);
await card(q(2, 'What is confusing or missing?', `<ul><li>Is the camera too close / too fast? Are the animations readable?</li>
  <li>Would 3D labels, a quiz ("click the structure at risk"), or a triangular-flap variant help?</li>
  <li>Should the flap / instruments look more realistic?</li></ul>`));
await wait(10000);
await card(q(3, 'Which surgery next?', `<ul><li>Simple extraction (forceps)</li><li>Dental implant placement</li>
  <li>Orthognathic surgery (e.g. BSSO — sagittal split of the mandible)</li><li>Something you are studying right now?</li></ul>`));
await wait(9000);
await card(q(4, 'Going online', `<ul><li>Shall I put the project in git (version history)?</li>
  <li>When you are ready: publish it as a free public website (e.g. GitHub Pages)?</li></ul>
  <div style="margin-top:16px;color:#9aa4b2">Just reply in the chat — thanks!</div>`));
await wait(9000);

await cdp.send('Page.stopScreencast');
await browser.close();

// ffconcat with real frame durations
const lines = ['ffconcat version 1.0'];
for (let i = 0; i < frames.length; i++) {
  const d = i < frames.length - 1 ? Math.max(0.001, frames[i + 1].t - frames[i].t) : 0.5;
  lines.push(`file '${frames[i].f}'`, `duration ${d.toFixed(4)}`);
}
lines.push(`file '${frames[frames.length - 1].f}'`);
fs.writeFileSync(path.join(OUT, 'list.ffconcat'), lines.join('\n'));
const span = frames.at(-1).t - frames[0].t;
console.log(`frames=${frames.length} seconds=${span.toFixed(1)} avgfps=${(frames.length / span).toFixed(1)}`);

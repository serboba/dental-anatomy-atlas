// Cinematic recorder: virtual clock, app UI hidden, camera + surgery state set per frame.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire('/home/user/dental-anatomy-atlas/package.json');
const { chromium } = require('playwright');

export const W = 1200, H = 2133, DPR = 0.9; // → 1080×1920
export async function open(surgery, step = 1) {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--hide-scrollbars'] });
  const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DPR });
  await ctx.addInitScript(() => { try { localStorage.setItem('atlas-notice-dismissed-v1', '1'); localStorage.setItem('atlas-tour-done-v1', '1'); } catch {} });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('pageerror', e.message));
  await p.clock.install();
  await p.goto(`http://127.0.0.1:4173/?shot#g=surgery-${surgery}/${step}`);
  for (let i = 0; i < 300; i++) {
    await p.clock.runFor(100);
    if (await p.evaluate(() => !!window.__odontSurgery && !window.__odontSurgery.busy())) break;
    await new Promise((r) => setTimeout(r, 100));
  }
  await p.addStyleTag({ content: '.atlas-guide-label, .atlas-label, .atlas-guide, .atlas-status { display: none !important; }' });
  // margin: a slow frame can pass a short target (more so on a busy machine)
  for (const margin of [3000, 15000, 60000]) {
    try {
      await p.clock.pauseAt(new Date((await p.evaluate(() => Date.now())) + margin));
      break;
    } catch (e) {
      if (margin === 60000) throw e;
    }
  }
  await p.clock.runFor(2000);
  return { b, p };
}
export async function goStep(p, surgery, step) {
  await p.evaluate((h) => { location.hash = h; }, `#g=surgery-${surgery}/${step}`);
  for (let i = 0; i < 60; i++) await p.clock.runFor(50); // let the app's own camera move settle
}
export const lerp = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
export const ease = (t) => (t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t));
export const norm = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
export const add = (a, b, k = 1) => a.map((x, i) => x + b[i] * k);
export async function set(p, cam, pose) {
  await p.evaluate(({ cam, pose }) => {
    if (pose) window.__odontSurgery.pose(pose);
    if (cam) window.__odontSurgery.lookAt(cam.eye, cam.target, cam.near);
  }, { cam, pose });
}
export async function still(p, file, cam, pose) {
  await set(p, cam, pose);
  await p.clock.runFor(400);
  await set(p, cam, null);
  await p.clock.runFor(100);
  await p.screenshot({ path: file, type: 'jpeg', quality: 85 });
}

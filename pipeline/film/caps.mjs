import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const caps = [
  ['It turns and glides', 'the jaw joint opening'],
  ['Moved by muscle', 'temporalis · masseter · digastric'],
  ['Wired by nerves', 'the trigeminal nerve, from brainstem to teeth'],
];
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
await p.goto('http://127.0.0.1:4173/about/').catch(() => {});
await p.goto('http://127.0.0.1:4173/');
await p.evaluate(() => { document.body.innerHTML = '<div id=c></div>'; document.documentElement.style.background = document.body.style.background = 'transparent'; });
const css = 'position:fixed;inset:auto 0 0 0;text-align:center;font-family:Inter,system-ui,sans-serif;color:#eef8fa;';
const shot = async (html, f) => { await p.evaluate(({ html }) => { document.getElementById('c').innerHTML = html; }, { html }); await p.waitForTimeout(300); await p.screenshot({ path: f, omitBackground: true }); };
for (const [i, [a, s]] of caps.entries())
  await shot(`<div style="${css}bottom:138px"><div style="font-size:78px;font-weight:650;letter-spacing:-2px">${a}</div><div style="font-size:40px;margin-top:16px;color:#9fd3dd">${s}</div></div>`, `cap${i + 1}.png`);
await shot(`<div style="${css}bottom:138px"><div style="font-size:104px;font-weight:680;letter-spacing:-3px">odont.app</div><div style="font-size:42px;margin-top:14px;color:#9fd3dd">free 3D dental anatomy</div></div><div style="${css}bottom:72px;font-size:24px;color:#8fb0b8">3D: Z-Anatomy / BodyParts3D © DBCLS · CC BY-SA 4.0</div>`, 'cap4.png');
await b.close();

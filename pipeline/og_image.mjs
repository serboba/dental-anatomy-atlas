// Link-preview image (public/og-image.jpg, 1200×630) for odont.app.
//   npm run build && npm run preview:local    # in another terminal
//   node pipeline/og_image.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TMP = path.join(ROOT, 'tools/out/og-render.png');
fs.mkdirSync(path.dirname(TMP), { recursive: true });
const b = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--no-proxy-server','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage();
await p.setViewport({ width: 760, height: 630, deviceScaleFactor: 1 });
await p.goto('http://127.0.0.1:4173/?shot', { waitUntil: 'domcontentloaded' });
await p.waitForSelector('canvas'); await new Promise(r=>setTimeout(r,6000));
await p.screenshot({ path: TMP });
const img = fs.readFileSync(TMP).toString('base64');
const font = fs.readFileSync(path.join(ROOT, 'node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2')).toString('base64');
const logo = fs.readFileSync(path.join(ROOT, 'public/favicon.svg'),'utf8');
await p.setViewport({ width: 1200, height: 630 });
await p.setContent(`<html><head><style>
@font-face{font-family:I;src:url(data:font/woff2;base64,${font}) format('woff2-variations');font-weight:100 900}
body{margin:0;width:1200px;height:630px;font-family:I;background:linear-gradient(#f2f6f8,#e2eaee);display:flex;overflow:hidden}
.t{width:470px;flex:none;padding:70px 0 0 72px;color:#1d2a31;position:relative;z-index:1}
.l{display:flex;align-items:center;gap:16px;font-size:44px;font-weight:600;letter-spacing:-.02em}
.l svg{width:64px;height:64px}
h1{font-size:46px;font-weight:400;letter-spacing:-.025em;line-height:1.12;margin:46px 0 22px}
p{font-size:23px;max-width:390px;line-height:1.45;color:#4a5b64;margin:0}
.u{position:absolute;left:72px;bottom:56px;font-size:22px;font-weight:500;color:#1f6f8b}
.r{width:760px;height:630px;margin-left:-30px;background:url(data:image/png;base64,${img}) 40% 60%/112% auto no-repeat;-webkit-mask-image:linear-gradient(90deg,transparent,#000 18%)}
</style></head><body><div class="t"><div class="l">${logo}Odont</div>
<h1>Dental anatomy<br>in 3D, for free</h1>
<p>Teeth, jaws, nerves and muscles you can turn, isolate and study — on any phone.</p>
<div class="u">odont.app</div></div><div class="r"></div></body></html>`);
await p.screenshot({ path: path.join(ROOT, 'public/og-image.jpg'), type: 'jpeg', quality: 86 });
await b.close();

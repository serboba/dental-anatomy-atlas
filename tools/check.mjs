// Real-browser check of the atlas: desktop + iPhone 17 Pro Max layout.
// Drives the actual UI (search, select, neighbours, Back, X-ray, About) and audits the layout.
//
//   npm run build && npx vite preview --port 4173 --host 127.0.0.1   # in another terminal
//   npm run check                         # http://127.0.0.1:4173
//   npm run check -- https://odont.app    # the live site
//
// Options (env):  CHROME=/path/to/chrome   OUT=dir-for-screenshots (default: tools/out)
//                 GPU=0 → software WebGL (slow but works without a GPU)
// Exit code 1 if anything failed. Screenshots are written to OUT; LOOK at them —
// passing checks say nothing about how it looks.
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { SURGERIES } from '../src/surgery/index.ts';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const BASE = process.argv[2] || 'http://127.0.0.1:4173/';
const OUT = process.env.OUT || path.join(path.dirname(new URL(import.meta.url).pathname), 'out');
fs.mkdirSync(OUT, { recursive: true });

const CHROME =
  process.env.CHROME ||
  ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((p) => fs.existsSync(p));
if (!CHROME) {
  console.error('No Chrome found. Set CHROME=/path/to/chrome');
  process.exit(2);
}
// GPU rendering (~60 fps). SwiftShader fallback is ~6 fps but works on machines without a GPU.
const GPU_ARGS = process.env.GPU === '0'
  ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
  : ['--use-angle=gl', '--enable-gpu', '--ignore-gpu-blocklist'];

const VIEWPORTS = {
  desktop: { width: 1440, height: 900 },
  // iPhone 17 Pro Max: 440 x 956 CSS px at 3x (the user's phone). 2x is enough for screenshots.
  iphone: { width: 440, height: 956, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
// desktop, phone and the static pages are independent: they run at the same time, each in its own browser, and print
// their results together at the end
const report = (title) => {
  const lines = [title];
  const ok = (cond, label, extra = '') => {
    lines.push(`${cond ? '  ✓' : '  ✗'} ${label}${extra ? ' — ' + extra : ''}`);
    if (!cond) failures++;
  };
  return { ok, lines };
};

async function app(name, vp) {
  const { ok, lines } = report(`\n== ${name} (${vp.width}x${vp.height}) ${BASE}`);
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', ...GPU_ARGS] });
  const ctx = await browser.createBrowserContext(); // fresh storage: first-visit notice shows
  const p = await ctx.newPage();
  const errors = [], failed = [], hosts = new Set();
  p.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
  p.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 200)));
  p.on('request', (r) => { try { hosts.add(new URL(r.url()).host); } catch { /* data: urls */ } });
  p.on('response', (r) => r.status() >= 400 && failed.push(`${r.status()} ${r.url()}`));
  // (the local preview answers a missing file with the start page and 200: a picture that comes back as HTML is missing)
  p.on('response', (r) => r.status() < 400 && /\.(jpe?g|png|webp|svg|glb|bin|json|mp4)$/.test(new URL(r.url()).pathname) && /text\/html/.test(r.headers()['content-type'] ?? '') && failed.push(`missing ${r.url()}`));
  await p.setViewport(vp);

  const t0 = Date.now();
  await p.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await p.waitForFunction(
    () => document.querySelector('.atlas-canvas canvas') && !document.querySelector('.atlas-stage .atlas-status'),
    { timeout: 60000 },
  );
  ok(true, `3D view ready in ${Date.now() - t0} ms`);
  await wait(2500);
  await p.screenshot({ path: `${OUT}/${name}-1-home.png` });

  // First visit: quick tour (5 cards) → through to the end; then reopen it and go to About from card 1
  ok(await p.evaluate(() => !!document.querySelector('.atlas-tour-card')), 'first visit: quick tour shown');
  for (let k = 0; k < 5; k++) {
    await p.evaluate(() => document.querySelector('.atlas-tour-next')?.click());
    await wait(250);
  }
  ok(await p.evaluate(() => !document.querySelector('.atlas-tour') && !document.querySelector('.atlas-notice')), 'tour: 5 cards, closes, no second notice');
  await p.evaluate(() => window.dispatchEvent(new Event('odont:tour')));
  await wait(300);
  const tourCard = await p.evaluate(() => { const r = document.querySelector('.atlas-tour-card')?.getBoundingClientRect(); return r && { t: r.top, b: r.bottom, h: innerHeight, w: r.width, vw: innerWidth }; });
  ok(!!tourCard && tourCard.t >= 0 && tourCard.b <= tourCard.h + 1 && tourCard.w <= tourCard.vw, 'tour card fits on screen', JSON.stringify(tourCard));
  // About from the tour (this path once crashed the whole app as the first-visit notice)
  await p.evaluate(() => [...document.querySelectorAll('.atlas-tour button')].find((b) => /About, sources/.test(b.textContent))?.click());
  await wait(600);
  ok((await p.evaluate(() => document.querySelector('dialog[open] h2')?.textContent)) === 'About this atlas', 'About opens from the tour');
  await p.screenshot({ path: `${OUT}/${name}-2-about.png` });
  await p.evaluate(() => document.querySelector('.atlas-about-foot button')?.click());
  await wait(300);

  // Search → select → neighbours
  await p.evaluate(() => document.querySelector('.atlas-search-fab').click());
  await wait(400);
  await p.keyboard.type('IAN');
  await wait(500);
  const results = await p.evaluate(() => [...document.querySelectorAll('.atlas-row-name')].map((e) => e.textContent));
  ok(results[0]?.startsWith('Inferior alveolar nerve'), 'search "IAN" ranks the IAN first', results.slice(0, 3).join(' | '));
  ok(!results.some((r) => /triangle/i.test(r)), 'short query matches word starts only (no "triangle")');
  await p.evaluate(() => document.querySelector('.atlas-list .atlas-row-main').click());
  await p.waitForFunction(() => document.querySelector('.atlas-nb-group'), { timeout: 20000 }).catch(() => {});
  const chips = await p.evaluate(() => [...document.querySelectorAll('.atlas-nb-group')].map((g) => g.querySelectorAll('.atlas-nb-chip').length));
  ok(chips.length > 0 && chips.every((n) => n <= 3), 'neighbours listed, max 3 per group', JSON.stringify(chips));
  await p.screenshot({ path: `${OUT}/${name}-3-selected.png` });

  // Jump to a neighbour, then Back
  await p.evaluate(() => document.querySelector('.atlas-nb-chip')?.click());
  await wait(1200);
  const back = await p.evaluate(() => document.querySelector('.atlas-back')?.textContent);
  ok(!!back && back.includes('Inferior alveolar nerve'), 'Back link after jumping', back);
  await p.evaluate(() => document.querySelector('.atlas-back')?.click());
  await wait(1000);
  ok((await p.evaluate(() => document.querySelector('.atlas-details .atlas-title')?.textContent))?.startsWith('Inferior alveolar'), 'Back returns to the IAN');

  // Expandable description sections
  const sec = await p.evaluate(() => {
    const d = document.querySelector('.atlas-section');
    if (!d) return 'none';
    d.querySelector('summary').click();
    const open = d.open;
    d.querySelector('summary').click();
    return `${d.querySelector('summary').textContent.length} chars, open=${open}, closed=${!d.open}`;
  });
  ok(sec === 'none' || /open=true, closed=true/.test(sec), 'description sections open & close', sec);

  // X-ray must not kill the WebGL context
  await p.evaluate(() => [...document.querySelectorAll('.atlas-toolbar button')].find((b) => b.textContent === 'See-through')?.click());
  await wait(1500);
  ok(await p.evaluate(() => !!document.querySelector('.atlas-canvas canvas')), 'X-ray: 3D view still alive');
  await p.screenshot({ path: `${OUT}/${name}-4-xray.png` });

  // Visual guides: open the list, start the first guide, step forward, close
  await p.evaluate(() => [...document.querySelectorAll('.atlas-toolbar button')].find((b) => b.textContent === 'See-through')?.click());
  await p.evaluate(() => {
    const btn = getComputedStyle(document.querySelector('.atlas-guides-btn')).display !== 'none'
      ? document.querySelector('.atlas-guides-btn')
      : [...document.querySelectorAll('.atlas-tabs button')].find((b) => b.textContent.trim() === 'Guides');
    btn?.click();
  });
  await wait(400);
  ok(await p.evaluate(() => document.querySelector('.atlas-guides-menu')?.open === true), 'guides: list opens');
  await p.evaluate(() => document.querySelector('.atlas-guide-item')?.click());
  await wait(1500);
  const g1 = await p.evaluate(() => ({ card: !!document.querySelector('.atlas-guide'), hash: location.hash, panelsHidden: getComputedStyle(document.querySelector('.atlas-panel-left')).display === 'none' }));
  ok(g1.card && /^#g=[\w-]+\/1$/.test(g1.hash) && g1.panelsHidden, 'guides: step card shown, URL #g=…/1, panels hidden', JSON.stringify(g1));
  await p.evaluate(() => [...document.querySelectorAll('.atlas-guide-nav button')].find((b) => b.textContent === 'Next')?.click());
  await wait(1500);
  ok(await p.evaluate(() => /\/2$/.test(location.hash) && document.querySelector('.atlas-guide-num')?.textContent === '2'), 'guides: Next goes to step 2');
  const card = await p.evaluate(() => { const r = document.querySelector('.atlas-guide').getBoundingClientRect(); return { b: r.bottom, h: innerHeight, w: r.width, vw: innerWidth }; });
  ok(card.b <= card.h + 1 && card.w <= card.vw, 'guides: card fits on screen', JSON.stringify(card));
  await p.screenshot({ path: `${OUT}/${name}-5-guide.png` });
  await p.evaluate(() => document.querySelector('.atlas-guide [aria-label="Close guide"]')?.click());
  await wait(600);
  ok(await p.evaluate(() => !document.querySelector('.atlas-guide') && !location.hash.startsWith('#g=')), 'guides: close returns to the atlas (and to what was selected before)');

  // Unreviewed procedures must not be offered anywhere (the panel shows the IAN here, which every lower block uses)
  const unreviewed = SURGERIES.filter((d) => d.status !== 'reviewed').map((d) => d.title);
  const drafts = await p.evaluate((ts) => [...document.querySelectorAll('button, a')].map((x) => x.textContent.trim()).filter((t) => ts.some((x) => t.includes(x))), unreviewed);
  ok(drafts.length === 0, 'unreviewed procedures are not offered', drafts.join(' | '));

  // The jaw moves: the toggle opens the mouth and closes it again
  const mouth = () => p.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Open mouth');
    b?.click();
    return !!b;
  });
  const opened = () => p.evaluate(() => window.__odontJaw?.state?.().open ?? null);
  ok(await mouth(), 'jaw: "Open mouth" button exists');
  await wait(4000);
  const o1 = await opened();
  await p.screenshot({ path: `${OUT}/${name}-6-mouth.png` });
  await mouth();
  await wait(4000);
  const o2 = await opened();
  ok(o1 > 0.5 && o2 !== null && o2 < 0.1, 'jaw: the mouth opens and closes', `${o1} → ${o2}`);

  // Layout audit
  ok(!(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)), 'no sideways scrolling');
  if (vp.hasTouch) {
    const small = await p.evaluate(() =>
      [...document.querySelectorAll('button, [role=radio], summary')]
        .map((el) => ({ el, r: el.getBoundingClientRect() }))
        .filter(({ el, r }) => r.width && r.height && getComputedStyle(el).visibility !== 'hidden' && (r.height < 32 || r.width < 32))
        .map(({ el, r }) => `${(el.textContent || el.getAttribute('aria-label') || el.tagName).trim().slice(0, 16)} ${Math.round(r.width)}x${Math.round(r.height)}`),
    );
    ok(small.length === 0, 'touch targets ≥ 32 px (aim for 44)', small.slice(0, 6).join(', '));
  }
  // a procedure step can be played again, dragged and looked into, and shows its instruments
  await p.goto('about:blank');
  await p.goto(`${BASE}#g=surgery-simple-extraction/4`, { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => window.__odontSurgery && !window.__odontSurgery.busy() && document.querySelector('.atlas-player input'), { timeout: 60000 });
  const player = await p.evaluate(async () => {
    const pause = (ms) => new Promise((r) => setTimeout(r, ms));
    const el = document.querySelector('.atlas-player input');
    const drag = async (f) => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, String(f * Number(el.max)));
      el.dispatchEvent(new Event('input', { bubbles: true }));
      await pause(900);
      return window.__odontSurgery.state().luxate;
    };
    const half = await drag(0.5), start = await drag(0);
    document.querySelector('.atlas-player-play').click();
    await pause(900);
    const plays = window.__odontSurgery.busy();
    document.querySelector('.atlas-player-see').click();
    await pause(300);
    const names = [...document.querySelectorAll('.atlas-guide-label')].map((x) => x.textContent);
    const pics = [...document.querySelectorAll('.atlas-tools img')];
    pics.forEach((x) => (x.loading = 'eager'));
    await pause(500);
    return { half, start, plays, nerve: names.includes('Inferior alveolar nerve'), pics: pics.length > 0 && pics.every((x) => x.naturalWidth > 0) };
  });
  ok(player.half > 0.2 && player.half < 0.8 && player.start < 0.01 && player.plays, 'procedure: the step can be dragged and played again', JSON.stringify(player));
  ok(player.nerve && player.pics, 'procedure: see inside names the nerve; instruments have pictures');
  await p.screenshot({ path: path.join(OUT, `${name}-procedure.png`) });

  // the step that numbs the area: every injection numbered in the card and in the picture; explained words open with a
  // pointer (desktop) or a tap (phone), light up in 3D, and Escape closes only the box
  await p.goto('about:blank');
  await p.goto(`${BASE}#g=surgery-wisdom-tooth/2`, { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => window.__odontSurgery && !window.__odontSurgery.busy() && document.querySelector('.atlas-shots'), { timeout: 60000 });
  await wait(1500);
  const shots = await p.evaluate(() => ({ card: document.querySelectorAll('.atlas-shots li').length, in3d: [...document.querySelectorAll('.atlas-shot-num.in-3d')].filter((x) => x.style.visibility !== 'hidden').length }));
  ok(shots.card === 2 && shots.in3d === 2, 'procedure: both injections are numbered in the card and in the picture', JSON.stringify(shots));
  await p.screenshot({ path: path.join(OUT, `${name}-injections.png`) });
  await p.evaluate(() => document.querySelector('.atlas-guide-details summary').click());
  const word = await p.evaluateHandle(() => [...document.querySelectorAll('.atlas-guide-details .atlas-term')].find((x) => x.textContent === 'lingual nerve'));
  await word.evaluate((x) => x.scrollIntoView({ block: 'center' }));
  await wait(400);
  await (vp.hasTouch ? word.tap() : word.hover());
  await wait(1500);
  const box = await p.evaluate(() => {
    const b = document.querySelector('.atlas-term-box'), r = b?.getBoundingClientRect();
    return b && { where: b.dataset.where, name: b.querySelector('h3').textContent, fits: r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, top: r.top / innerHeight, label: !!document.querySelector('.atlas-guide-label.is-spot') };
  });
  ok(box?.where === 'lit' && box.name === 'Lingual nerve' && box.fits && box.label && (!vp.hasTouch || box.top > 0.5), 'words: explained, and lit up in the 3D view', JSON.stringify(box));
  await p.screenshot({ path: path.join(OUT, `${name}-word.png`) });
  await p.keyboard.press('Escape');
  await wait(300);
  ok(await p.evaluate(() => !document.querySelector('.atlas-term-box') && !!document.querySelector('.atlas-guide')), 'words: Escape closes the box, not the guide');
  // the voice: reads, marks what it reads, goes on with the next step, stops
  await p.evaluate(() => document.querySelector('.atlas-listen').click());
  const marked = await p.waitForFunction(() => document.querySelector('[data-reading]')?.dataset.say, { timeout: 15000 }).then((h) => h.jsonValue(), () => null);
  await p.evaluate(() => document.querySelector('.atlas-guide-nav .atlas-btn-primary').click());
  const next = await p.waitForFunction(() => document.querySelector('.atlas-guide-num')?.textContent === '3' && document.querySelector('.atlas-listen[aria-pressed="true"]') && document.querySelector('[data-reading]')?.dataset.say, { timeout: 15000 }).then((h) => h.jsonValue(), () => null);
  await p.evaluate(() => document.querySelector('.atlas-listen').click());
  await wait(400);
  const quiet = await p.evaluate(() => !document.querySelector('[data-reading]') && !document.querySelector('.atlas-listen[aria-pressed="true"]'));
  ok(marked && next && quiet, 'voice: reads the step, goes on with the next one, stops', JSON.stringify({ marked, next, quiet }));
  // "Test yourself": a wrong answer explains itself and can be tried again, the right one opens the way on; it fits the screen
  for (let i = 0; i < 2; i++) await p.evaluate(() => [...document.querySelectorAll('.atlas-guide-nav button')].find((b) => /back/i.test(b.textContent + b.ariaLabel))?.click());
  await p.waitForFunction(() => document.querySelector('.atlas-test-start'), { timeout: 8000 }).catch(() => {});
  await p.evaluate(() => document.querySelector('.atlas-test-start')?.click());
  await wait(600);
  const turn = await p.evaluate(async () => {
    const all = () => [...document.querySelectorAll('.atlas-turn-list button')], go = () => document.querySelector('.atlas-turn .atlas-btn-primary'), w = () => new Promise((r) => setTimeout(r, 120));
    const n = all().length, closed = go()?.disabled;
    for (let i = 0; i < n && go()?.disabled; i++) (all()[i].click(), await w());
    const card = document.querySelector('.atlas-guide').getBoundingClientRect();
    return { n, closed, open: !go()?.disabled, right: document.querySelectorAll('.atlas-turn [data-answer="right"]').length, why: !!document.querySelector('.atlas-turn-why'), small: all().filter((b) => b.getBoundingClientRect().height < 44).length, side: card.left >= 0 && card.right <= innerWidth };
  });
  ok(turn.n === 3 && turn.closed && turn.open && turn.right === 1 && turn.why && !turn.small && turn.side, 'test yourself: choose the next step, get the reason, go on', JSON.stringify(turn));
  await p.screenshot({ path: path.join(OUT, `${name}-test.png`) });
  ok(errors.length === 0, 'no page/console errors', errors.slice(0, 3).join(' | '));
  ok(failed.length === 0, 'no failed requests', failed.slice(0, 3).join(' | '));
  const foreign = [...hosts].filter((h) => h && h !== new URL(BASE).host);
  ok(foreign.length === 0, 'no third-party requests (About page promises no tracking)', foreign.join(', '));
  await browser.close();
  return lines;
}

// ---- SEO: static pages, sitemap, robots, deep link (plain HTTP, no browser needed)
async function pages() {
  const { ok, lines } = report(`\n== SEO pages ${BASE}`);
  const get = async (p) => {
    const r = await fetch(new URL(p, BASE), { redirect: 'follow' });
    return { status: r.status, text: await r.text(), type: r.headers.get('content-type') || '' };
  };
  const home = await get('/');
  ok(/<title>Odont/.test(home.text), 'home: title starts with Odont');
  ok(/rel="canonical" href="https:\/\/odont\.app\/"/.test(home.text), 'home: canonical');
  ok(/og:image/.test(home.text) && /application\/ld\+json/.test(home.text), 'home: Open Graph + JSON-LD');
  ok(/href="\/anatomy\/"/.test(home.text), 'home: crawlable links to the static pages');
  // the voice: every step recorded as written; served in parts (an iPhone asks for the first two bytes before it plays)
  const stale = spawnSync('npm', ['run', '-s', 'voice', '--', 'check'], { encoding: 'utf8' });
  ok(stale.status === 0, 'voice: every step has a recording of exactly its words', stale.stdout.trim().split('\n').slice(0, 3).join(' | '));
  const sound = Object.values(JSON.parse(fs.readFileSync(new URL('../src/atlas/voice.json', import.meta.url), 'utf8'))).flat().filter(Boolean);
  const bytes2 = await fetch(new URL(`/voice/${sound[sound.length >> 1].file}`, BASE), { headers: { Range: 'bytes=0-1' } });
  ok(bytes2.status === 206 && (await bytes2.arrayBuffer()).byteLength === 2 && /audio/.test(bytes2.headers.get('content-type') || ''), 'voice: recordings are served in parts', `${bytes2.status} ${bytes2.headers.get('content-type')}`);
  const robots = await get('/robots.txt');
  ok(robots.status === 200 && /Sitemap: https:\/\/odont\.app\/sitemap\.xml/.test(robots.text), 'robots.txt with sitemap');
  const sm = await get('/sitemap.xml');
  const locs = [...sm.text.matchAll(/<loc>https:\/\/odont\.app([^<]*)<\/loc>/g)].map((m) => m[1]);
  // thin pages are noindex and left out of the sitemap (see docs/SEO.md)
  ok(sm.status === 200 && locs.length > 150, 'sitemap.xml lists > 150 URLs', String(locs.length));
  const thin = await get('/anatomy/accessory-parotid-gland/');
  ok(thin.status === 200 && /noindex,follow/.test(thin.text) && !locs.includes('/anatomy/accessory-parotid-gland/'), 'thin page: noindex and not in sitemap');
  // sample pages: every hub + a spread of structure pages
  const isHub = (l) => l === '/' || l === '/anatomy/' || l === '/teeth/' || /^\/anatomy\/(bones|nerves|muscles|vessels|lymph-nodes|tmj|glands-and-soft-tissue|regions|landmarks)\/$/.test(l);
  const sample = locs.filter((l, i) => isHub(l) || i % 15 === 0);
  const bad = [];
  const titles = new Set();
  for (const l of sample) {
    const pg = await get(l);
    const title = pg.text.match(/<title>([^<]*)<\/title>/)?.[1];
    if (pg.status !== 200 || !title || !pg.text.includes(`href="https://odont.app${l}"`) || !/<h1>/.test(pg.text)) bad.push(`${pg.status} ${l}`);
    if (title && titles.has(title)) bad.push(`duplicate title ${title}`);
    titles.add(title);
    const img = pg.text.match(/<img src="([^"]+)"/)?.[1];
    if (img && (await fetch(new URL(img, BASE))).status !== 200) bad.push(`image ${img}`);
  }
  ok(bad.length === 0, `${sample.length} sampled pages: 200, unique title, canonical, h1, picture loads`, bad.slice(0, 4).join(' | '));
  const nf = await get('/404.html');
  ok(/noindex/.test(nf.text), '404 page exists and is noindex');
  // Safari (iPhone) plays video only from servers that answer part requests: worker/films.js does that on the live site
  const part = await fetch(new URL('/films/how-the-jaw-opens.mp4', BASE), { headers: { Range: 'bytes=0-99' } });
  const len = (await part.arrayBuffer()).byteLength;
  ok(part.status === 206 && len === 100, 'film: part requests answered (iPhone needs this to play it)', `${part.status}, ${len} bytes`);
  return lines;
}

const parts = await Promise.all([...Object.entries(VIEWPORTS).map(([name, vp]) => app(name, vp)), pages()]);
for (const lines of parts) console.log(lines.join('\n'));
console.log(`\n${failures === 0 ? 'ALL CHECKS PASSED' : failures + ' CHECK(S) FAILED'} — screenshots in ${OUT}`);
process.exit(failures === 0 ? 0 : 1);

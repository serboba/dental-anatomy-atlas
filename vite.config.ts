import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { generateSite, homeLinks } from './src/seo/generate';
import type { Manifest } from './src/atlas/types';

const root = path.dirname(fileURLToPath(import.meta.url));
const readManifest = () => JSON.parse(fs.readFileSync(path.join(root, 'public/models/head.manifest.json'), 'utf8')) as Manifest;

/**
 * SEO: static, crawlable pages for every structure, tooth and landmark (+ hubs, sitemap, robots, 404),
 * written next to the app in dist/. Pictures and neighbours come from pipeline/seo_snapshots.mjs.
 */
function seoPages(): Plugin {
  let outDir = 'dist';
  return {
    name: 'odont-seo-pages',
    apply: 'build',
    configResolved(c) {
      outDir = path.resolve(c.root, c.build.outDir);
    },
    // Home page: real text + links inside #root, replaced by the app once JavaScript runs.
    transformIndexHtml(html) {
      const { count, popular } = homeLinks(readManifest());
      const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const links = popular.map((p) => `<li><a href="${p.path}">${esc(p.name)}</a></li>`).join('');
      return html.replace(
        '<!--seo-home-->',
        `<div class="seo-home"><h1>Odont — free 3D dental anatomy atlas</h1>
<p>Interactive 3D anatomy of the head and jaws for dental students: ${count} structures — teeth, nerves, muscles, vessels and bony landmarks — with dental notes and FDI tooth numbers. Free, no sign-up, works on phones.</p>
<p class="seo-loading">Loading the 3D model…</p>
<nav aria-label="Browse"><a href="/guides/">Visual guides</a> · <a href="/procedures/">Procedures in 3D</a> · <a href="/anatomy/">All structures A–Z</a> · <a href="/teeth/">Tooth numbering chart</a> · <a href="/teeth/universal-to-fdi/">Universal ↔ FDI</a> · <a href="/teeth/nerve-supply/">Nerve supply of the teeth</a> · <a href="/anatomy/nerves/">Nerves</a> · <a href="/anatomy/muscles/">Muscles</a> · <a href="/anatomy/landmarks/">Landmarks</a></nav>
<ul>${links}</ul></div>`,
      );
    },
    closeBundle() {
      const manifest = readManifest();
      const nbFile = path.join(root, 'src/seo/neighbours.json');
      const neighbours = fs.existsSync(nbFile) ? JSON.parse(fs.readFileSync(nbFile, 'utf8')) : {};
      const shotDir = path.join(root, 'public/shots');
      const shots = new Set(fs.existsSync(shotDir) ? fs.readdirSync(shotDir).filter((f) => f.endsWith('.jpg')).map((f) => f.slice(0, -4)) : []);
      const gDir = path.join(shotDir, 'guides');
      const guideShots = new Set(fs.existsSync(gDir) ? fs.readdirSync(gDir).filter((f) => f.endsWith('.jpg')).map((f) => f.slice(0, -4)) : []);
      const pDir = path.join(shotDir, 'procedures');
      const procShots = new Set(fs.existsSync(pDir) ? fs.readdirSync(pDir).filter((f) => f.endsWith('.jpg')).map((f) => f.slice(0, -4)) : []);
      const tDir = path.join(shotDir, 'topics');
      const topicShots = new Set(fs.existsSync(tDir) ? fs.readdirSync(tDir).filter((f) => f.endsWith('.jpg')).map((f) => f.slice(0, -4)) : []);
      const files = generateSite({ manifest, neighbours, shots, guideShots, procShots, topicShots, date: new Date().toISOString().slice(0, 10) });
      for (const [rel, content] of Object.entries(files)) {
        const file = path.join(outDir, rel);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, content);
      }
      // Styles + self-hosted font for the static pages (no third-party requests).
      const css = fs.readFileSync(path.join(root, 'src/styles/tokens.css'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'src/seo/static.css'), 'utf8');
      fs.writeFileSync(path.join(outDir, 'static.css'), css);
      fs.mkdirSync(path.join(outDir, 'fonts'), { recursive: true });
      fs.copyFileSync(path.join(root, 'node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2'), path.join(outDir, 'fonts/inter.woff2'));
      console.log(`odont-seo-pages: ${Object.keys(files).length} files (${shots.size} pictures)`);
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), seoPages()],
});

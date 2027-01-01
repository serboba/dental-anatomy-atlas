# Odont — Dental Anatomy Atlas

Free, non-profit 3D atlas of the head & jaws for dental students. **Live at https://odont.app**
(GitHub `serboba/dental-anatomy-atlas`, **public** since 12/2026, code MIT; every push to `main` deploys automatically —
never commit personal data).

Read in this order before doing anything substantial:
1. This file (rules + map)
2. `docs/HANDOFF.md` — how to work with the owner, current status, backlog, open questions
3. The doc for your task: `docs/SEO.md`, `docs/ROADMAP.md`, `docs/DEPLOY.md`, `docs/MODEL_PIPELINE.md`, `docs/TESTING.md`, `docs/CONTENT.md`, `docs/LESSONS.md`

## The project owner
The dental domain expert (not a programmer). Writes short, informal messages, often from a phone.
Wants: plain-language answers, a professional/polished look, proof (screenshots,
videos) rather than claims, and sensible defaults instead of many questions. Medical content must be
flagged for their review — never present unverified clinical claims as fact.

## Commands
```bash
npm ci                         # Node 20 (see .node-version)
npm run dev                    # http://localhost:5173
npm run build                  # → dist/  (tsc -b && vite build)
npm run preview:local          # serves dist/ on http://127.0.0.1:4173
npm run check                  # real-browser test, desktop + iPhone 17 Pro Max (needs preview running)
npm run check -- https://odont.app   # same against the live site
```
Deploy = `git push origin main` (Cloudflare Workers Builds runs `npm run build` + `npx wrangler deploy`).
Details and recovery: `docs/DEPLOY.md`.

## Code map
| Area | Where |
|---|---|
| Public atlas (the site) | `src/atlas/` — `AtlasApp.tsx` layout, `AtlasViewer.tsx` 3D scene + camera, `Browser.tsx` search/list, `Details.tsx` info panel + neighbours, `Toolbar.tsx`, `store.tsx` state (reducer), `About.tsx`, `ErrorBoundary.tsx` |
| Dental notes, tooth facts, landmark notes | `src/atlas/dental.ts` (written by us — needs user review) |
| Systems, 3D colours, search synonyms | `src/atlas/systems.ts` |
| Neighbour measurement (BVH) | `src/atlas/neighbours.ts` |
| Design tokens / rules | `src/styles/tokens.css`, `DESIGN.md` |
| SEO: static pages, sitemap, robots, 404 (built by a Vite plugin) | `vite.config.ts`, `src/seo/` (`generate.ts`, `slug.ts`, `static.css`, `neighbours.json`), `public/shots/` — see `docs/SEO.md` |
| Page pictures + neighbours / link-preview image | `pipeline/seo_snapshots.mjs`, `pipeline/og_image.mjs` |
| Visual guides (colour-coded step stories) | `src/atlas/guides.ts` (content), `src/atlas/GuideCard.tsx` (UI), pages in `src/seo/generate.ts` |
| Explained words in the texts (hover/tap → box + lit up in 3D) | `src/atlas/glossary.ts` (words), `Terms.tsx` (underlines, box), `Spotlight.tsx` (3D), `npm run glossary` (checks), `node tools/words.mjs` (opens every word in a browser) |
| Voice reading the steps ("Listen") | what is read `src/atlas/voiceScript.ts`, player `voice.ts` + `Listen.tsx`, recordings `public/voice/` + `src/atlas/voice.json`, made with `tools/voice/` (README there; Kokoro-82M, voice `af_heart`, chosen by the owner). **After changing a step's text: re-record it** (`npm run voice -- check` lists what is stale; `npm run check` fails until then) |
| "Test yourself" (what comes next? + questions) | `src/surgery/turn.ts` (made from steps and rules), `questions.ts` (own questions), `src/atlas/Turn.tsx` |
| Surgery library: field and level of each procedure | `src/surgery/library.ts` (app menu and `/procedures/`) |
| Where each needle goes in (numbing steps) | `src/surgery/injections.ts` (texts, nerves), `InjectionPoints` in `SurgeryLayer.tsx`, positions from the kits |
| Feature roadmap | `docs/ROADMAP.md` |
| 3D data (generated, CC BY-SA) | `public/models/head.glb` (Draco) + `head.manifest.json` |
| Model build pipeline | `pipeline/` (Blender 3.6 + Z-Anatomy) — see `docs/MODEL_PIPELINE.md` |
| Surgeries as checked state machines | `src/surgery/` (format, logic, procedures), `npm run surgery -- check/shots/kit`, kit builder with 4 checked layers `tools/surgery/` (field = discrete gum owned per tooth, mechanics = collisions/paths, visibility = per layout; meshes `src/anatomy/mesh.ts`, cameras `src/anatomy/camera.ts`), 3D animation `src/atlas/SurgeryLayer.tsx` + kits in `public/models/surgery/`, video `pipeline/record_surgery.mjs`, `docs/SURGERY.md`, skill `odont-surgery`, statechart (TLA+) vendored in `.claude/skills/statechart` |
| Moving jaw (guide "How the jaw opens", "Open mouth" button) | `src/atlas/jawMotion.ts` (maths), `src/atlas/jaw.tsx` (shader, playback, sliders), `src/atlas/CutCaps.tsx` (live sections), data + checks `npm run jaw` (`tools/jaw/build.ts` → `src/atlas/jaw.json`, `public/models/jaw.bin`) — see `docs/JAW.md` |
| Dental instruments | modelled in Blender: `pipeline/build_instruments.py` → `public/models/instruments.glb`; used by `src/atlas/instruments.tsx` |
| Path-traced jaw film (Blender Cycles) | `pipeline/film/` (README there) |
| 3D queries for agents (where is X, distances, camera, screenshots) | `npm run scene -- …` (`tools/scene/`), directions in `src/anatomy/frame.ts`, `#scene=` preview links |
| Old surgery prototype (hidden, `#/surgery`, superseded) | `src/App.tsx`, `src/scene/`, `src/content/`, `public/models/jaw.glb` |
| Test & recording tools | `tools/check.mjs`, `pipeline/record_*.mjs`, `pipeline/shot.sh` |
| Deploy config | `wrangler.jsonc`, `worker/films.js` (part requests for `/films/*`, needed by Safari), `public/_headers`, `.node-version` |

## Rules that matter here
- **Verify in a real browser before saying "done".** Run `npm run check`, then *look at* the screenshots in
  `tools/out/` (desktop and iPhone). Passing checks don't prove it looks right. Show the user a screenshot.
- **Phone first.** The user uses an iPhone 17 Pro Max (440×956 CSS px @3x). Every UI change must work at
  375–440 px wide: no sideways scroll, touch targets ≥ 44 px, nothing hidden behind the bottom sheet.
- **UI style:** follow `DESIGN.md` and the `soft-clean-ui` skill (from the private `serboba/design-skills`
  repo — see `docs/HANDOFF.md` → "Setting up a new machine"). Tokens only, no raw hex in components
  (exception: WebGL colours in `systems.ts`).
- **Licensing:** 3D data + definitions are CC BY-SA 4.0 (Z-Anatomy/BodyParts3D/Wikipedia). Keep attribution
  in the app and README. Never copy text from NC/ND sources — paraphrase and cite.
- **Privacy promise:** the About page says no cookies/analytics/tracking. Don't add third-party requests
  (fonts are self-hosted, Draco decoder is in `public/draco/`). `npm run check` fails on third-party hosts.
- **Medical content:** anything clinical you write goes into `dental.ts` and is listed for review in
  `docs/CONTENT.md`. Mark schematic/computed things in the UI (`note: 'schematic'`, `computed: true`).
- **Disk/space:** large downloads (Blender 3.6 ≈ 1.3 GB, Z-Anatomy blend ≈ 300 MB) go to a temp/scratch dir
  and get deleted after use.
- **Untrusted .blend files:** always `blender -b --factory-startup --disable-autoexec ...` (embedded scripts off).
- **Git:** commit with clear messages; the user has asked for pushes to `main` (it deploys). Never commit
  secrets, `media/` (videos), `tools/out/`, `dist/`.

Common traps (full list in `docs/LESSONS.md`): `pkill -f <pattern>` kills your own shell; a failing `cd`
in a `&&` chain makes later relative paths hit the wrong folder; never remove React-owned DOM nodes by hand;
three.js `Material.clone()` copies clipping planes; transparent DoubleSide materials render twice
(use `forceSinglePass`); Chrome screencast ignores DPR unless launched with `--force-device-scale-factor`.

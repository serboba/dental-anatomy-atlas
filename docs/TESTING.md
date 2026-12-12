# Testing & media

## Standard check (do this before every "done")
```bash
npm run build && npm run preview:local     # terminal 1 (port 4173)
npm run check                              # terminal 2 — desktop 1440×900 + iPhone 17 Pro Max 440×956
```
`tools/check.mjs` drives the real UI in Chrome (puppeteer-core, uses the installed Chrome — no browser
download): first-visit notice → About, search "IAN" (ranking, word-start matching), select, neighbours
(≤ 3 per group), jump + Back, description sections open/close, X-ray (WebGL alive), no sideways scroll,
touch targets, no console errors / failed requests / third-party hosts. Screenshots → `tools/out/`.
**Open and look at the screenshots** — checks don't catch visual problems. Send the user one.

Extend `check.mjs` when you add a feature, rather than writing throwaway scripts.

## Chrome flags that matter
- GPU: `--use-angle=gl --enable-gpu --ignore-gpu-blocklist` → ~60 fps. Without a GPU, SwiftShader
  (`--use-angle=swiftshader --enable-unsafe-swiftshader`, `GPU=0 npm run check`) works at ~6 fps.
- Wait for the model, not a fixed time: `waitForFunction(() => canvas exists && !document.querySelector('.atlas-stage .atlas-status'))`.
  `google-chrome --screenshot --virtual-time-budget` often captures before the Draco model has loaded.
- Phone emulation: `setViewport({ width, height, deviceScaleFactor, isMobile: true, hasTouch: true })`,
  iPhone Safari UA if needed. Sizes: SE 375×667, iPhone 15 393×852 (Safari visible area ≈ 393×659),
  17 Pro Max 440×956. It is Chrome emulation, not Safari — say so when reporting.
- Use `browser.createBrowserContext()` per scenario for fresh localStorage (first-visit notice, collapsed
  neighbours state are stored there).
- Touch input: `page.touchscreen.tap/touchStart/touchMove/touchEnd`. Mouse moves in emulation trigger hover
  labels that a real phone never shows.
- New domain not resolving locally: `--host-resolver-rules=MAP odont.app <cloudflare-ip>`.

## Quick screenshots
`pipeline/shot.sh "<query>" out.png [w] [h]` against a dev server on :5199 (`npx vite --port 5199`).
Good for the surgery prototype (`?mode=procedure&step=5`, `#/surgery`), less reliable for the atlas (load timing).

## Videos (Instagram)
Recorders: `pipeline/record_story.mjs` (≈60 s, 1080×1920 layout 360×640@3) and `pipeline/record_teaser.mjs`
(30 s, iPhone 17 Pro Max 440×956@3 = 1320×2868). Both need the production preview on :4173 and
puppeteer-core. They write JPEG frames + `list.ffconcat` (real timestamps), then encode with ffmpeg
(command in each file's header). Learned the hard way:
- Screencast frames are CSS-pixel sized unless Chrome runs with `--force-device-scale-factor=3`.
- Rotate with **touch** swipes (no hover labels). Caption overlays need `pointer-events: none`
  (otherwise swipes on the bottom sheet hit the caption).
- Instagram stories: ≤ 60 s per clip; speed up with `setpts=PTS*0.8x` and cap with `-t`. Add a silent AAC
  track (`anullsrc`); music is added in Instagram. Keep captions out of the top ~12 % / bottom ~20 %.
- Frames take ~100–400 MB; write them to a temp dir and delete after encoding. Final files go to `media/`
  (git-ignored). Review by extracting stills (`ffmpeg -ss T -frames:v 1`) and tiling them with `hstack`.
- `pipeline/record_walkthrough.mjs` records the older 16:9 surgery-prototype walkthrough.

### Cinematic reels (2026-12-12)
`pipeline/cine/` renders a vertical 1080×1920 reel frame by frame on a virtual clock, with the app UI and labels
hidden: per frame it sets the surgery's visual state (`__odontSurgery.pose`) and the camera (`__odontSurgery.lookAt`),
plus an HTML caption with a soft fade behind it. Shots are data in `extraction.mjs` (step, duration, start/end
camera in the tooth's own directions, state as a function of t). `--stills` renders start/middle/end of each shot
for checking the camera; `--only=2,5` limits to shots. About 1 s per frame without a GPU (30 s reel ≈ 20 min).
Encode: `ffmpeg -framerate 30 -i <out>/frames-ext/%05d.jpg -f lavfi -i anullsrc -vf "scale=1080:1920,format=yuv420p"
-c:v libx264 -crf 18 -c:a aac -shortest media/extraction-reel.mp4`. Needs build + preview.
`rootcanal.mjs` (root canal of 36, frames in `<out>/frames-rc`) jumps the virtual clock with `clock.fastForward`
instead of `runFor`: one rendered frame per video frame and one per step change (the app's 0.9 s camera move is
finished in a single frame). That is several times faster than `runFor`, which renders every 16 ms of virtual time;
opening the page still takes ~2 min.

---
name: odont-social-video
description: Record promotional/tutorial videos of the Odont atlas for Instagram stories and reels (vertical, iPhone 17 Pro Max resolution, captions, ≤60 s or 30 s teaser) with puppeteer screencast + ffmpeg. Use when the user asks for a video, teaser, story, reel, demo or screen recording of the app.
---

# Record a social video

1. Start the production preview (`npm run build && npm run preview:local`).
2. Start from `pipeline/record_teaser.mjs` (30 s, 1320×2868) or `pipeline/record_story.mjs` (≈60 s). Copy it to
   a temp dir, `npm i puppeteer-core@23.11.1` there, edit the storyboard block (captions + actions).
3. Must-haves (all learned from bad takes):
   - Launch Chrome with `--force-device-scale-factor=3` or frames come out at CSS size (blurry).
   - Viewport = the user's phone: 440×956 @3x, `isMobile`, `hasTouch`; dismiss the first-visit notice via
     `localStorage` in `evaluateOnNewDocument`.
   - Rotate with touch swipes (mouse moves show hover labels). Captions `pointer-events: none`.
   - Show 3D moments with the sheet minimised (`peek`); open it only for search/notes.
   - Clear the search box before toggling layers; wait for sheet animations (~450 ms) before tapping.
4. Encode with real frame timings: `ffmpeg -f concat -safe 0 -i frames/list.ffconcat -f lavfi -i anullsrc
   -vf "setpts=PTS*<speed>,fps=30,format=yuv420p" -c:v libx264 -crf 19 -level 5.1 -c:a aac -t <30|59.6>`
   → `media/` (git-ignored). Delete the frames (100–400 MB).
5. Review before sending: extract ~14 stills across the timeline, tile with `hstack`, look for covered 3D,
   stray labels, wrong captions. Re-record rather than ship a flawed take.
6. Send via SendUserFile; mention length, resolution, silent (music added in Instagram), caption safe zones.

Notes: `docs/TESTING.md` → Videos.

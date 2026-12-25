# Lessons learned (read before coding)

## Shell & tooling
- `pkill -f "vite …"` / `pgrep -f` match **your own shell** (the pattern is in its command line) and kill it
  (exit 144). Use `ps aux | grep "[v]ite preview" | awk '{print $2}' | xargs -r kill`.
- In `cd X && … ; rm -rf ../thing` a failed `cd` leaves you in the repo and relative paths hit the wrong
  folder. Use absolute paths, `set -e`, or check the directory exists first. Scratch dirs can be wiped
  between sessions — re-create them.
- Long-running servers: start them as background tasks and stop them by PID/task when done.
- Large downloads: prefer HTTP range requests (`pipeline/remote_unzip.py`) over whole archives.
- Blender 2.82 has no Draco encoder; Blender 3.6 does. glTF import in Blender adds a Y-up→Z-up object
  rotation — build BVHs from world-space vertices.

## React / three.js / r3f
- Never remove React-owned DOM nodes by hand (`el.remove()`): the next render throws
  *"The node to be removed is not a child of this node"* and blanks the app. Use state. (An ErrorBoundary now
  catches crashes; don't rely on it.)
- `Material.clone()` copies `clippingPlanes` (clones the planes) — reassign the original array if planes animate.
- Transparent `DoubleSide` materials draw in two passes; with hundreds of see-through meshes (X-ray) weak GPUs
  reset the WebGL context. Use `forceSinglePass: true`; cap DPR on touch devices; handle `webglcontextlost`.
- Hidden/faded meshes never fire `pointerout` → hover labels stick. Clear hover when a mesh stops being
  clickable, on canvas `pointerleave`, and ignore `pointerType === 'touch'` hovers.
- Selected structures inside bone are invisible → draw a `depthTest: false` overlay of the same geometry.
- `three-mesh-bvh` 0.7.8 supports `{ indirect: true }` at runtime but not in its types (cast). Use indirect
  so the shared render geometry isn't re-ordered.
- r3f `onPointerMissed` also fires after an orbit drag — compare pointerdown/up positions.
- Camera framing with floating panels: `camera.setViewOffset` to centre the model in the free area, fit
  distance to the free width.

## UI / content
- Search: substring matching of short queries is wrong ("ian" ⊂ "triangle"). Match short words at word starts
  and rank (startsWith > word match > synonym > rest).
- Wiki-style definitions contain `== H2 ==`, `=== H3 ===` and headings glued to paragraph ends — normalise
  before parsing, or paragraphs become section titles.
- `localStorage` can throw (private mode): wrap in try/catch, app must work without it.
- iOS Safari: use `dvh` units (with `vh` fallback) for the bottom sheet; keep 44 px touch targets; `<select>`
  for compact pickers.
- On phones, any action that shows a 3D result must shrink the bottom sheet (picks from search, landmarks).

## Process
- The user finds real bugs on their phone. Reproduce first (scripted browser), fix the root cause, re-test
  the exact path, then tell them in plain words what was wrong.
- Verify claims about external services (licences, prices, availability) with a quick search before stating them.
- When you make a mistake (e.g. a command ran in the wrong folder), check the damage, fix it, and say so.

## Usability testing (2026-12-06)
Automated checks (`npm run check`) prove things *work*, not that a newcomer can *find and understand* them. The
user asked for "idiot tests". What worked: 2–3 background agents, each playing a persona (first-year on iPhone,
student arriving from Google on a laptop, lecturer checking trust/colour-blindness/keyboard), driving the real site
with puppeteer, looking at every screenshot, never reading the code. They found things no check did: "wisdom tooth"
search returning first molars, no share button, a guide step implying the buccal nerve supplies the molars,
landmark dots floating off the bone, a disclaimer covering the jaw. Re-test with *fresh* agents after fixing.

## Video on the site, and hidden drafts (2026-12-25)
- **Cloudflare static assets ignore `Range` requests**, and Safari/iPhone will not reliably play a video without them. Chrome
  plays it anyway, so it looks fine in every local test. `worker/films.js` answers them; `npm run check` tests it.
- **Drafts can leak through a side door**: guides were filtered in the lists and the search, but not in the details panel's
  "In a visual guide" links. Anything that lists guides must go through `isListed` (`src/atlas/store.tsx`); the check now looks.

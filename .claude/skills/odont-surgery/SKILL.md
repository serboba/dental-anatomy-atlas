---
name: odont-surgery
description: Build or change a dental/oral surgery walkthrough in the Odont atlas, or locate anatomy in the 3D model (where is X, how far from Y, which way is buccal of 38, camera framing, screenshot of a scene). Use for surgeries, procedures, animations, "show this step", or any question about positions in head.glb.
---

# Surgeries and 3D queries

Read `docs/SURGERY.md` first. Never guess coordinates: ask the model.

1. Locate: `npm run scene -- find <name|abbrev|FDI>`, `info`, `dirs <fdi>`, `near`, `dist`, `ray`, `surface`, `frame`.
2. Describe the surgery in `src/surgery/<name>.ts` (state variables, steps with requires/sets + scene picture,
   safety rules, anatomy facts) and register it in `src/surgery/index.ts`.
3. `npm run surgery -- check <id>` — structure, walkthrough, mutation test, anatomy facts, and the TLA+ check of every
   step order via the vendored statechart skill (`tools/statechart.sh`; needs Java). Fix until green; read
   `docs/surgery/<id>/chart.mmd`.
4. `npm run build && npm run preview:local`, then `npm run surgery -- shots <id>` (≥ 1200 px wide) and look at every
   picture. A single scene: `npm run scene -- shot scene.json`.
5. Clinical text goes to `docs/CONTENT.md` for review, with sources.

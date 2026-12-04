---
name: odont-model-pipeline
description: Rebuild or extend the Odont 3D head model (public/models/head.glb + head.manifest.json) from Z-Anatomy with Blender 3.6 — add structures, landmarks, derived nerves, change selection rules. Use when the user asks to add/remove anatomy (muscles, nerves, vessels, landmarks, teeth), fix model data, or regenerate definitions.
---

# Rebuild the head model

1. Read `docs/MODEL_PIPELINE.md` fully.
2. Download Blender 3.6.23 + Z-Anatomy `Startup.blend` into a temp dir (≈1.6 GB, delete afterwards).
   Run Blender **only** with `-b --factory-startup --disable-autoexec` (untrusted .blend).
3. Find exact object names first: `zanatomy_inventory.py` → TSV, grep it; for nerve/artery branches use
   `zanatomy_splines.py`. Preview rule changes with `python3 pipeline/head_selection.py inv.tsv` (no Blender).
4. Change the narrowest thing: a regex in `head_selection.py`, or a derived structure/landmark in `derived.py`
   (mark drawn nerves `schematic`, computed landmarks are flagged automatically).
5. Build: `blender … Startup.blend -P pipeline/build_head.py -- public/models`; check the printed counts.
6. New system → `src/atlas/types.ts` + `src/atlas/systems.ts`. New clinical text → `src/atlas/dental.ts` and the
   review list in `docs/CONTENT.md`.
7. Verify with the `odont-verify` skill (look at the new structure in 3D, search for it, check neighbours).
8. Keep `head.glb` small (it is ~2.3 MB; every file must stay < 25 MiB). Commit model + code together.

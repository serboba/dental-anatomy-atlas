---
name: odont-verify
description: Verify a change to the Odont dental anatomy atlas in a real browser at desktop and iPhone 17 Pro Max size before calling it done — build, serve, run tools/check.mjs, look at the screenshots, reproduce user-reported bugs with a script. Use after any UI, 3D, content or model change, when the user reports a bug ("X is broken", "crashes", "looks wrong on my phone"), or before deploying.
---

# Verify the atlas

1. Build and serve the production bundle (background task; stop it afterwards by PID — never `pkill -f`):
   `npm run build && npm run preview:local` → http://127.0.0.1:4173
2. Run `npm run check` (or `npm run check -- https://odont.app` for the live site). Expect `ALL CHECKS PASSED`.
3. **Open the screenshots** in `tools/out/` (desktop-*.png, iphone-*.png) with the Read tool and judge them:
   is the model framed, nothing covered by the bottom sheet, text readable, selection visible?
4. For a user-reported bug: first write a short puppeteer script (copy the setup from `tools/check.mjs`) that
   follows their exact steps on the iPhone viewport and prints state/errors — reproduce before fixing.
   Then fix the root cause and re-run the same script. If the scenario is generally useful, add it to
   `tools/check.mjs`.
5. Phone rules: no sideways scroll, touch targets ≥ 44 px, 3D result visible after actions (sheet shrinks),
   test 375, 393 (Safari visible height 659) and 440 px widths for layout changes.
6. Report in plain language with one screenshot; say what was emulated (Chrome, not real Safari).

Details and Chrome flags: `docs/TESTING.md`. Known traps: `docs/LESSONS.md`.

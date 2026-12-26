# Root-end surgery (apicoectomy) of an upper canine (23): what the viewer actually sees

Measured in the real app (`npm run surgery -- seen apicoectomy`, src/atlas/seen.ts): the live renderer and camera, with the
step card, labels and buttons on top. Each target is a probe (the same geometry the kit's visibility layer scores):
**seen** = share of it clearly visible (in the picture, not behind anything solid, not under the interface);
**size** = for a surface √(visible area / free screen area), for a curve its length on screen / the free diagonal.
Pass: seen ≥ 60% and size ≥ 20% (surface) or 25% (curve) for what the step operates on; seen ≥ 15% and size ≥ 8%
for 37 (to know where you are). Every target is measured in the middle of its own animation.

- ✓ step 1 "Find the root tip" (desktop): the inflamed tissue round the root tip — seen 95%, size 25%
- ✓ step 1 "Find the root tip" (desktop): the distances: what is cut off, and to the roots beside it — seen 78%, size 35%
- ✓ step 1 "Find the root tip" (desktop): orientation: 22 and 24 — seen 17%, size 49%
- ✓ step 2 "Numb the area" (desktop): syringe and needle going in — seen 91%, size 57%
- ✓ step 2 "Numb the area" (desktop): the teeth going numb (22, 24, 23) — seen 71%, size 33%
- ✓ step 2 "Numb the area" (desktop): orientation: 22 and 24 — seen 47%, size 33%
- ✓ step 3 "Cut in the firm gum" (desktop): the scalloped cut with its releases — seen 100%, size 41%
- ✓ step 3 "Cut in the firm gum" (desktop): orientation: 22 and 24 — seen 32%, size 19%
- ✓ step 4 "Raise the flap" (desktop): the raised flap and the bare bone — seen 100%, size 34%
- ✓ step 4 "Raise the flap" (desktop): orientation: 22 and 24 — seen 31%, size 14%
- ✓ step 5 "Open a window in the bone" (desktop): the window in the bone, with the inflamed tissue in it — seen 100%, size 57%
- ✓ step 5 "Open a window in the bone" (desktop): orientation: the bone round the window — seen 49%, size 79%
- ✓ step 6 "Scoop out the inflamed tissue" (desktop): the root tip standing free in the hollow — seen 99%, size 38%
- ✓ step 6 "Scoop out the inflamed tissue" (desktop): orientation: the bone round the window — seen 36%, size 96%
- ✓ step 7 "Cut off 3 mm of the root" (desktop): the cut face of the root — seen 100%, size 25%
- ✓ step 7 "Cut off 3 mm of the root" (desktop): orientation: the bone round the window — seen 55%, size 98%
- ✓ step 8 "Hollow out the canal from its end" (desktop): the ultrasonic tip in the root end — seen 100%, size 34%
- ✓ step 8 "Hollow out the canal from its end" (desktop): the hollowed-out root end — seen 100%, size 26%
- ✓ step 8 "Hollow out the canal from its end" (desktop): orientation: the bone round the window — seen 58%, size 99%
- ✓ step 9 "Seal the root end" (desktop): the micro-plugger pressing the cement in — seen 100%, size 40%
- ✓ step 9 "Seal the root end" (desktop): the sealed root end — seen 100%, size 25%
- ✓ step 9 "Seal the root end" (desktop): orientation: the bone round the window — seen 60%, size 101%
- ✓ step 10 "Close the gum" (desktop): the closed cut — seen 100%, size 52%
- ✓ step 10 "Close the gum" (desktop): orientation: 22 and 24 — seen 24%, size 19%
- ✓ step 1 "Find the root tip" (phone): the inflamed tissue round the root tip — seen 93%, size 28%
- ✓ step 1 "Find the root tip" (phone): the distances: what is cut off, and to the roots beside it — seen 87%, size 62%
- ✓ step 1 "Find the root tip" (phone): orientation: 22 and 24 — seen 16%, size 39%
- ✓ step 2 "Numb the area" (phone): syringe and needle going in — seen 90%, size 66%
- ✓ step 2 "Numb the area" (phone): the teeth going numb (22, 24, 23) — seen 75%, size 39%
- ✓ step 2 "Numb the area" (phone): orientation: 22 and 24 — seen 43%, size 37%
- ✓ step 3 "Cut in the firm gum" (phone): the scalloped cut with its releases — seen 100%, size 59%
- ✓ step 3 "Cut in the firm gum" (phone): orientation: 22 and 24 — seen 25%, size 22%
- ✓ step 4 "Raise the flap" (phone): the raised flap and the bare bone — seen 100%, size 46%
- ✓ step 4 "Raise the flap" (phone): orientation: 22 and 24 — seen 24%, size 16%
- ✓ step 5 "Open a window in the bone" (phone): the window in the bone, with the inflamed tissue in it — seen 100%, size 87%
- ✓ step 5 "Open a window in the bone" (phone): orientation: the bone round the window — seen 44%, size 90%
- ✓ step 6 "Scoop out the inflamed tissue" (phone): the root tip standing free in the hollow — seen 99%, size 42%
- ✓ step 6 "Scoop out the inflamed tissue" (phone): orientation: the bone round the window — seen 44%, size 91%
- ✓ step 7 "Cut off 3 mm of the root" (phone): the cut face of the root — seen 100%, size 37%
- ✓ step 7 "Cut off 3 mm of the root" (phone): orientation: the bone round the window — seen 44%, size 96%
- ✓ step 8 "Hollow out the canal from its end" (phone): the ultrasonic tip in the root end — seen 100%, size 39%
- ✓ step 8 "Hollow out the canal from its end" (phone): the hollowed-out root end — seen 100%, size 33%
- ✓ step 8 "Hollow out the canal from its end" (phone): orientation: the bone round the window — seen 53%, size 95%
- ✓ step 9 "Seal the root end" (phone): the micro-plugger pressing the cement in — seen 100%, size 38%
- ✓ step 9 "Seal the root end" (phone): the sealed root end — seen 100%, size 32%
- ✓ step 9 "Seal the root end" (phone): orientation: the bone round the window — seen 52%, size 92%
- ✓ step 10 "Close the gum" (phone): the closed cut — seen 100%, size 59%
- ✓ step 10 "Close the gum" (phone): orientation: 22 and 24 — seen 25%, size 22%

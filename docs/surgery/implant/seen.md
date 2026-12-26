# Dental implant in place of a lower molar (36): what the viewer actually sees

Measured in the real app (`npm run surgery -- seen implant`, src/atlas/seen.ts): the live renderer and camera, with the
step card, labels and buttons on top. Each target is a probe (the same geometry the kit's visibility layer scores):
**seen** = share of it clearly visible (in the picture, not behind anything solid, not under the interface);
**size** = for a surface √(visible area / free screen area), for a curve its length on screen / the free diagonal.
Pass: seen ≥ 60% and size ≥ 20% (surface) or 25% (curve) for what the step operates on; seen ≥ 15% and size ≥ 8%
for 37 (to know where you are). Every target is measured in the middle of its own animation.

- ✓ step 1 "Plan on the scan" (desktop): the planned implant in the ridge — seen 99%, size 38%
- ✓ step 1 "Plan on the scan" (desktop): the distances to the nerve and to the neighbours — seen 69%, size 65%
- ✓ step 1 "Plan on the scan" (desktop): orientation: 35 and 37 — seen 34%, size 65%
- ✓ step 2 "Numb the area" (desktop): syringe and needle going in — seen 100%, size 59%
- ✓ step 2 "Numb the area" (desktop): the teeth going numb (34, 35, 37) — seen 73%, size 24%
- ✓ step 2 "Numb the area" (desktop): orientation: 35 and 37 — seen 64%, size 20%
- ✓ step 3 "Cut along the ridge" (desktop): the cut along the ridge with its releases — seen 100%, size 54%
- ✓ step 3 "Cut along the ridge" (desktop): orientation: 35 and 37 — seen 31%, size 47%
- ✓ step 4 "Raise the flap" (desktop): the raised flap and the bare ridge — seen 98%, size 37%
- ✓ step 4 "Raise the flap" (desktop): orientation: 35 and 37 — seen 25%, size 46%
- ✓ step 5 "Pilot drill" (desktop): the pilot drill going into the ridge — seen 100%, size 45%
- ✓ step 5 "Pilot drill" (desktop): orientation: 35 and 37 — seen 25%, size 51%
- ✓ step 6 "Widen step by step" (desktop): the last drill widening the bed — seen 75%, size 44%
- ✓ step 6 "Widen step by step" (desktop): the finished bed — seen 99%, size 26%
- ✓ step 6 "Widen step by step" (desktop): orientation: 35 and 37 — seen 17%, size 51%
- ✓ step 7 "Screw the implant in" (desktop): the implant being screwed in (the part still above the bone) — seen 90%, size 35%
- ✓ step 7 "Screw the implant in" (desktop): orientation: 35 and 37 — seen 28%, size 53%
- ✓ step 8 "Healing cap" (desktop): the healing cap on the implant — seen 99%, size 29%
- ✓ step 8 "Healing cap" (desktop): orientation: 35 and 37 — seen 32%, size 54%
- ✓ step 9 "Close around the cap" (desktop): the closed cut round the cap — seen 100%, size 42%
- ✓ step 9 "Close around the cap" (desktop): orientation: 35 and 37 — seen 25%, size 53%
- ✓ step 10 "Crown after healing" (desktop): the crown on the implant — seen 99%, size 57%
- ✓ step 10 "Crown after healing" (desktop): orientation: 35 and 37 — seen 30%, size 49%
- ✓ step 1 "Plan on the scan" (phone): the planned implant in the ridge — seen 84%, size 38%
- ✓ step 1 "Plan on the scan" (phone): the distances to the nerve and to the neighbours — seen 73%, size 72%
- ✓ step 1 "Plan on the scan" (phone): orientation: 35 and 37 — seen 29%, size 52%
- ✓ step 2 "Numb the area" (phone): syringe and needle going in — seen 69%, size 67%
- ✓ step 2 "Numb the area" (phone): the teeth going numb (34, 35, 37) — seen 78%, size 27%
- ✓ step 2 "Numb the area" (phone): orientation: 35 and 37 — seen 77%, size 23%
- ✓ step 3 "Cut along the ridge" (phone): the cut along the ridge with its releases — seen 100%, size 65%
- ✓ step 3 "Cut along the ridge" (phone): orientation: 35 and 37 — seen 44%, size 47%
- ✓ step 4 "Raise the flap" (phone): the raised flap and the bare ridge — seen 99%, size 45%
- ✓ step 4 "Raise the flap" (phone): orientation: 35 and 37 — seen 37%, size 45%
- ✓ step 5 "Pilot drill" (phone): the pilot drill going into the ridge — seen 85%, size 57%
- ✓ step 5 "Pilot drill" (phone): orientation: 35 and 37 — seen 31%, size 51%
- ✓ step 6 "Widen step by step" (phone): the last drill widening the bed — seen 75%, size 61%
- ✓ step 6 "Widen step by step" (phone): the finished bed — seen 100%, size 33%
- ✓ step 6 "Widen step by step" (phone): orientation: 35 and 37 — seen 19%, size 47%
- ✓ step 7 "Screw the implant in" (phone): the implant being screwed in (the part still above the bone) — seen 85%, size 36%
- ✓ step 7 "Screw the implant in" (phone): orientation: 35 and 37 — seen 22%, size 44%
- ✓ step 8 "Healing cap" (phone): the healing cap on the implant — seen 98%, size 40%
- ✓ step 8 "Healing cap" (phone): orientation: 35 and 37 — seen 25%, size 49%
- ✓ step 9 "Close around the cap" (phone): the closed cut round the cap — seen 100%, size 47%
- ✓ step 9 "Close around the cap" (phone): orientation: 35 and 37 — seen 23%, size 43%
- ✓ step 10 "Crown after healing" (phone): the crown on the implant — seen 100%, size 61%
- ✓ step 10 "Crown after healing" (phone): orientation: 35 and 37 — seen 27%, size 43%

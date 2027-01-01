# Dental implant in place of a lower molar (36): what the viewer actually sees

Measured in the real app (`npm run surgery -- seen implant`, src/atlas/seen.ts): the live renderer and camera, with the
step card, labels and buttons on top. Each target is a probe (the same geometry the kit's visibility layer scores):
**seen** = share of it clearly visible (in the picture, not behind anything solid, not under the interface);
**size** = for a surface √(visible area / free screen area), for a curve its length on screen / the free diagonal.
Pass: seen ≥ 60% and size ≥ 20% (surface) or 25% (curve) for what the step operates on; seen ≥ 15% and size ≥ 8%
for 37 (to know where you are). Every target is measured in the middle of its own animation.

- ✓ step 1 "Plan on the scan" (desktop): the planned implant in the ridge — seen 96%, size 23%
- ✓ step 1 "Plan on the scan" (desktop): the distances to the nerve and to the neighbours — seen 69%, size 40%
- ✓ step 1 "Plan on the scan" (desktop): orientation: 35 and 37 — seen 58%, size 56%
- ✓ step 2 "Numb the area" (desktop): syringe and needle: nerve block — seen 76%, size 41%
- ✓ step 2 "Numb the area" (desktop): syringe and needle: cheek side — seen 100%, size 21%
- ✓ step 2 "Numb the area" (desktop): the teeth going numb (34, 35, 37) — seen 96%, size 15%
- ✓ step 2 "Numb the area" (desktop): orientation: 35 and 37 — seen 46%, size 14%
- ✓ step 3 "Cut along the ridge" (desktop): the cut along the ridge with its releases — seen 100%, size 47%
- ✓ step 3 "Cut along the ridge" (desktop): orientation: 35 and 37 — seen 26%, size 46%
- ✓ step 4 "Raise the flap" (desktop): the raised flap and the bare ridge — seen 98%, size 37%
- ✓ step 4 "Raise the flap" (desktop): orientation: 35 and 37 — seen 25%, size 46%
- ✓ step 5 "Pilot drill" (desktop): the pilot drill going into the ridge — seen 100%, size 42%
- ✓ step 5 "Pilot drill" (desktop): orientation: 35 and 37 — seen 19%, size 49%
- ✓ step 6 "Widen step by step" (desktop): the last drill widening the bed — seen 67%, size 51%
- ✓ step 6 "Widen step by step" (desktop): the finished bed — seen 100%, size 27%
- ✓ step 6 "Widen step by step" (desktop): orientation: 35 and 37 — seen 20%, size 54%
- ✓ step 7 "Screw the implant in" (desktop): the implant being screwed in (the part still above the bone) — seen 85%, size 34%
- ✓ step 7 "Screw the implant in" (desktop): orientation: 35 and 37 — seen 30%, size 52%
- ✓ step 8 "Healing cap" (desktop): the healing cap on the implant — seen 100%, size 29%
- ✓ step 8 "Healing cap" (desktop): orientation: 35 and 37 — seen 23%, size 50%
- ✓ step 9 "Close around the cap" (desktop): the closed cut round the cap — seen 99%, size 42%
- ✓ step 9 "Close around the cap" (desktop): orientation: 35 and 37 — seen 25%, size 53%
- ✓ step 10 "Crown after healing" (desktop): the crown on the implant — seen 99%, size 56%
- ✓ step 10 "Crown after healing" (desktop): orientation: 35 and 37 — seen 28%, size 54%
- ✓ step 1 "Plan on the scan" (phone): the planned implant in the ridge — seen 96%, size 39%
- ✓ step 1 "Plan on the scan" (phone): the distances to the nerve and to the neighbours — seen 61%, size 75%
- ✓ step 1 "Plan on the scan" (phone): orientation: 35 and 37 — seen 25%, size 49%
- ✓ step 2 "Numb the area" (phone): syringe and needle: nerve block — seen 64%, size 42%
- ✓ step 2 "Numb the area" (phone): syringe and needle: cheek side — seen 100%, size 21%
- ✓ step 2 "Numb the area" (phone): the teeth going numb (34, 35, 37) — seen 93%, size 16%
- ✓ step 2 "Numb the area" (phone): orientation: 35 and 37 — seen 37%, size 14%
- ✓ step 3 "Cut along the ridge" (phone): the cut along the ridge with its releases — seen 96%, size 55%
- ✓ step 3 "Cut along the ridge" (phone): orientation: 35 and 37 — seen 25%, size 40%
- ✓ step 4 "Raise the flap" (phone): the raised flap and the bare ridge — seen 93%, size 41%
- ✓ step 4 "Raise the flap" (phone): orientation: 35 and 37 — seen 25%, size 40%
- ✓ step 5 "Pilot drill" (phone): the pilot drill going into the ridge — seen 100%, size 62%
- ✓ step 5 "Pilot drill" (phone): orientation: 35 and 37 — seen 26%, size 50%
- ✓ step 6 "Widen step by step" (phone): the last drill widening the bed — seen 100%, size 48%
- ✓ step 6 "Widen step by step" (phone): the finished bed — seen 97%, size 31%
- ✓ step 6 "Widen step by step" (phone): orientation: 35 and 37 — seen 32%, size 56%
- ✓ step 7 "Screw the implant in" (phone): the implant being screwed in (the part still above the bone) — seen 77%, size 33%
- ✓ step 7 "Screw the implant in" (phone): orientation: 35 and 37 — seen 22%, size 44%
- ✓ step 8 "Healing cap" (phone): the healing cap on the implant — seen 100%, size 41%
- ✓ step 8 "Healing cap" (phone): orientation: 35 and 37 — seen 25%, size 49%
- ✓ step 9 "Close around the cap" (phone): the closed cut round the cap — seen 98%, size 47%
- ✓ step 9 "Close around the cap" (phone): orientation: 35 and 37 — seen 23%, size 43%
- ✓ step 10 "Crown after healing" (phone): the crown on the implant — seen 100%, size 61%
- ✓ step 10 "Crown after healing" (phone): orientation: 35 and 37 — seen 27%, size 43%

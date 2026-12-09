# Removing an impacted lower wisdom tooth (38): what the viewer actually sees

Measured in the real app (`npm run surgery -- seen third-molar`, src/atlas/seen.ts): the live renderer and camera, with the
step card, labels and buttons on top. Each target is a probe (the same geometry the kit's visibility layer scores):
**seen** = share of it clearly visible (in the picture, not behind anything solid, not under the interface);
**size** = for a surface √(visible area / free screen area), for a curve its length on screen / the free diagonal.
Pass: seen ≥ 60% and size ≥ 20% (surface) or 25% (curve) for what the step operates on; seen ≥ 15% and size ≥ 8%
for 37 (to know where you are). Every target is measured in the middle of its own animation.

- ✓ step 1 "Assess the tooth and the nerve" (desktop): the tooth (38) — seen 89%, size 55%
- ✓ step 1 "Assess the tooth and the nerve" (desktop): orientation: 37 — seen 65%, size 47%
- ✓ step 2 "Numb the area" (desktop): syringe and needle going in — seen 94%, size 48%
- ✓ step 2 "Numb the area" (desktop): the teeth going numb (31–37) — seen 89%, size 23%
- ✓ step 2 "Numb the area" (desktop): orientation: 37 — seen 67%, size 10%
- ✓ step 3 "Incision" (desktop): the incision being cut — seen 78%, size 53%
- ✓ step 3 "Incision" (desktop): orientation: 37 — seen 54%, size 31%
- ✓ step 4 "Raise the flap" (desktop): the flap lifting — seen 95%, size 45%
- ✓ step 4 "Raise the flap" (desktop): orientation: 37 — seen 71%, size 25%
- ✓ step 5 "Remove bone" (desktop): bone being removed over 38 — seen 61%, size 43%
- ✓ step 5 "Remove bone" (desktop): orientation: 37 — seen 35%, size 25%
- ✓ step 6 "Section the tooth" (desktop): the cut line on the tooth (where the bur works) — seen 88%, size 44%
- ✓ step 6 "Section the tooth" (desktop): orientation: 37 — seen 24%, size 35%
- ✓ step 7 "Deliver crown and roots" (desktop): the crown coming out — seen 83%, size 45%
- ✓ step 7 "Deliver crown and roots" (desktop): the roots coming out — seen 63%, size 54%
- ✓ step 7 "Deliver crown and roots" (desktop): orientation: 37 — seen 26%, size 31%
- ✓ step 8 "Clean the socket" (desktop): the empty socket — seen 73%, size 29%
- ✓ step 8 "Clean the socket" (desktop): orientation: 37 — seen 39%, size 17%
- ✓ step 9 "Close" (desktop): the flap lifting — seen 95%, size 43%
- ✓ step 9 "Close" (desktop): the sutures — seen 66%, size 35%
- ✓ step 9 "Close" (desktop): orientation: 37 — seen 54%, size 20%
- ✓ step 1 "Assess the tooth and the nerve" (phone): the tooth (38) — seen 90%, size 46%
- ✓ step 1 "Assess the tooth and the nerve" (phone): orientation: 37 — seen 40%, size 40%
- ✓ step 2 "Numb the area" (phone): syringe and needle going in — seen 81%, size 41%
- ✓ step 2 "Numb the area" (phone): the teeth going numb (31–37) — seen 93%, size 20%
- ✓ step 2 "Numb the area" (phone): orientation: 37 — seen 84%, size 9%
- ✓ step 3 "Incision" (phone): the incision being cut — seen 70%, size 45%
- ✓ step 3 "Incision" (phone): orientation: 37 — seen 68%, size 30%
- ✓ step 4 "Raise the flap" (phone): the flap lifting — seen 95%, size 39%
- ✓ step 4 "Raise the flap" (phone): orientation: 37 — seen 73%, size 21%
- ✓ step 5 "Remove bone" (phone): bone being removed over 38 — seen 76%, size 38%
- ✓ step 5 "Remove bone" (phone): orientation: 37 — seen 19%, size 20%
- ✓ step 6 "Section the tooth" (phone): the cut line on the tooth (where the bur works) — seen 86%, size 44%
- ✓ step 6 "Section the tooth" (phone): orientation: 37 — seen 23%, size 43%
- ✓ step 7 "Deliver crown and roots" (phone): the crown coming out — seen 66%, size 32%
- ✓ step 7 "Deliver crown and roots" (phone): the roots coming out — seen 92%, size 39%
- ✓ step 7 "Deliver crown and roots" (phone): orientation: 37 — seen 19%, size 25%
- ✓ step 8 "Clean the socket" (phone): the empty socket — seen 61%, size 35%
- ✓ step 8 "Clean the socket" (phone): orientation: 37 — seen 22%, size 22%
- ✓ step 9 "Close" (phone): the flap lifting — seen 93%, size 36%
- ✓ step 9 "Close" (phone): the sutures — seen 65%, size 27%
- ✓ step 9 "Close" (phone): orientation: 37 — seen 60%, size 18%

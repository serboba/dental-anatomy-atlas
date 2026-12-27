# Simple extraction of a lower premolar (35): what the viewer actually sees

Measured in the real app (`npm run surgery -- seen simple-extraction`, src/atlas/seen.ts): the live renderer and camera, with the
step card, labels and buttons on top. Each target is a probe (the same geometry the kit's visibility layer scores):
**seen** = share of it clearly visible (in the picture, not behind anything solid, not under the interface);
**size** = for a surface √(visible area / free screen area), for a curve its length on screen / the free diagonal.
Pass: seen ≥ 60% and size ≥ 20% (surface) or 25% (curve) for what the step operates on; seen ≥ 15% and size ≥ 8%
for 37 (to know where you are). Every target is measured in the middle of its own animation.

- ✓ step 1 "Assess the tooth" (desktop): the tooth (35) — seen 96%, size 38%
- ✓ step 1 "Assess the tooth" (desktop): orientation: 34 and 36 — seen 62%, size 65%
- ✓ step 2 "Numb the area" (desktop): syringe and needle going in — seen 100%, size 45%
- ✓ step 2 "Numb the area" (desktop): the teeth going numb (31–37) — seen 89%, size 22%
- ✓ step 2 "Numb the area" (desktop): orientation: 34 and 36 — seen 68%, size 13%
- ✓ step 3 "Release the gum" (desktop): the release cut (cheek side, as far as it has gone) — seen 67%, size 35%
- ✓ step 3 "Release the gum" (desktop): orientation: 34 and 36 — seen 21%, size 54%
- ✓ step 4 "Loosen the tooth" (desktop): 35 being loosened — seen 73%, size 30%
- ✓ step 4 "Loosen the tooth" (desktop): orientation: 34 and 36 — seen 51%, size 54%
- ✓ step 5 "Lift it out" (desktop): 35 coming out — seen 100%, size 36%
- ✓ step 5 "Lift it out" (desktop): orientation: 34 and 36 — seen 39%, size 42%
- ✓ step 6 "Check the root" (desktop): the root tip (complete?) — seen 99%, size 40%
- ✓ step 6 "Check the root" (desktop): orientation: 34 and 36 — seen 33%, size 55%
- ✓ step 7 "Check the socket" (desktop): the empty socket (its inside) — seen 91%, size 34%
- ✓ step 7 "Check the socket" (desktop): orientation: 34 and 36 — seen 47%, size 59%
- ✓ step 8 "Bite on gauze" (desktop): gauze on the socket — seen 98%, size 32%
- ✓ step 8 "Bite on gauze" (desktop): orientation: 34 and 36 — seen 43%, size 57%
- ✓ step 1 "Assess the tooth" (phone): the tooth (35) — seen 92%, size 39%
- ✓ step 1 "Assess the tooth" (phone): orientation: 34 and 36 — seen 86%, size 63%
- ✓ step 2 "Numb the area" (phone): syringe and needle going in — seen 100%, size 54%
- ✓ step 2 "Numb the area" (phone): the teeth going numb (31–37) — seen 67%, size 22%
- ✓ step 2 "Numb the area" (phone): orientation: 34 and 36 — seen 51%, size 12%
- ✓ step 3 "Release the gum" (phone): the release cut (cheek side, as far as it has gone) — seen 71%, size 38%
- ✓ step 3 "Release the gum" (phone): orientation: 34 and 36 — seen 21%, size 49%
- ✓ step 4 "Loosen the tooth" (phone): 35 being loosened — seen 70%, size 30%
- ✓ step 4 "Loosen the tooth" (phone): orientation: 34 and 36 — seen 72%, size 52%
- ✓ step 5 "Lift it out" (phone): 35 coming out — seen 100%, size 37%
- ✓ step 5 "Lift it out" (phone): orientation: 34 and 36 — seen 62%, size 43%
- ✓ step 6 "Check the root" (phone): the root tip (complete?) — seen 100%, size 40%
- ✓ step 6 "Check the root" (phone): orientation: 34 and 36 — seen 25%, size 52%
- ✓ step 7 "Check the socket" (phone): the empty socket (its inside) — seen 88%, size 33%
- ✓ step 7 "Check the socket" (phone): orientation: 34 and 36 — seen 72%, size 61%
- ✓ step 8 "Bite on gauze" (phone): gauze on the socket — seen 96%, size 34%
- ✓ step 8 "Bite on gauze" (phone): orientation: 34 and 36 — seen 61%, size 55%

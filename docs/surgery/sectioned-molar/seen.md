# Taking out a lower first molar by dividing its roots (36): what the viewer actually sees

Measured in the real app (`npm run surgery -- seen sectioned-molar`, src/atlas/seen.ts): the live renderer and camera, with the
step card, labels and buttons on top. Each target is a probe (the same geometry the kit's visibility layer scores):
**seen** = share of it clearly visible (in the picture, not behind anything solid, not under the interface);
**size** = for a surface √(visible area / free screen area), for a curve its length on screen / the free diagonal.
Pass: seen ≥ 60% and size ≥ 20% (surface) or 25% (curve) for what the step operates on; seen ≥ 15% and size ≥ 8%
for 37 (to know where you are). Every target is measured in the middle of its own animation.

- ✓ step 1 "Study the roots" (desktop): the tooth (36) — seen 91%, size 49%
- ✓ step 1 "Study the roots" (desktop): orientation: 35 and 37 — seen 44%, size 61%
- ✓ step 2 "Numb the area" (desktop): syringe and needle: nerve block — seen 64%, size 39%
- ✓ step 2 "Numb the area" (desktop): syringe and needle: cheek side — seen 100%, size 21%
- ✓ step 2 "Numb the area" (desktop): the teeth going numb (34, 35, 36, 37) — seen 83%, size 17%
- ✓ step 2 "Numb the area" (desktop): orientation: 35 and 37 — seen 38%, size 12%
- ✓ step 3 "Release the gum" (desktop): the release cut on the cheek side (without its two ends between the teeth) — seen 67%, size 26%
- ✓ step 3 "Release the gum" (desktop): orientation: 35 and 37 — seen 67%, size 40%
- ✓ step 4 "Cut the tooth in two" (desktop): the cut across the crown — seen 100%, size 29%
- ✓ step 4 "Cut the tooth in two" (desktop): orientation: 35 and 37 — seen 34%, size 52%
- ✓ step 5 "Split it" (desktop): the two halves moving against each other — seen 100%, size 44%
- ✓ step 5 "Split it" (desktop): orientation: 35 and 37 — seen 29%, size 50%
- ✓ step 6 "Take out the back half" (desktop): the distal half coming out — seen 100%, size 33%
- ✓ step 6 "Take out the back half" (desktop): orientation: 35 and 37 — seen 27%, size 36%
- ✓ step 7 "Take out the front half" (desktop): the mesial half coming out — seen 100%, size 33%
- ✓ step 7 "Take out the front half" (desktop): orientation: 35 and 37 — seen 30%, size 37%
- ✓ step 8 "Check both roots" (desktop): both cut faces (enamel, dentin, pulp) — seen 100%, size 43%
- ✓ step 8 "Check both roots" (desktop): both root tips (complete?) — seen 98%, size 26%
- ✓ step 8 "Check both roots" (desktop): orientation: 35 and 37 — seen 37%, size 29%
- ✓ step 9 "Look into the socket" (desktop): the empty socket (the bone between the roots) — seen 97%, size 28%
- ✓ step 9 "Look into the socket" (desktop): orientation: 35 and 37 — seen 53%, size 42%
- ✓ step 10 "Bite on gauze" (desktop): gauze on the socket — seen 100%, size 35%
- ✓ step 10 "Bite on gauze" (desktop): orientation: 35 and 37 — seen 73%, size 39%
- ✓ step 1 "Study the roots" (phone): the tooth (36) — seen 87%, size 51%
- ✓ step 1 "Study the roots" (phone): orientation: 35 and 37 — seen 68%, size 57%
- ✗ step 2 "Numb the area" (phone): syringe and needle: nerve block — seen 55%, size 42%
- ✓ step 2 "Numb the area" (phone): syringe and needle: cheek side — seen 100%, size 21%
- ✓ step 2 "Numb the area" (phone): the teeth going numb (34, 35, 36, 37) — seen 74%, size 18%
- ✓ step 2 "Numb the area" (phone): orientation: 35 and 37 — seen 34%, size 13%
- ✓ step 3 "Release the gum" (phone): the release cut on the cheek side (without its two ends between the teeth) — seen 65%, size 29%
- ✓ step 3 "Release the gum" (phone): orientation: 35 and 37 — seen 73%, size 42%
- ✓ step 4 "Cut the tooth in two" (phone): the cut across the crown — seen 100%, size 32%
- ✓ step 4 "Cut the tooth in two" (phone): orientation: 35 and 37 — seen 42%, size 47%
- ✓ step 5 "Split it" (phone): the two halves moving against each other — seen 99%, size 47%
- ✓ step 5 "Split it" (phone): orientation: 35 and 37 — seen 43%, size 47%
- ✓ step 6 "Take out the back half" (phone): the distal half coming out — seen 100%, size 36%
- ✓ step 6 "Take out the back half" (phone): orientation: 35 and 37 — seen 51%, size 36%
- ✓ step 7 "Take out the front half" (phone): the mesial half coming out — seen 99%, size 35%
- ✓ step 7 "Take out the front half" (phone): orientation: 35 and 37 — seen 51%, size 37%
- ✓ step 8 "Check both roots" (phone): both cut faces (enamel, dentin, pulp) — seen 100%, size 43%
- ✓ step 8 "Check both roots" (phone): both root tips (complete?) — seen 100%, size 27%
- ✓ step 8 "Check both roots" (phone): orientation: 35 and 37 — seen 28%, size 24%
- ✓ step 9 "Look into the socket" (phone): the empty socket (the bone between the roots) — seen 92%, size 28%
- ✓ step 9 "Look into the socket" (phone): orientation: 35 and 37 — seen 83%, size 49%
- ✓ step 10 "Bite on gauze" (phone): gauze on the socket — seen 100%, size 37%
- ✓ step 10 "Bite on gauze" (phone): orientation: 35 and 37 — seen 87%, size 42%

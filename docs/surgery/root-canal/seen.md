# Root canal treatment of a lower molar (36): what the viewer actually sees

Measured in the real app (`npm run surgery -- seen root-canal`, src/atlas/seen.ts): the live renderer and camera, with the
step card, labels and buttons on top. Each target is a probe (the same geometry the kit's visibility layer scores):
**seen** = share of it clearly visible (in the picture, not behind anything solid, not under the interface);
**size** = for a surface √(visible area / free screen area), for a curve its length on screen / the free diagonal.
Pass: seen ≥ 60% and size ≥ 20% (surface) or 25% (curve) for what the step operates on; seen ≥ 15% and size ≥ 8%
for 37 (to know where you are). Every target is measured in the middle of its own animation.

- ✓ step 1 "Assess the tooth" (desktop): the pulp of 36 — seen 88%, size 48%
- ✓ step 1 "Assess the tooth" (desktop): orientation: 37 — seen 20%, size 72%
- ✓ step 2 "Numb the tooth" (desktop): syringe and needle going in — seen 100%, size 46%
- ✓ step 2 "Numb the tooth" (desktop): the teeth going numb (31–37) — seen 72%, size 24%
- ✓ step 2 "Numb the tooth" (desktop): orientation: 37 — seen 70%, size 11%
- ✓ step 3 "Rubber dam on" (desktop): the rubber dam round 36 — seen 69%, size 61%
- ✓ step 4 "Open the pulp chamber" (desktop): the access cavity into the pulp chamber — seen 70%, size 47%
- ✓ step 5 "Measure the canals" (desktop): the files in the canals — seen 100%, size 68%
- ✓ step 6 "Clean and shape" (desktop): the canals being cleaned — seen 92%, size 50%
- ✓ step 7 "Fill the canals" (desktop): the canals filling with gutta-percha — seen 94%, size 47%
- ✓ step 8 "Seal the tooth" (desktop): the sealed access — seen 85%, size 32%
- ✓ step 8 "Seal the tooth" (desktop): orientation: 37 — seen 41%, size 50%
- ✓ step 1 "Assess the tooth" (phone): the pulp of 36 — seen 91%, size 53%
- ✓ step 1 "Assess the tooth" (phone): orientation: 37 — seen 29%, size 52%
- ✓ step 2 "Numb the tooth" (phone): syringe and needle going in — seen 100%, size 52%
- ✓ step 2 "Numb the tooth" (phone): the teeth going numb (31–37) — seen 83%, size 23%
- ✓ step 2 "Numb the tooth" (phone): orientation: 37 — seen 93%, size 12%
- ✓ step 3 "Rubber dam on" (phone): the rubber dam round 36 — seen 86%, size 64%
- ✓ step 4 "Open the pulp chamber" (phone): the access cavity into the pulp chamber — seen 69%, size 40%
- ✓ step 5 "Measure the canals" (phone): the files in the canals — seen 100%, size 77%
- ✓ step 6 "Clean and shape" (phone): the canals being cleaned — seen 99%, size 54%
- ✓ step 7 "Fill the canals" (phone): the canals filling with gutta-percha — seen 100%, size 48%
- ✓ step 8 "Seal the tooth" (phone): the sealed access — seen 75%, size 36%
- ✓ step 8 "Seal the tooth" (phone): orientation: 37 — seen 35%, size 60%

# Composite filling in a lower molar (36): what the viewer actually sees

Measured in the real app (`npm run surgery -- seen filling`, src/atlas/seen.ts): the live renderer and camera, with the
step card, labels and buttons on top. Each target is a probe (the same geometry the kit's visibility layer scores):
**seen** = share of it clearly visible (in the picture, not behind anything solid, not under the interface);
**size** = for a surface √(visible area / free screen area), for a curve its length on screen / the free diagonal.
Pass: seen ≥ 60% and size ≥ 20% (surface) or 25% (curve) for what the step operates on; seen ≥ 15% and size ≥ 8%
for 37 (to know where you are). Every target is measured in the middle of its own animation.

- ✓ step 1 "Assess the caries" (desktop): the caries in the fissures of 36 — seen 100%, size 23%
- ✓ step 1 "Assess the caries" (desktop): orientation: 37 — seen 47%, size 51%
- ✓ step 2 "Numb the tooth" (desktop): syringe and needle going in — seen 100%, size 52%
- ✓ step 2 "Numb the tooth" (desktop): the teeth going numb (31–37) — seen 84%, size 29%
- ✓ step 2 "Numb the tooth" (desktop): orientation: 37 — seen 62%, size 12%
- ✓ step 3 "Isolate the tooth" (desktop): the cotton rolls — seen 78%, size 47%
- ✓ step 3 "Isolate the tooth" (desktop): orientation: 37 — seen 58%, size 27%
- ✓ step 4 "Remove the caries" (desktop): the cavity being prepared — seen 100%, size 28%
- ✓ step 4 "Remove the caries" (desktop): orientation: 37 — seen 30%, size 49%
- ✓ step 5 "Etch and bond" (desktop): the etched cavity — seen 100%, size 26%
- ✓ step 5 "Etch and bond" (desktop): the bonded cavity — seen 100%, size 26%
- ✓ step 5 "Etch and bond" (desktop): orientation: 37 — seen 34%, size 47%
- ✓ step 6 "Fill in layers" (desktop): the composite going in — seen 100%, size 24%
- ✓ step 6 "Fill in layers" (desktop): orientation: 37 — seen 43%, size 43%
- ✓ step 7 "Check the bite and polish" (desktop): the finished filling — seen 100%, size 26%
- ✓ step 7 "Check the bite and polish" (desktop): orientation: 37 — seen 47%, size 51%
- ✓ step 1 "Assess the caries" (phone): the caries in the fissures of 36 — seen 100%, size 28%
- ✓ step 1 "Assess the caries" (phone): orientation: 37 — seen 41%, size 64%
- ✓ step 2 "Numb the tooth" (phone): syringe and needle going in — seen 100%, size 61%
- ✓ step 2 "Numb the tooth" (phone): the teeth going numb (31–37) — seen 85%, size 31%
- ✓ step 2 "Numb the tooth" (phone): orientation: 37 — seen 78%, size 15%
- ✓ step 3 "Isolate the tooth" (phone): the cotton rolls — seen 87%, size 49%
- ✓ step 3 "Isolate the tooth" (phone): orientation: 37 — seen 73%, size 27%
- ✓ step 4 "Remove the caries" (phone): the cavity being prepared — seen 100%, size 26%
- ✓ step 4 "Remove the caries" (phone): orientation: 37 — seen 39%, size 52%
- ✓ step 5 "Etch and bond" (phone): the etched cavity — seen 100%, size 28%
- ✓ step 5 "Etch and bond" (phone): the bonded cavity — seen 100%, size 28%
- ✓ step 5 "Etch and bond" (phone): orientation: 37 — seen 65%, size 65%
- ✓ step 6 "Fill in layers" (phone): the composite going in — seen 100%, size 26%
- ✓ step 6 "Fill in layers" (phone): orientation: 37 — seen 36%, size 52%
- ✓ step 7 "Check the bite and polish" (phone): the finished filling — seen 100%, size 27%
- ✓ step 7 "Check the bite and polish" (phone): orientation: 37 — seen 35%, size 52%

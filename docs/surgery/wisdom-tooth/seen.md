# Surgical removal of an impacted lower wisdom tooth (38): what the viewer actually sees

Measured in the real app (`npm run surgery -- seen wisdom-tooth`, src/atlas/seen.ts): the live renderer and camera, with the
step card, labels and buttons on top. Each target is a probe (the same geometry the kit's visibility layer scores):
**seen** = share of it clearly visible (in the picture, not behind anything solid, not under the interface);
**size** = for a surface √(visible area / free screen area), for a curve its length on screen / the free diagonal.
Pass: seen ≥ 60% and size ≥ 20% (surface) or 25% (curve) for what the step operates on; seen ≥ 15% and size ≥ 8%
for 37 (to know where you are). Every target is measured in the middle of its own animation.

- ✓ step 1 "Study the tooth and the nerve" (desktop): the impacted 38 — seen 72%, size 56%
- ✓ step 1 "Study the tooth and the nerve" (desktop): the roots, the nerve below them and the distance between — seen 80%, size 34%
- ✓ step 1 "Study the tooth and the nerve" (desktop): orientation: 37 — seen 72%, size 51%
- ✓ step 2 "Numb the area" (desktop): syringe and needle: nerve block — seen 73%, size 69%
- ✓ step 2 "Numb the area" (desktop): syringe and needle: cheek side — seen 93%, size 36%
- ✓ step 2 "Numb the area" (desktop): the teeth going numb (34, 35, 36, 37) — seen 78%, size 32%
- ✓ step 2 "Numb the area" (desktop): orientation: 37 — seen 33%, size 18%
- ✗ step 3 "Cut the gum" (desktop): the cut round 37 and back towards the cheek — seen 45%, size 48%
- ✓ step 3 "Cut the gum" (desktop): orientation: 37 — seen 67%, size 30%
- ✓ step 4 "Fold the gum back" (desktop): the raised flap and the bare bone over the tooth — seen 71%, size 54%
- ✓ step 4 "Fold the gum back" (desktop): orientation: 37 — seen 50%, size 30%
- ✓ step 5 "Uncover the crown" (desktop): the bone where the bur works — seen 85%, size 45%
- ✓ step 5 "Uncover the crown" (desktop): the uncovered crown — seen 94%, size 33%
- ✓ step 5 "Uncover the crown" (desktop): orientation: 37 — seen 51%, size 40%
- ✓ step 6 "Cut the tooth in two" (desktop): the cut between crown and roots — seen 100%, size 26%
- ✓ step 6 "Cut the tooth in two" (desktop): orientation: 37 — seen 52%, size 44%
- ✓ step 7 "Take out the crown" (desktop): the crown on its way out — seen 69%, size 44%
- ✓ step 7 "Take out the crown" (desktop): the space it leaves in front of the roots — seen 100%, size 31%
- ✓ step 7 "Take out the crown" (desktop): orientation: 37 — seen 32%, size 37%
- ✓ step 8 "Draw out the roots" (desktop): the roots on their way out — seen 99%, size 42%
- ✗ step 8 "Draw out the roots" (desktop): orientation: 37 — seen 10%, size 25%
- ✓ step 9 "Clean the socket" (desktop): the empty socket — seen 100%, size 42%
- ✓ step 9 "Clean the socket" (desktop): orientation: 37 — seen 23%, size 34%
- ✓ step 10 "Stitch the gum" (desktop): the closed cut — seen 95%, size 40%
- ✓ step 10 "Stitch the gum" (desktop): orientation: 37 — seen 42%, size 39%
- ✓ step 1 "Study the tooth and the nerve" (phone): the impacted 38 — seen 87%, size 54%
- ✓ step 1 "Study the tooth and the nerve" (phone): the roots, the nerve below them and the distance between — seen 90%, size 34%
- ✓ step 1 "Study the tooth and the nerve" (phone): orientation: 37 — seen 23%, size 34%
- ✗ step 2 "Numb the area" (phone): syringe and needle: nerve block — seen 59%, size 57%
- ✗ step 2 "Numb the area" (phone): syringe and needle: cheek side — seen 53%, size 28%
- ✗ step 2 "Numb the area" (phone): the teeth going numb (34, 35, 36, 37) — seen 49%, size 19%
- ✓ step 2 "Numb the area" (phone): orientation: 37 — seen 21%, size 10%
- ✗ step 3 "Cut the gum" (phone): the cut round 37 and back towards the cheek — seen 41%, size 53%
- ✓ step 3 "Cut the gum" (phone): orientation: 37 — seen 62%, size 32%
- ✓ step 4 "Fold the gum back" (phone): the raised flap and the bare bone over the tooth — seen 77%, size 59%
- ✗ step 4 "Fold the gum back" (phone): orientation: 37 — seen 11%, size 16%
- ✓ step 5 "Uncover the crown" (phone): the bone where the bur works — seen 100%, size 53%
- ✓ step 5 "Uncover the crown" (phone): the uncovered crown — seen 96%, size 36%
- ✓ step 5 "Uncover the crown" (phone): orientation: 37 — seen 24%, size 30%
- ✓ step 6 "Cut the tooth in two" (phone): the cut between crown and roots — seen 100%, size 28%
- ✓ step 6 "Cut the tooth in two" (phone): orientation: 37 — seen 22%, size 33%
- ✓ step 7 "Take out the crown" (phone): the crown on its way out — seen 87%, size 47%
- ✓ step 7 "Take out the crown" (phone): the space it leaves in front of the roots — seen 100%, size 35%
- ✓ step 7 "Take out the crown" (phone): orientation: 37 — seen 22%, size 33%
- ✓ step 8 "Draw out the roots" (phone): the roots on their way out — seen 95%, size 35%
- ✓ step 8 "Draw out the roots" (phone): orientation: 37 — seen 21%, size 27%
- ✓ step 9 "Clean the socket" (phone): the empty socket — seen 91%, size 42%
- ✓ step 9 "Clean the socket" (phone): orientation: 37 — seen 20%, size 30%
- ✓ step 10 "Stitch the gum" (phone): the closed cut — seen 88%, size 39%
- ✓ step 10 "Stitch the gum" (phone): orientation: 37 — seen 42%, size 38%

# Caldwell-Luc: root tip out of the maxillary sinus: what the viewer actually sees

Measured in the real app (`npm run surgery -- seen caldwell-luc`, src/atlas/seen.ts): the live renderer and camera, with the
step card, labels and buttons on top. Each target is a probe (the same geometry the kit's visibility layer scores):
**seen** = share of it clearly visible (in the picture, not behind anything solid, not under the interface);
**size** = for a surface √(visible area / free screen area), for a curve its length on screen / the free diagonal.
Pass: seen ≥ 60% and size ≥ 20% (surface) or 25% (curve) for what the step operates on; seen ≥ 15% and size ≥ 8%
for 37 (to know where you are). Every target is measured in the middle of its own animation.

- ✓ step 1 "Locate the root tip" (desktop): the sinus with the root tip of 26 on its floor — seen 88%, size 70%
- ✓ step 1 "Locate the root tip" (desktop): orientation: 25 — seen 35%, size 19%
- ✓ step 2 "Anaesthesia" (desktop): syringe and needle: infra-orbital block — seen 95%, size 55%
- ✓ step 2 "Anaesthesia" (desktop): syringe and needle: posterior superior alveolar block — seen 100%, size 38%
- ✓ step 2 "Anaesthesia" (desktop): the upper left teeth going numb (23, 24, 25, cheek side) — seen 65%, size 24%
- ✓ step 2 "Anaesthesia" (desktop): orientation: 23 — seen 63%, size 16%
- ✓ step 3 "Incision in the vestibule" (desktop): the incision in the vestibule — seen 93%, size 56%
- ✓ step 3 "Incision in the vestibule" (desktop): orientation: 23 — seen 32%, size 17%
- ✓ step 4 "Raise the flap" (desktop): the raised flap and the canine fossa under it — seen 82%, size 26%
- ✓ step 4 "Raise the flap" (desktop): orientation: 25 — seen 40%, size 12%
- ✓ step 5 "Bony window" (desktop): the bony window into the sinus — seen 80%, size 44%
- ✓ step 5 "Bony window" (desktop): orientation: the canine fossa round the window — seen 28%, size 52%
- ✓ step 6 "Retrieve the root tip" (desktop): the root tip coming out through the window — seen 78%, size 57%
- ✓ step 6 "Retrieve the root tip" (desktop): orientation: the canine fossa round the window — seen 23%, size 49%
- ✓ step 7 "Close" (desktop): the sutures along the incision — seen 88%, size 66%
- ✓ step 7 "Close" (desktop): orientation: 23 — seen 31%, size 16%
- ✓ step 1 "Locate the root tip" (phone): the sinus with the root tip of 26 on its floor — seen 93%, size 73%
- ✓ step 1 "Locate the root tip" (phone): orientation: 25 — seen 41%, size 21%
- ✓ step 2 "Anaesthesia" (phone): syringe and needle: infra-orbital block — seen 94%, size 61%
- ✓ step 2 "Anaesthesia" (phone): syringe and needle: posterior superior alveolar block — seen 100%, size 43%
- ✓ step 2 "Anaesthesia" (phone): the upper left teeth going numb (23, 24, 25, cheek side) — seen 66%, size 26%
- ✓ step 2 "Anaesthesia" (phone): orientation: 23 — seen 63%, size 17%
- ✓ step 3 "Incision in the vestibule" (phone): the incision in the vestibule — seen 100%, size 56%
- ✓ step 3 "Incision in the vestibule" (phone): orientation: 23 — seen 42%, size 18%
- ✓ step 4 "Raise the flap" (phone): the raised flap and the canine fossa under it — seen 87%, size 40%
- ✓ step 4 "Raise the flap" (phone): orientation: 25 — seen 26%, size 17%
- ✓ step 5 "Bony window" (phone): the bony window into the sinus — seen 97%, size 56%
- ✓ step 5 "Bony window" (phone): orientation: the canine fossa round the window — seen 42%, size 60%
- ✓ step 6 "Retrieve the root tip" (phone): the root tip coming out through the window — seen 81%, size 41%
- ✓ step 6 "Retrieve the root tip" (phone): orientation: the canine fossa round the window — seen 31%, size 52%
- ✓ step 7 "Close" (phone): the sutures along the incision — seen 100%, size 60%
- ✓ step 7 "Close" (phone): orientation: 23 — seen 41%, size 18%

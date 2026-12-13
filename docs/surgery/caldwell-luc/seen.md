# Caldwell-Luc: root tip out of the maxillary sinus: what the viewer actually sees

Measured in the real app (`npm run surgery -- seen caldwell-luc`, src/atlas/seen.ts): the live renderer and camera, with the
step card, labels and buttons on top. Each target is a probe (the same geometry the kit's visibility layer scores):
**seen** = share of it clearly visible (in the picture, not behind anything solid, not under the interface);
**size** = for a surface √(visible area / free screen area), for a curve its length on screen / the free diagonal.
Pass: seen ≥ 60% and size ≥ 20% (surface) or 25% (curve) for what the step operates on; seen ≥ 15% and size ≥ 8%
for 37 (to know where you are). Every target is measured in the middle of its own animation.

- ✓ step 1 "Locate the root tip" (desktop): the sinus with the root tip of 26 on its floor — seen 88%, size 70%
- ✓ step 1 "Locate the root tip" (desktop): orientation: 25 — seen 35%, size 19%
- ✓ step 2 "Anaesthesia" (desktop): syringe and needle: infra-orbital block — seen 98%, size 52%
- ✓ step 2 "Anaesthesia" (desktop): syringe and needle: posterior superior alveolar block — seen 93%, size 36%
- ✓ step 2 "Anaesthesia" (desktop): the upper left teeth going numb (23, 24, 25, cheek side) — seen 65%, size 23%
- ✓ step 2 "Anaesthesia" (desktop): orientation: 23 — seen 62%, size 15%
- ✓ step 3 "Incision in the vestibule" (desktop): the incision in the vestibule — seen 86%, size 63%
- ✓ step 3 "Incision in the vestibule" (desktop): orientation: 23 — seen 37%, size 16%
- ✓ step 4 "Raise the flap" (desktop): the raised flap and the canine fossa under it — seen 72%, size 46%
- ✓ step 4 "Raise the flap" (desktop): orientation: 25 — seen 26%, size 12%
- ✓ step 5 "Bony window" (desktop): the bony window into the sinus — seen 68%, size 68%
- ✓ step 5 "Bony window" (desktop): orientation: the canine fossa round the window — seen 20%, size 57%
- ✓ step 6 "Retrieve the root tip" (desktop): the root tip coming out through the window — seen 69%, size 37%
- ✓ step 6 "Retrieve the root tip" (desktop): orientation: the canine fossa round the window — seen 63%, size 42%
- ✓ step 7 "Close" (desktop): the sutures along the incision — seen 91%, size 63%
- ✓ step 7 "Close" (desktop): orientation: 23 — seen 32%, size 19%
- ✓ step 1 "Locate the root tip" (phone): the sinus with the root tip of 26 on its floor — seen 91%, size 60%
- ✓ step 1 "Locate the root tip" (phone): orientation: 25 — seen 83%, size 24%
- ✓ step 2 "Anaesthesia" (phone): syringe and needle: infra-orbital block — seen 76%, size 41%
- ✓ step 2 "Anaesthesia" (phone): syringe and needle: posterior superior alveolar block — seen 100%, size 33%
- ✓ step 2 "Anaesthesia" (phone): the upper left teeth going numb (23, 24, 25, cheek side) — seen 67%, size 22%
- ✓ step 2 "Anaesthesia" (phone): orientation: 23 — seen 65%, size 14%
- ✓ step 3 "Incision in the vestibule" (phone): the incision in the vestibule — seen 100%, size 45%
- ✓ step 3 "Incision in the vestibule" (phone): orientation: 23 — seen 55%, size 18%
- ✓ step 4 "Raise the flap" (phone): the raised flap and the canine fossa under it — seen 81%, size 37%
- ✓ step 4 "Raise the flap" (phone): orientation: 25 — seen 30%, size 13%
- ✓ step 5 "Bony window" (phone): the bony window into the sinus — seen 88%, size 45%
- ✓ step 5 "Bony window" (phone): orientation: the canine fossa round the window — seen 55%, size 67%
- ✓ step 6 "Retrieve the root tip" (phone): the root tip coming out through the window — seen 66%, size 58%
- ✓ step 6 "Retrieve the root tip" (phone): orientation: the canine fossa round the window — seen 38%, size 64%
- ✓ step 7 "Close" (phone): the sutures along the incision — seen 100%, size 55%
- ✓ step 7 "Close" (phone): orientation: 23 — seen 50%, size 17%

# Sinus lift with an implant (26): what the viewer actually sees

Measured in the real app (`npm run surgery -- seen sinus-lift`, src/atlas/seen.ts): the live renderer and camera, with the
step card, labels and buttons on top. Each target is a probe (the same geometry the kit's visibility layer scores):
**seen** = share of it clearly visible (in the picture, not behind anything solid, not under the interface);
**size** = for a surface √(visible area / free screen area), for a curve its length on screen / the free diagonal.
Pass: seen ≥ 60% and size ≥ 20% (surface) or 25% (curve) for what the step operates on; seen ≥ 15% and size ≥ 8%
for 37 (to know where you are). Every target is measured in the middle of its own animation.

- ✓ step 1 "Plan on the scan" (desktop): the planned implant between ridge and sinus — seen 97%, size 28%
- ✓ step 1 "Plan on the scan" (desktop): orientation: the crowns of 25 and 27 — seen 20%, size 32%
- ✓ step 2 "Numb the area" (desktop): syringe and needle: behind the molars — seen 67%, size 18%
- ✓ step 2 "Numb the area" (desktop): syringe and needle: cheek side — seen 100%, size 20%
- ✓ step 2 "Numb the area" (desktop): syringe and needle: palate — seen 68%, size 23%
- ✓ step 2 "Numb the area" (desktop): the teeth going numb (24, 25, 27) — seen 96%, size 26%
- ✓ step 2 "Numb the area" (desktop): orientation: the crowns of 25 and 27 — seen 95%, size 22%
- ✓ step 3 "Raise the flap" (desktop): the cut along the ridge with its releases — seen 85%, size 54%
- ✓ step 3 "Raise the flap" (desktop): the raised flap and the bare cheek wall — seen 81%, size 49%
- ✓ step 3 "Raise the flap" (desktop): orientation: the crowns of 25 and 27 — seen 24%, size 23%
- ✓ step 4 "Open the window" (desktop): the window in the cheek wall — seen 100%, size 28%
- ✓ step 4 "Open the window" (desktop): the lining showing in the window — seen 100%, size 25%
- ✓ step 4 "Open the window" (desktop): orientation: the crowns of 25 and 27 — seen 15%, size 37%
- ✓ step 5 "Lift the lining" (desktop): the space under the raised lining, in the window — seen 100%, size 25%
- ✓ step 5 "Lift the lining" (desktop): orientation: the crowns of 25 and 27 — seen 15%, size 37%
- ✓ step 6 "Drill the bed" (desktop): the pilot drill going into the ridge — seen 100%, size 56%
- ✓ step 6 "Drill the bed" (desktop): the last drill widening the bed — seen 92%, size 52%
- ✓ step 6 "Drill the bed" (desktop): orientation: the crowns of 25 and 27 — seen 43%, size 56%
- ✓ step 7 "Fill the inner side" (desktop): the graft in the window — seen 100%, size 25%
- ✓ step 7 "Fill the inner side" (desktop): orientation: the crowns of 25 and 27 — seen 15%, size 37%
- ✓ step 8 "Place the implant" (desktop): the implant being screwed in (the part still outside the bone) — seen 76%, size 29%
- ✓ step 8 "Place the implant" (desktop): orientation: the crowns of 25 and 27 — seen 65%, size 62%
- ✓ step 9 "Fill up and cover" (desktop): the graft in the window — seen 100%, size 25%
- ✓ step 9 "Fill up and cover" (desktop): the membrane over the window — seen 95%, size 34%
- ✓ step 9 "Fill up and cover" (desktop): orientation: the crowns of 25 and 27 — seen 15%, size 37%
- ✓ step 10 "Close the flap" (desktop): the closed cut — seen 99%, size 67%
- ✓ step 10 "Close the flap" (desktop): orientation: the crowns of 25 and 27 — seen 31%, size 29%
- ✓ step 11 "Six months later" (desktop): implant and new bone, seen through the healed gum — seen 100%, size 28%
- ✓ step 11 "Six months later" (desktop): orientation: the crowns of 25 and 27 — seen 20%, size 32%
- ✓ step 1 "Plan on the scan" (phone): the planned implant between ridge and sinus — seen 96%, size 37%
- ✓ step 1 "Plan on the scan" (phone): orientation: the crowns of 25 and 27 — seen 17%, size 22%
- ✗ step 2 "Numb the area" (phone): syringe and needle: behind the molars — seen 41%, size 22%
- ✓ step 2 "Numb the area" (phone): syringe and needle: cheek side — seen 100%, size 21%
- ✓ step 2 "Numb the area" (phone): syringe and needle: palate — seen 69%, size 29%
- ✓ step 2 "Numb the area" (phone): the teeth going numb (24, 25, 27) — seen 100%, size 30%
- ✓ step 2 "Numb the area" (phone): orientation: the crowns of 25 and 27 — seen 100%, size 24%
- ✓ step 3 "Raise the flap" (phone): the cut along the ridge with its releases — seen 82%, size 67%
- ✓ step 3 "Raise the flap" (phone): the raised flap and the bare cheek wall — seen 94%, size 52%
- ✓ step 3 "Raise the flap" (phone): orientation: the crowns of 25 and 27 — seen 40%, size 24%
- ✓ step 4 "Open the window" (phone): the window in the cheek wall — seen 100%, size 32%
- ✓ step 4 "Open the window" (phone): the lining showing in the window — seen 100%, size 29%
- ✓ step 4 "Open the window" (phone): orientation: the crowns of 25 and 27 — seen 18%, size 27%
- ✓ step 5 "Lift the lining" (phone): the space under the raised lining, in the window — seen 100%, size 29%
- ✓ step 5 "Lift the lining" (phone): orientation: the crowns of 25 and 27 — seen 18%, size 27%
- ✓ step 6 "Drill the bed" (phone): the pilot drill going into the ridge — seen 92%, size 67%
- ✓ step 6 "Drill the bed" (phone): the last drill widening the bed — seen 92%, size 70%
- ✓ step 6 "Drill the bed" (phone): orientation: the crowns of 25 and 27 — seen 26%, size 41%
- ✓ step 7 "Fill the inner side" (phone): the graft in the window — seen 100%, size 29%
- ✓ step 7 "Fill the inner side" (phone): orientation: the crowns of 25 and 27 — seen 18%, size 27%
- ✓ step 8 "Place the implant" (phone): the implant being screwed in (the part still outside the bone) — seen 95%, size 47%
- ✓ step 8 "Place the implant" (phone): orientation: the crowns of 25 and 27 — seen 25%, size 39%
- ✓ step 9 "Fill up and cover" (phone): the graft in the window — seen 100%, size 29%
- ✓ step 9 "Fill up and cover" (phone): the membrane over the window — seen 92%, size 39%
- ✓ step 9 "Fill up and cover" (phone): orientation: the crowns of 25 and 27 — seen 18%, size 27%
- ✓ step 10 "Close the flap" (phone): the closed cut — seen 97%, size 73%
- ✓ step 10 "Close the flap" (phone): orientation: the crowns of 25 and 27 — seen 68%, size 32%
- ✓ step 11 "Six months later" (phone): implant and new bone, seen through the healed gum — seen 100%, size 38%
- ✓ step 11 "Six months later" (phone): orientation: the crowns of 25 and 27 — seen 17%, size 22%

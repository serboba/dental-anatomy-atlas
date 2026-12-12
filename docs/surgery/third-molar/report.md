# ThirdMolar

TLC reached 10 states and 11 steps. The chart draws 10 states and 10 arrows.
The view hides 1 steps, so the chart does not draw them.

## Rules that hold
TypeOK, NoTreatmentWithoutPlan, NoCutWithoutAnaesthesia, NoBoneWorkWithoutFlap, NoToothWorkWithoutAccess, NoClosingOverAnUncleanedSocket, NoDeadlock

## 3D checks (field, mechanics, visibility)

From `npm run surgery -- kit third-molar`: the gum is a discrete mesh owned tooth by tooth, every movement is collision-checked, every step is checked for visibility on desktop and phone.

### region

- ✓ soft tissue only on the outer bone surface: 10527 inner bone vertices left bare
- ✓ flap: 2051 tissue triangles, all 38's own gum or the cheek-side gum of 37
- ✓ sulcular incision along the gum margin of 37: 6.29 mm
- ✓ 37's gum never cut across (only along its margin): 0 mm crossed
- ✓ incision: distal cut + margin cut, joined or with a narrow papilla between them (1 pieces): 0 mm gap
- ✓ incision length (smoothed): 36.01 mm
- ✓ incision vertices in another tooth's gum (other than a permitted margin): 0
- ✓ incision ↔ gum of 36 (along the gum): 18.15 mm
- ✓ flap edge never runs into a crown or the edge of the field: 0 edges
- ✓ flap keeps a base in the vestibule: 160 edges
- ✓ incision never on the tongue side: 0 points
- ✓ bone window: 138 triangles (10 mm² approx.)
- ✓ lingual plate kept (window vertices facing the tongue): 0
- ✓ bone removed only where the raised flap exposes it
- ✓ bone window clear of the flap base (≥ 3 mm from where the flap stays attached): 88.89 % of the window

### anatomy

- ✓ incision ↔ lingual nerve: 5.63 mm
- ✓ bone window ↔ inferior alveolar nerve: 4.2 mm
- ✓ bone window ↔ lingual nerve: 11.87 mm
- ✓ needle tip ↔ inferior alveolar nerve (1–3 mm: close, not in it): 1.46 mm
- ✓ needle tip ↔ lingual nerve: 6.33 mm

### mechanics

- ✓ crown leaves through the bone window (least bone of 1079 paths): 38 bone triangles it needs removed
- ✓ roots leave once the crown is out: 7 more bone triangles
- ✓ the whole tooth through the same window: blocked on every path → it must be sectioned: 0
- ✓ needle reaches the pterygomandibular space without touching bone or teeth (25 mm inserted)
- ✓ bone removal is needed: the crown is held by bone — even the best of 1079 ways out crosses 38 bone triangles
- ✓ flap reflected 180° about its base (searched: lifted off the bone window, entering nothing, lying closest to the jaw — 2.7 mm out): 180 °
- ✓ raised flap passes through nothing (bone, 16 lower teeth): 0
- ✓ raised flap lifted ≥ 4 mm off the bone window (the part clear of its base): 100 % of the window open
- ✗ raised flap: most any of its edges is stretched (folding a sheet about a CURVED base must stretch or crumple it; the turn about one axis stretches it — ≤ 30 % would be untorn): 2630.13 %

### visibility

- ✓ step 1 "Assess the tooth and the nerve" (desktop): camera stands outside bone and teeth (≥ 3 mm)
- ✓ step 1 "Assess the tooth and the nerve" (desktop): the tooth (38) — seen 100%, size 77%: 1.67 score (need ≥ 1: seen ≥ 60%, size ≥ 20% √area)
- ✓ step 1 "Assess the tooth and the nerve" (desktop): orientation: 37 — seen 72%, size 49%: 4.81 score (need ≥ 1: seen ≥ 15%, size ≥ 8% √area)
- ✓ step 1 "Assess the tooth and the nerve" (phone): camera stands outside bone and teeth (≥ 3 mm)
- ✓ step 1 "Assess the tooth and the nerve" (phone): the tooth (38) — seen 100%, size 82%: 1.67 score (need ≥ 1: seen ≥ 60%, size ≥ 20% √area)
- ✓ step 1 "Assess the tooth and the nerve" (phone): orientation: 37 — seen 55%, size 51%: 3.65 score (need ≥ 1: seen ≥ 15%, size ≥ 8% √area)
- ✓ step 2 "Numb the area" (desktop): camera stands outside bone and teeth (≥ 3 mm)
- ✓ step 2 "Numb the area" (desktop): syringe and needle going in — seen 100%, size 48%: 1.67 score (need ≥ 1: seen ≥ 60%, size ≥ 25% length)
- ✓ step 2 "Numb the area" (desktop): the teeth going numb (31–37) — seen 100%, size 28%: 1.39 score (need ≥ 1: seen ≥ 60%, size ≥ 20% √area)
- ✓ step 2 "Numb the area" (desktop): orientation: 37 — seen 95%, size 12%: 1.56 score (need ≥ 1: seen ≥ 15%, size ≥ 8% √area)
- ✓ step 2 "Numb the area" (phone): camera stands outside bone and teeth (≥ 3 mm)
- ✓ step 2 "Numb the area" (phone): syringe and needle going in — seen 100%, size 52%: 1.67 score (need ≥ 1: seen ≥ 60%, size ≥ 25% length)
- ✓ step 2 "Numb the area" (phone): the teeth going numb (31–37) — seen 100%, size 29%: 1.46 score (need ≥ 1: seen ≥ 60%, size ≥ 20% √area)
- ✓ step 2 "Numb the area" (phone): orientation: 37 — seen 94%, size 13%: 1.68 score (need ≥ 1: seen ≥ 15%, size ≥ 8% √area)
- ✓ step 3 "Incision" (desktop): camera stands outside bone and teeth (≥ 3 mm)
- ✓ step 3 "Incision" (desktop): the incision being cut — seen 100%, size 52%: 1.67 score (need ≥ 1: seen ≥ 60%, size ≥ 25% length)
- ✓ step 3 "Incision" (desktop): orientation: 37 — seen 56%, size 30%: 3.7 score (need ≥ 1: seen ≥ 15%, size ≥ 8% √area)
- ✓ step 3 "Incision" (phone): camera stands outside bone and teeth (≥ 3 mm)
- ✓ step 3 "Incision" (phone): the incision being cut — seen 87%, size 52%: 1.45 score (need ≥ 1: seen ≥ 60%, size ≥ 25% length)
- ✓ step 3 "Incision" (phone): orientation: 37 — seen 58%, size 35%: 3.89 score (need ≥ 1: seen ≥ 15%, size ≥ 8% √area)
- ✓ step 4 "Raise the flap" (desktop): camera stands outside bone and teeth (≥ 3 mm)
- ✓ step 4 "Raise the flap" (desktop): the flap lifting — seen 100%, size 46%: 1.66 score (need ≥ 1: seen ≥ 60%, size ≥ 20% √area)
- ✓ step 4 "Raise the flap" (desktop): orientation: 37 — seen 72%, size 25%: 3.09 score (need ≥ 1: seen ≥ 15%, size ≥ 8% √area)
- ✓ step 4 "Raise the flap" (phone): camera stands outside bone and teeth (≥ 3 mm)
- ✓ step 4 "Raise the flap" (phone): the flap lifting — seen 99%, size 48%: 1.65 score (need ≥ 1: seen ≥ 60%, size ≥ 20% √area)
- ✓ step 4 "Raise the flap" (phone): orientation: 37 — seen 71%, size 26%: 3.26 score (need ≥ 1: seen ≥ 15%, size ≥ 8% √area)
- ✓ step 5 "Remove bone" (desktop): camera stands outside bone and teeth (≥ 3 mm)
- ✓ step 5 "Remove bone" (desktop): bone being removed over 38 — seen 74%, size 44%: 1.23 score (need ≥ 1: seen ≥ 60%, size ≥ 20% √area)
- ✓ step 5 "Remove bone" (desktop): orientation: 37 — seen 19%, size 18%: 1.3 score (need ≥ 1: seen ≥ 15%, size ≥ 8% √area)
- ✓ step 5 "Remove bone" (phone): camera stands outside bone and teeth (≥ 3 mm)
- ✓ step 5 "Remove bone" (phone): bone being removed over 38 — seen 78%, size 48%: 1.31 score (need ≥ 1: seen ≥ 60%, size ≥ 20% √area)
- ✓ step 5 "Remove bone" (phone): orientation: 37 — seen 21%, size 23%: 1.4 score (need ≥ 1: seen ≥ 15%, size ≥ 8% √area)
- ✓ step 6 "Section the tooth" (desktop): camera stands outside bone and teeth (≥ 3 mm)
- ✓ step 6 "Section the tooth" (desktop): the cut line on the tooth (where the bur works) — seen 97%, size 49%: 1.62 score (need ≥ 1: seen ≥ 60%, size ≥ 25% length)
- ✓ step 6 "Section the tooth" (desktop): orientation: 37 — seen 31%, size 41%: 2.06 score (need ≥ 1: seen ≥ 15%, size ≥ 8% √area)
- ✓ step 6 "Section the tooth" (phone): camera stands outside bone and teeth (≥ 3 mm)
- ✓ step 6 "Section the tooth" (phone): the cut line on the tooth (where the bur works) — seen 91%, size 53%: 1.52 score (need ≥ 1: seen ≥ 60%, size ≥ 25% length)
- ✓ step 6 "Section the tooth" (phone): orientation: 37 — seen 26%, size 52%: 1.76 score (need ≥ 1: seen ≥ 15%, size ≥ 8% √area)
- ✓ step 7 "Deliver crown and roots" (desktop): camera stands outside bone and teeth (≥ 3 mm)
- ✓ step 7 "Deliver crown and roots" (desktop): the crown coming out — seen 87%, size 43%: 1.46 score (need ≥ 1: seen ≥ 60%, size ≥ 20% √area)
- ✓ step 7 "Deliver crown and roots" (desktop): the roots coming out — seen 99%, size 52%: 1.65 score (need ≥ 1: seen ≥ 60%, size ≥ 20% √area)
- ✓ step 7 "Deliver crown and roots" (desktop): orientation: 37 — seen 26%, size 29%: 1.71 score (need ≥ 1: seen ≥ 15%, size ≥ 8% √area)
- ✓ step 7 "Deliver crown and roots" (phone): camera stands outside bone and teeth (≥ 3 mm)
- ✓ step 7 "Deliver crown and roots" (phone): the crown coming out — seen 77%, size 40%: 1.28 score (need ≥ 1: seen ≥ 60%, size ≥ 20% √area)
- ✓ step 7 "Deliver crown and roots" (phone): the roots coming out — seen 100%, size 50%: 1.67 score (need ≥ 1: seen ≥ 60%, size ≥ 20% √area)
- ✓ step 7 "Deliver crown and roots" (phone): orientation: 37 — seen 18%, size 29%: 1.22 score (need ≥ 1: seen ≥ 15%, size ≥ 8% √area)
- ✓ step 8 "Clean the socket" (desktop): camera stands outside bone and teeth (≥ 3 mm)
- ✓ step 8 "Clean the socket" (desktop): the empty socket — seen 75%, size 47%: 1.25 score (need ≥ 1: seen ≥ 60%, size ≥ 20% √area)
- ✓ step 8 "Clean the socket" (desktop): orientation: 37 — seen 20%, size 19%: 1.34 score (need ≥ 1: seen ≥ 15%, size ≥ 8% √area)
- ✓ step 8 "Clean the socket" (phone): camera stands outside bone and teeth (≥ 3 mm)
- ✓ step 8 "Clean the socket" (phone): the empty socket — seen 80%, size 48%: 1.33 score (need ≥ 1: seen ≥ 60%, size ≥ 20% √area)
- ✓ step 8 "Clean the socket" (phone): orientation: 37 — seen 25%, size 25%: 1.67 score (need ≥ 1: seen ≥ 15%, size ≥ 8% √area)
- ✓ step 9 "Close" (desktop): camera stands outside bone and teeth (≥ 3 mm)
- ✓ step 9 "Close" (desktop): the flap lifting — seen 100%, size 42%: 1.66 score (need ≥ 1: seen ≥ 60%, size ≥ 20% √area)
- ✓ step 9 "Close" (desktop): the sutures — seen 81%, size 34%: 1.35 score (need ≥ 1: seen ≥ 60%, size ≥ 25% length)
- ✓ step 9 "Close" (desktop): orientation: 37 — seen 58%, size 20%: 2.46 score (need ≥ 1: seen ≥ 15%, size ≥ 8% √area)
- ✓ step 9 "Close" (phone): camera stands outside bone and teeth (≥ 3 mm)
- ✓ step 9 "Close" (phone): the flap lifting — seen 97%, size 37%: 1.62 score (need ≥ 1: seen ≥ 60%, size ≥ 20% √area)
- ✓ step 9 "Close" (phone): the sutures — seen 81%, size 36%: 1.35 score (need ≥ 1: seen ≥ 60%, size ≥ 25% length)
- ✓ step 9 "Close" (phone): orientation: 37 — seen 72%, size 25%: 3.18 score (need ≥ 1: seen ≥ 15%, size ≥ 8% √area)

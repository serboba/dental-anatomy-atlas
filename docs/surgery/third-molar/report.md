# ThirdMolar

TLC reached 10 states and 11 steps. The chart draws 10 states and 10 arrows.
The view hides 1 steps, so the chart does not draw them.

## Rules that hold
TypeOK, NoTreatmentWithoutPlan, NoCutWithoutAnaesthesia, NoBoneWorkWithoutFlap, NoToothWorkWithoutAccess, NoClosingOverAnUncleanedSocket, NoDeadlock

## 3D checks (field, mechanics, visibility)

From `npm run surgery -- kit third-molar`: the gum is a discrete mesh owned tooth by tooth, every movement is collision-checked, every step is checked for visibility on desktop and phone.

### region

- ✓ soft tissue only on the outer bone surface: 10527 inner bone vertices left bare
- ✓ flap: 641 tissue triangles, all owned by 38
- ✓ incision is one continuous cut: 1 pieces
- ✓ incision length (smoothed): 59.2 mm
- ✓ incision vertices in another tooth's tissue: 0
- ✓ incision ↔ tissue of 37, 36 (along the gum): 1.8 mm
- ✓ flap edge never runs into a crown or the edge of the field: 0 edges
- ✓ flap keeps a base in the vestibule: 10 edges
- ✓ incision never on the tongue side: 0 points
- ✓ bone window: 114 triangles (8 mm² approx.)
- ✓ lingual plate kept (window vertices facing the tongue): 0
- ✓ bone removed only where the raised flap exposes it

### anatomy

- ✓ incision ↔ lingual nerve: 4.55 mm
- ✓ bone window ↔ inferior alveolar nerve: 4.2 mm
- ✓ bone window ↔ lingual nerve: 11.87 mm
- ✓ needle tip ↔ inferior alveolar nerve (1–3 mm: close, not in it): 1.46 mm
- ✓ needle tip ↔ lingual nerve: 6.33 mm

### mechanics

- ✓ crown leaves through the bone window (least bone of 1079 paths): 44 bone triangles it needs removed
- ✓ roots leave once the crown is out: 0 more bone triangles
- ✓ the whole tooth through the same window: blocked on every path → it must be sectioned: 0
- ✓ needle reaches the pterygomandibular space without touching bone or teeth (25 mm inserted)
- ✓ raised flap passes through nothing (bone, 16 lower teeth): 0
- ✓ flap free edge lifted off the bone: 6.97 mm

### visibility

- ✓ step 1 "Assess the tooth and the nerve" (desktop): the tooth (38) — 231 px on screen: 100 % visible (need 15%, ≥ 90 px)
- ✓ step 1 "Assess the tooth and the nerve" (desktop): orientation: 37 on screen — 247 px on screen: 100 % visible (need 15%, ≥ 40 px)
- ✓ step 1 "Assess the tooth and the nerve" (phone): the tooth (38) — 146 px on screen: 100 % visible (need 15%, ≥ 70 px)
- ✓ step 1 "Assess the tooth and the nerve" (phone): orientation: 37 on screen — 163 px on screen: 100 % visible (need 15%, ≥ 40 px)
- ✓ step 2 "Numb the area" (desktop): needle path — 104 px on screen: 100 % visible (need 50%, ≥ 90 px)
- ✓ step 2 "Numb the area" (desktop): the teeth that go numb (left lower) — 207 px on screen: 100 % visible (need 30%, ≥ 90 px)
- ✓ step 2 "Numb the area" (desktop): orientation: 37 on screen — 82 px on screen: 100 % visible (need 15%, ≥ 40 px)
- ✓ step 2 "Numb the area" (phone): needle path — 76 px on screen: 100 % visible (need 50%, ≥ 70 px)
- ✓ step 2 "Numb the area" (phone): the teeth that go numb (left lower) — 137 px on screen: 100 % visible (need 30%, ≥ 70 px)
- ✓ step 2 "Numb the area" (phone): orientation: 37 on screen — 54 px on screen: 100 % visible (need 15%, ≥ 40 px)
- ✓ step 3 "Incision" (desktop): incision — 325 px on screen: 88.24 % visible (need 50%, ≥ 90 px)
- ✓ step 3 "Incision" (desktop): orientation: 37 on screen — 174 px on screen: 32.5 % visible (need 15%, ≥ 40 px)
- ✓ step 3 "Incision" (phone): incision — 205 px on screen: 88.24 % visible (need 50%, ≥ 70 px)
- ✓ step 3 "Incision" (phone): orientation: 37 on screen — 112 px on screen: 37.5 % visible (need 15%, ≥ 40 px)
- ✓ step 4 "Raise the flap" (desktop): raised flap and the bone it exposes — 373 px on screen: 73.47 % visible (need 35%, ≥ 90 px)
- ✓ step 4 "Raise the flap" (desktop): orientation: 37 on screen — 168 px on screen: 32.5 % visible (need 15%, ≥ 40 px)
- ✓ step 4 "Raise the flap" (phone): raised flap and the bone it exposes — 234 px on screen: 71.43 % visible (need 35%, ≥ 70 px)
- ✓ step 4 "Raise the flap" (phone): orientation: 37 on screen — 110 px on screen: 37.5 % visible (need 15%, ≥ 40 px)
- ✓ step 5 "Remove bone" (desktop): bone window — 231 px on screen: 66.67 % visible (need 40%, ≥ 90 px)
- ✓ step 5 "Remove bone" (desktop): orientation: 37 on screen — 168 px on screen: 32.5 % visible (need 15%, ≥ 40 px)
- ✓ step 5 "Remove bone" (phone): bone window — 140 px on screen: 63.16 % visible (need 40%, ≥ 70 px)
- ✓ step 5 "Remove bone" (phone): orientation: 37 on screen — 110 px on screen: 37.5 % visible (need 15%, ≥ 40 px)
- ✓ step 6 "Section the tooth" (desktop): crown through the bone window (where the bur cuts) — 167 px on screen: 66.67 % visible (need 40%, ≥ 90 px)
- ✓ step 6 "Section the tooth" (desktop): orientation: 37 on screen — 166 px on screen: 22.5 % visible (need 15%, ≥ 40 px)
- ✓ step 6 "Section the tooth" (phone): crown through the bone window (where the bur cuts) — 109 px on screen: 66.67 % visible (need 40%, ≥ 70 px)
- ✓ step 6 "Section the tooth" (phone): orientation: 37 on screen — 115 px on screen: 25 % visible (need 15%, ≥ 40 px)
- ✓ step 7 "Deliver crown and roots" (desktop): crown leaving (half way out) — 114 px on screen: 29.37 % visible (need 25%, ≥ 90 px)
- ✓ step 7 "Deliver crown and roots" (desktop): roots leaving (half way out) — 138 px on screen: 70.83 % visible (need 20%, ≥ 90 px)
- ✓ step 7 "Deliver crown and roots" (desktop): orientation: 37 on screen — 171 px on screen: 22.5 % visible (need 15%, ≥ 40 px)
- ✓ step 7 "Deliver crown and roots" (phone): crown leaving (half way out) — 73 px on screen: 35.71 % visible (need 25%, ≥ 70 px)
- ✓ step 7 "Deliver crown and roots" (phone): roots leaving (half way out) — 87 px on screen: 69.79 % visible (need 20%, ≥ 70 px)
- ✓ step 7 "Deliver crown and roots" (phone): orientation: 37 on screen — 101 px on screen: 25 % visible (need 15%, ≥ 40 px)
- ✓ step 8 "Clean the socket" (desktop): the tooth (38) — 194 px on screen: 22.62 % visible (need 15%, ≥ 90 px)
- ✓ step 8 "Clean the socket" (desktop): orientation: 37 on screen — 168 px on screen: 32.5 % visible (need 15%, ≥ 40 px)
- ✓ step 8 "Clean the socket" (phone): the tooth (38) — 123 px on screen: 25 % visible (need 15%, ≥ 70 px)
- ✓ step 8 "Clean the socket" (phone): orientation: 37 on screen — 110 px on screen: 37.5 % visible (need 15%, ≥ 40 px)
- ✓ step 9 "Close" (desktop): raised flap and the bone it exposes — 328 px on screen: 39.8 % visible (need 35%, ≥ 90 px)
- ✓ step 9 "Close" (desktop): sutures — 337 px on screen: 91.18 % visible (need 50%, ≥ 90 px)
- ✓ step 9 "Close" (desktop): orientation: 37 on screen — 180 px on screen: 35 % visible (need 15%, ≥ 40 px)
- ✓ step 9 "Close" (phone): raised flap and the bone it exposes — 202 px on screen: 39.8 % visible (need 35%, ≥ 70 px)
- ✓ step 9 "Close" (phone): sutures — 208 px on screen: 91.18 % visible (need 50%, ≥ 70 px)
- ✓ step 9 "Close" (phone): orientation: 37 on screen — 114 px on screen: 37.5 % visible (need 15%, ≥ 40 px)

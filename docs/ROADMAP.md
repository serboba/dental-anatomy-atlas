# Roadmap — making Odont the go-to visual companion to the dental textbooks (proposed 2026-12-05)

Goal: anything a dental student reads in the standard books that needs a picture to understand should exist in
Odont as something you can turn, take apart and test yourself on — free, in the browser, on a phone.

Books this maps to: dental anatomy & morphology (Wheeler's), head & neck anatomy (Fehrenbach & Herring),
local anaesthesia (Malamed), oral histology & embryology (Ten Cate), occlusion (Okeson), oral surgery
(Hupp / Peterson), and the Anatomical Society *Core Anatomy Syllabus for Dental Undergraduates* (2020).

Research (12/2026): the hardest topics to learn from 2-D figures are the IAN block / pterygomandibular space,
mandibular movements & occlusion, and turning tooth-morphology drawings into 3-D understanding. Paid apps
(Tooth Atlas, i-DENTify, Complete Anatomy) sell exactly these; none is free, phone-first and dental-focused.

Legend — **Data**: ✅ have it · 🟡 can compute/draw from what we have · 🔴 needs new models or the owner's input.
**Clinical**: anything marked ⚕ must be reviewed by the owner (goes into `dental.ts` + `docs/CONTENT.md`).

## Done
- **Visual guides** (2026-12-05): colour-coded step-by-step 3D picture stories (`src/atlas/guides.ts`,
  `src/atlas/GuideCard.tsx`), deep links `#g=<guide>/<step>`, picture-book pages `/guides/<id>/`.
  Adding a guide = adding an entry to `GUIDES` (names from the manifest, teeth by FDI), then
  `node pipeline/seo_snapshots.mjs --only=none --guides` for its pictures.
  The owner asked (2026-12-05) for *less text, more pictures* — "like a children's book" — and for the same
  step format for surgeries and for diagnosis/symptoms (highlight the linked nerves, teeth, areas together).

## Next guide ideas (same engine, content needs the owner's review)
- Symptom → structures: "Numb lower lip after an extraction" (IAN/mental), "Can't close the eye after an injection"
  (facial nerve in parotid), "Swelling under the jaw" (submandibular space, glands, nodes), "Referred toothache".
- Lymph drainage: which nodes drain which teeth (submental, submandibular, deep cervical).
- Every anaesthetic block (PSA, infra-orbital, greater palatine, nasopalatine, mental, Gow-Gates, Vazirani-Akinosi).
- Surgery as steps: foundation done 2026-12-08 (scene tool, checked state machines, statechart) — see `docs/SURGERY.md`; next: fix 38 placement, animations, public section.

## Tier 1 — biggest value, buildable now
| # | Feature | Book | What the student sees | Data | Effort |
|---|---|---|---|---|---|
| 1 | **Local anaesthesia trainer** ⚕ | Malamed | Pick a block (IANB, Gow-Gates, Vazirani-Akinosi, buccal, mental/incisive, PSA, infra-orbital, greater palatine, nasopalatine). See the insertion point on the mucosa, the needle path and depth in 3D, the tissues it passes (buccinator, pterygomandibular space, medial pterygoid), the target nerve lighting up, and which teeth/soft tissues go numb. "What if too deep / too posterior" (parotid → facial palsy). | 🟡 nerves, landmarks ✅; needle paths drawn ⚕ | M |
| 2 | **Quiz & self-test** | all | "Tap the mental foramen", "Name this structure", "Which nerve supplies tooth 36?", timed tooth identification. Progress kept only on the device (no account). Exam lists following the Core Syllabus. | ✅ | S–M |
| 3 | **Tooth morphology studio** | Wheeler's | One tooth large, with surface names (mesial/distal/buccal/lingual/occlusal) shown as arrows, compare two teeth side by side (upper vs lower first molar), FDI ↔ Universal ↔ Palmer converter, "identify this tooth" game. | ✅ teeth; cusp/groove labels 🔴 (need marking, owner can help) | M |
| 4 | **Cut-through (CBCT-style sections)** | radiology, anatomy | Drag a plane (axial / coronal / sagittal) through the jaw: see the IAN canal relative to molar roots, mental foramen, sinus floor, lingual plate thickness — how relations look on CBCT. | 🟡 three.js clipping + caps | M |
| 5 | **Jaw movements & TMJ** (built 2026-12-25, `docs/JAW.md`; still open: Posselt's envelope, muscles lighting up per movement) | Okeson, Fehrenbach | Open/close (rotation then translation of the condyle onto the eminence), protrusion, lateral excursions with working/balancing side, the disc moving with the condyle, Posselt's envelope traced live; which muscles act in each movement light up. | 🟡 mandible is separate; hinge/translation axes to be set ⚕ | M–L |

## Tier 2 — strong value, more drawing or review
| # | Feature | Book | Notes | Data |
|---|---|---|---|---|
| 6 | **Spread of dental infections** ⚕ | Hupp, Fehrenbach | Choose a tooth → animated spread from the apex; whether pus goes buccal/lingual, above/below mylohyoid or buccinator attachment → which fascial space swells (submandibular, sublingual, buccal, canine, masticator, parapharyngeal), Ludwig's angina. | spaces as volumes 🔴 (draw schematically) |
| 7 | **Virtual radiographs (OPG / periapical / bitewing)** | radiology | Render the 3D skull as a panoramic/periapical-style X-ray; tap a shadow on the X-ray → it highlights in 3D (mental foramen, IAN canal, sinus, hyoid, ghost images). | 🟡 rendering trick |
| 8 | **Surgery walkthroughs** ⚕ | Hupp / Peterson | Bring back the hidden third-molar removal (9 steps, `#/surgery`) once reviewed; then simple extraction (forceps positions per tooth), flap designs, apicectomy. | prototype exists |
| 9 | **Eruption & dentition timeline** | Wheeler's, Ten Cate | Slider 6 months → 21 years: which teeth are erupted. | primary teeth models 🔴 (none free) — permanent-only first |
| 10 | **Tooth development & histology** | Ten Cate | Bud → cap → bell → crown → root formation as an animated 3-D/cut-away model; enamel, dentine, pulp, PDL, cementum, gingival attachment layers on a sectioned tooth. | 🔴 built procedurally (schematic) |
| 11 | **Root canal anatomy** ⚕ | endodontics | Canal configurations per tooth (Vertucci types, MB2 in upper 6s, two canals in lower incisors), access-cavity outline. | 🔴 schematic canals |
| 12 | **Occlusion** | Okeson | Angle classes, overjet/overbite, curves of Spee/Wilson, cusp–fossa contacts. | 🔴 tooth positions must be adjustable |

## Tier 3 — reach & habit
- **Languages** (German, Spanish, Turkish, Portuguese, French, Arabic…): the biggest SEO multiplier — each
  page ×N. Needs a reviewer per language for clinical notes.
- **Printable / PDF study sheets** per topic (nerve supply of the teeth table, anaesthesia summary).
- **Install as an app** (works offline after first visit) — the web manifest is in place; a service worker is next.
- **Missing anatomy** from `docs/CONTENT.md`: maxillary sinus, third molars, pterygomandibular raphe, fascial
  spaces, ganglia, lingual artery, pterygoid plexus — some can be modelled by hand in Blender.

## Suggested order
1 → 2 → 4 → 3 → 5, with SEO pages added for every new feature (e.g. `/anaesthesia/inferior-alveolar-nerve-block/`
is a high-intent search page in its own right).

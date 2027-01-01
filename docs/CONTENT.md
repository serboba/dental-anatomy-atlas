# Content, sources & licensing

## Where the text comes from
| Content | Source | Licence | Status |
|---|---|---|---|
| 3D models | Z-Anatomy (Gauthier Kervyn, Marcin Zielinski) ← BodyParts3D © DBCLS | CC BY-SA 4.0 (BodyParts3D: CC BY 4.0) | in use, attributed in app/README/About |
| Structure definitions (summary + sections) | Z-Anatomy text blocks, based on Wikipedia | CC BY-SA | shortened; off-topic sections dropped in `Details.tsx` (`DROP_SECTION`/`DROP_SUB`) |
| "For dentists" notes, tooth facts, landmark notes | written by Claude from standard dental anatomy | ours (shared CC BY-SA with the rest) | **needs review by the user** |
| Surgery prototype text (`src/content/procedures/thirdMolar.ts`) | paraphrased from RCS England 2020 *Parameters of care for M3M surgery* + open-access PMC papers (list in that file) | several sources are NC/ND → paraphrase only | **needs review**; items marked `[verify]` |
| Scope of the atlas | Anatomical Society *Core Anatomy Syllabus for Dental Undergraduates* (Matthan et al., J Anat 2020, PMC7083558) | — | used to pick structures |

Because of share-alike, the generated `head.glb`/`head.manifest.json` are CC BY-SA 4.0. Code licence: not
decided by the user yet.

## Review checklist for the user (medical accuracy)
`src/atlas/dental.ts`:
- `TEETH` — roots, cusps, eruption ages, notes for all 16 permanent tooth types (third molars: approximate models)
- `DENTAL_NOTES` — 72 notes (bones, V2/V3 nerves incl. PSA/MSA/ASA/greater & lesser palatine/nasopalatine/
  incisive, facial branches, muscles, glands & ducts, vessels, regions & neck triangles / infection spread)
- `LANDMARK_NOTES` — mandibular foramen, lingula, coronoid, condyle, notch, gonion, retromolar triangle,
  infra-orbital / greater palatine / incisive foramina, tuberosity, ANS, mental foramen, mylohyoid line, oblique line
- Schematic nerve courses (MSA, ASA, lesser palatine) and computed landmark positions (labelled in the UI)
Search synonyms (`SYNONYMS` in `systems.ts`) are also worth a dentist's eye.

Static SEO pages (`src/seo/generate.ts`, added 2026-12-05) reuse the notes above and add — **please review**:
- system hub intros (`HUBS`) and the tooth-numbering explanation on `/teeth/` (FDI quadrants, Universal 1–32, Palmer brackets);
- FDI → Universal / Palmer conversion (computed; check a few, e.g. 36 = #19, 11 = #8);
- "Neighbouring structures" lists are measured on the model, labelled as indicative.

Landmark data quirk spotted while making pictures: some Z-Anatomy landmarks are not where the name says
(e.g. `lm_genion` sits at the back of the skull, `lm_inferior_mental_spine` is far behind the chin). Their pages
and pictures show the source position — worth checking the bony-landmark pictures in `public/shots/lm_*.jpg`.

## Known gaps (from the syllabus comparison; none exist in free 3D data)
MUST: superior alveolar nerves are only drawn (not modelled) · maxillary sinus · third molars · fascial
spaces as volumes (pterygomandibular, submandibular, sublingual, submental, buccal, canine, masticator,
parapharyngeal) — neck triangles are stand-ins · pterygomandibular raphe (could be drawn hamulus →
mylohyoid line) · hard-palate landmarks.
SHOULD: tensor/levator veli palatini, palatoglossus, styloglossus · lingual artery · pterygoid venous plexus ·
auriculotemporal nerve · pterygopalatine/otic/submandibular ganglia.
Available in Z-Anatomy but not added: thyroid gland/cartilage, epiglottis, inferior nasal concha, frontal/
sphenoid sinuses, more cervical nodes, lacrimal gland, ear/eye structures.

## Data quirks
- Left parotid "touches" `Lateral temporomandibular ligament (right)` in neighbour results → left/right mix-up
  in the source data.
- The IAN shows the mandible under "Touches", not "Runs inside": the mandible mesh has a hollow canal.
- Some definitions are generic (e.g. molar text about mammals); tooth facts in `dental.ts` compensate.

## Other free/paid atlases (researched 2026-11)
BioDigital Human (freemium; free plan reportedly incl. head & neck), Zygote Body (free basic), Kenhub
(freemium, mostly 2D), Open Anatomy Project (free prototype), eHuman Head & Neck 3 (iPad, IAP);
paid/institutional: Complete Anatomy, Primal Pictures Dentistry (~$225), 3D Organon. None combines free +
phone browser + dental focus (FDI, anaesthesia nerves/landmarks, dental notes) + open licence.

## Changed after the independent review (2026-12-05) — please check
An independent AI review (not a person) flagged these; they were changed in `dental.ts` and need your OK:
- Upper lateral incisor: "most variable tooth" → "most variable after the third molars" (Wheeler).
- Lower canine: no longer "landmark for incisive anaesthesia"; incisive block is at the mental foramen.
- Lower first molar: "first permanent tooth to erupt" → "usually among the first, with the lower central incisors".
- Lingual nerve: "lies just under the mucosa" → "often lies close under… (position varies)".
- Tongue: taste of the front two thirds via chorda tympani; palatoglossus supplied by the vagus.
- Soft palate: vibrating line "just behind" the hard/soft palate junction.
- PSA: MB root of the first molar supplied by the MSA in roughly a quarter of people (Malamed).
- Mandibular notch: removed "Vazirani-Akinosi block is directed toward this level" (not the standard description).

Imported Wikipedia text corrected or dropped on the static pages (`WIKI_FIXES` in `src/seo/generate.ts`):
buccal nerve (does not supply the teeth), nasopalatine nerve (anterior hard palate only), incisive foramen
(garbled section removed), mandibular notch (palpation claim removed), PSA (self-contradiction). Tooth pages no
longer show the Wikipedia text (tooth-class articles about mammals, and a wrong claim about lower second premolar
cusps); they use our own facts instead.
Neighbour lists skip meshes that gave implausible results (`NEIGHBOUR_UNRELIABLE` in `systems.ts`), and tooth
pages only list teeth, bones, nerves and gingiva as neighbours.

## Visual guides (added 2026-12-05) — please review
`src/atlas/guides.ts`: four picture stories, one short caption per step, colour groups (a nerve and the teeth it
supplies share one colour). All written by Claude from standard texts — **not yet reviewed**:
- *Which nerve supplies which tooth?* (9 steps): V2/V3 split; PSA → upper molars (MB root of 6 sometimes MSA);
  MSA → premolars (~1 in 3 people; schematic); ASA → canine/incisors (schematic); greater palatine / nasopalatine
  palate areas; IAN → all lower teeth; mental → lip & chin; lingual → tongue & lingual gingiva; buccal → buccal
  gingiva of lower molars (not covered by IANB).
- *IAN block* (5 steps): target just above the mandibular foramen; coronoid notch, retromolar area, needle lateral to
  medial pterygoid, insertion above the occlusal plane; what goes numb / not; too deep & posterior → parotid → facial palsy.
- *Jaw muscles* (4 steps): closers masseter/temporalis/medial pterygoid; openers lateral pterygoid (inferior head),
  anterior digastric, mylohyoid, geniohyoid.
- *Salivary glands* (5 steps): parotid duct opposite upper 7; facial nerve branches in the parotid; submandibular duct
  under the tongue crossed by the lingual nerve, most stones; sublingual above mylohyoid.
The guides show only the left side; teeth are highlighted by FDI number (e.g. 26, 27).

## After the first user tests (2026-12-06) — please review
- **Nerve supply per tooth** (`toothNerves` in `src/atlas/dental.ts`, shown in the tooth panel): lower teeth → IAN
  (+ incisive for 31–33/41–43), cheek/lip gum → buccal nerve (molars) / mental nerve (premolars, canine, incisors),
  tongue-side gum → lingual; upper molars → PSA (MB root of 6 sometimes MSA), premolars → MSA (only ~1 in 3; else
  ASA/PSA), canine/incisors → ASA; palatal gum → greater palatine (premolars, molars) / nasopalatine (canine, incisors).
- Guides: the buccal-nerve steps no longer highlight the molars (it supplies the gum, not the teeth).
- Landmarks: 21 Z-Anatomy landmarks were 0.6–3 cm off the bone (label anchors). They were moved onto the nearest
  bone and are labelled "Approximate position" (`pipeline/snap_landmarks.mjs`). Genion and the superior/inferior
  mental spines are **hidden** — their source positions are far behind the chin; they need placing by hand.
- Spelling: Z-Anatomy's "Bucinator" is shown as "Buccinator" (display only; ids unchanged).
- Neighbour lists skip structures whose left/right label contradicts where their mesh lies (source mix-ups).

## After the second user tests (2026-12-06)
- Guides: one colour per structure across guides (IAN orange, mental nerve yellow, lingual green, submandibular
  gland sky); muscles labelled one by one; tongue step says the whole tongue is shown (lingual = front ⅔).
- Neighbours: for a nerve/vessel running in the mandible or maxilla, muscles, skin regions and soft tissue are not
  listed (they lie outside the bone but touched the canal surface in the measurement).
- Lecturer feedback (AI persona, not a real person): would recommend after these fixes, but asks for a **named
  faculty reviewer and a last-reviewed date** on the About page, and references for the "For dentists" notes.

## Review round 3 (2026-12-06): oral-surgeon persona (AI) — data limits for the owner
Fixed: guide labels on visible muscles, teeth shown in the IAN-block target step, landmark "Zoom to" turns to the
landmark's side, MSA wording softened ("present in only some people; figures vary"), "central incisor" shown,
"pterygomandibular"/"raphe" searchable.
**Not fixable without modelling (needs the owner / Blender):** — all done, see "Model fixes" below.
- Lingual nerve path appears posterior to the IAN at the mandibular foramen (should be anterior-medial in the
  pterygomandibular space) — source data.
- PSA path is fragmentary (two pieces, not reaching tuberosity/molars); ASA leaves the infra-orbital nerve on the
  face instead of inside the canal (canalis sinuosus) — both schematic/drawn paths, should be redrawn.
- Nasopalatine loops look as if they cover too much of the palate.
- No third molars and no pterygomandibular raphe in the model (key for oral surgery).
- Neighbour artefacts: facial artery touching internal carotid (and submandibular gland missing), 16 touching maxillary
  artery, submandibular gland touching gingiva, 36 touching tongue — a curated override list would be needed.
- Suggested extra notes: pterygoid hamulus; facial artery ↔ submandibular gland; submandibular gland (bimanual
  palpation, infection spread, lingual nerve/facial artery relations).

## Model fixes (2026-12-06) — from the round-3 oral-surgeon review — PLEASE REVIEW
Done in `pipeline/derived.py` (rebuilt `head.glb`), all labelled in the app:
- **Third molars 18/28/38/48** added as *approximate models* (second molar copied, 90 % size, one tooth further
  back). Lower 8 sits partly in the anterior ramus, roots near the IAN. New facts in `TEETH_FACTS`
  (roots, cusps, eruption 17–21 y, notes on impaction / IAN / lingual nerve / tuberosity fracture / sinus).
- **Lingual nerve** redrawn: anterior-medial to the IAN at the mandibular foramen, then under the lingual plate
  beside the lower third molar, then into the floor of the mouth (now "Schematic path").
- **PSA** redrawn as one path: from the maxillary nerve in the pterygopalatine fossa, down the back of the maxilla
  beside the PSA artery, branches into the upper 8/7/6 roots (schematic).
- **ASA / MSA** now leave the infra-orbital nerve *inside* the canal and stay within the maxilla (canalis sinuosus).
  (Before, the start point lay on the face because the source curve runs on past the foramen.)
- **Pterygomandibular raphe** added (schematic band, hamulus → back of the mylohyoid line).
- **Pterygoid hamulus** landmark (and its groove) moved to the lower end of the medial pterygoid plate — the source
  label sat near the mandibular angle.
- Nasopalatine: checked — one path down the septum ending at the incisive foramen; left as is. Please say if a
  specific view still looks wrong.
- Neighbour corrections (`NEIGHBOUR_FIXES` in `systems.ts`): removed facial a.↔internal carotid, 16↔maxillary a.,
  submandibular gland↔gingiva; 36↔tongue moved to "close by"; added facial a.↔submandibular gland, lingual n.↔
  38 (touches), 37/36 (close by), submandibular duct (touches) and gland (close by).
- New/changed notes in `dental.ts`: submandibular gland (bimanual palpation, lingual nerve/duct, facial artery,
  infection spread), facial artery (relation to the gland), pterygomandibular raphe, pterygoid hamulus (landmark).

## Factual audit (2026-12-06) — fixed; wording changes PLEASE REVIEW
Full report: `docs/AUDIT-2026-12.md` (an independent AI reviewer read every text and measured the 3D model).

Fixed (data / page text, no clinical judgement involved):
- Lateral TMJ ligament: left and right were swapped in the source data → corrected (neighbours re-measured).
- 7 pterygoid/sphenoid landmarks lay centimetres off the bone → hidden (medial & lateral pterygoid plate, pterygoid
  notch, pterygoid process, foramen rotundum, pterygoid canal, infratemporal surface of greater wing).
- Moved onto the right bone: mylohyoid line (now on the mylohyoid attachment below 36), retromolar triangle (now
  behind 38), anterior nasal spine (was ~2 cm too high). Done by `pipeline/fix_manifest.mjs`.
- "Superficial investing cervical fascia" → "Investing layer of deep cervical fascia" (its imported text described
  the superficial fascia/platysma — dropped). "Sensory/Motor root of trigeminal" → "Trigeminal sensory nuclei /
  motor nucleus (brainstem)" (that is what the meshes and their texts show).
- Wikipedia sentences corrected: infra-orbital nerve (PSA does not branch in the canal), mental nerve (terminal
  branch of the IAN), submandibular gland (superficial lobe lies below mylohyoid), facial nerve (stray words).
- Page text: "Midline / Paired" labels on landmark pages, Bones hub (no vertebrae in the model), Vessels hub
  (no lingual vessels/plexuses in the model), About page (third molars are included, as approximations).
- Search: "tooth #14" now means Universal #14 (= 26); "tmj" no longer finds occipital landmarks.
- 25 more neighbour corrections (e.g. upper molars ↔ maxillary artery, tongue ↔ digastric/vagus, IAN ↔ incisors).

Wording changed — please check:
- `dental.ts` Superior head of lateral pterygoid: "inserts mainly into the condylar neck (pterygoid fovea), with
  some fibres into the TMJ disc and capsule".
- `dental.ts` TMJ disc: "between the condyle and the mandibular fossa / articular eminence … slides forward onto the
  eminence when the mouth opens".
- `dental.ts` Submandibular gland: "lies mostly in the neck (submandibular triangle) below the mylohyoid, with a small
  deep part … into the floor of the mouth".
- `dental.ts` Inferior alveolar artery: aspiration "reduces the risk of" intravascular injection (was "avoids").
- `dental.ts` Buccal region: "upper molars or premolars whose root tips lie above the buccinator attachment, or lower
  molars whose root tips lie below it — otherwise pus points into the vestibule".
- `dental.ts` Investing fascia note: "outermost layer of the deep cervical fascia, lying deep to platysma …".
- IAN block guide, step 2: needle "just lateral to the pterygomandibular raphe, about 1 cm above the lower biting
  surface, syringe over the opposite premolars" — the raphe is now highlighted instead of the retromolar area.
- IAN block guide, step 3: numb area now includes floor of mouth and tongue-side gum (lingual nerve).

Resolved with sources (2026-12-06, web fact-check — no owner input needed):
- D1 incisive nerve supplies the first premolar, canine and incisors (often the second premolar) → tooth panels
  for 34/44 now list IAN + incisive; 35/45 note. StatPearls "Mental Nerve".
- D2 cross-over fibres to lower incisors: added as a *minor* reason a one-sided IANB misses them (labial
  infiltration helps). Yonchak et al.; AAE Colleagues for Excellence 2009.
- D3 canine palatal gum = nasopalatine/greater palatine overlap → note on 13/23. StatPearls "Nasopalatine Nerve".
- D4 superior head of lateral pterygoid: mainly condylar neck; function "classically described as" closing/power
  stroke. Kılıç et al. 2010; PubMed 8135209.
- D5 cusp of Carabelli ≈ half to two-thirds of people (meta-analysis ~59%). Ann Hum Biol 2021.
- D6 lingual nerve ↔ lower third molar: "close by" (soft tissue, 2–4 mm; at/above crest in ~10–18%).
  Behnia et al. 2000; PMC6624336.
- D7 distal relieving incision runs back and buccally, never lingually. La Monaca et al. 2017.
- D8 aspiration "reduces the risk" (10–20% positive aspirations). Taghavi Zenouz et al. 2008.
- D9 lymph-node meshes: measured — the source puts both node groups too close to the midline → marked
  "Position not reliable" with the textbook position explained, and left out of neighbour lists.
- D10 upper third molar develops high in the maxillary tuberosity; the model's added 28 sticks out slightly behind
  the source maxilla (stated in the app).
- The wording changes above (IANB entry point, numb area, TMJ disc, submandibular gland, buccal space, investing
  fascia) were all confirmed (Malamed, Okeson, Gray's, Peterson's, StatPearls).

## Surgery: impacted lower third molar, new format (2026-12-08) — PLEASE REVIEW before it goes public
`src/surgery/thirdMolar.ts`: 9 steps + 1 alternative ("elevate in one piece"), text condensed from the earlier
reviewed prototype and its sources (RCS England 2020 parameters of care, Kikuta 2019, Sarikov 2014, Lee 2023,
Mamoun 2018). Not listed in the app yet; preview at `/#g=surgery-third-molar/1` (steps with "Step details":
goal, how, instruments, risks, tip). 38 is now posed as a mesioangular impaction (50° to 37) clear of both nerves.
Please also check the 3D animation: incision outline (distal on the crest turning buccally, sulcular along 37,
release mesial of 37), flap reflected buccally, buccal bone window (lingual plate kept), crown sectioned at the
neck, crown then roots delivered, interrupted sutures.

### Update 2026-12-09 (owner approved: the cut may run along 37's gum margin)
- Flap: envelope flap — distal incision behind 38 (towards the cheek), joined to a **sulcular incision along the
  cheek-side gum margin of 37**; 37's gum is never cut across (no relieving incision through it): the flap stays
  attached at its mesial end and along its base in the vestibule (base ~15 mm below the crest, beyond the bone
  removal). Caption of step 3 now says so. **Please check the base depth and the absence of a relieving incision.**
- The flap is reflected about its base and laid back against the jaw (searched: the angle at which it is lifted
  off the bone window, enters nothing and lies closest to the jaw — 180°, as a retractor holds it), creasing at the
  base and drawn along gradually towards its front end at 37 — a schematic of retraction, not a measured angle.
  Known limit: turning about one axis while the base is curved stretches the tissue (reported by a failing check).
- "Why remove bone": the model's 38 has bone over 53 % of its crown (89 % on the cheek side), top 1.8 mm below 37's
  occlusal level; every one of 1,079 tried ways out crosses bone. Partly bony impaction → bone removal; an erupted
  or soft-tissue-only 38 would not need it. **Please check this explanation.**

## Simple extraction of 35 (2026-12-09) — published by the owner 2026-12-10 ("publish all"); points below kept for a later read-through
Text in `src/surgery/simpleExtraction.ts` (written by us from standard exodontia teaching, paraphrased; sources in
the file). Hidden link: `/#g=surgery-simple-extraction/1`. Please check:
- Steps: assess (periapical film, crown strength, root form, mental foramen) → IANB (lingual nerve on the same pass;
  premolar buccal gum via the mental nerve; buccal infiltration/mental block named as an alternative) → release the gum
  in the sulcus all round (periotome/syndesmotome or No. 15 blade, no flap) → luxate with a straight elevator/luxator
  at the mesio- or distobuccal corner, bone as fulcrum, never 34/36 → lower premolar forceps (No. 13 / 151), apical
  pressure, small cheek–tongue movements, slight rotation, lift along the root → check the root tip → check the socket,
  finger pressure on the walls → gauze 30 min + aftercare.
- Pearls: "lower premolars usually have one straight, conical root"; "beaks on the root, not the crown".
- The animation's numbers (computed on the model, not clinical facts): lift straight along the long axis; socket wall
  compressed ≤ 0.4 mm on the way; rocking ±3°. Our limits: ≤ 0.5 mm socket compression, ≤ 0.1 mm into a neighbour
  beyond the model's own overlap — are these sensible?
- The rocking is shown cheek–tongue only (no rotation), and the tooth is lifted straight up; is that how you'd want
  a premolar shown, or with a little rotation / buccal delivery?

## Filling in 36 (2026-12-09) — published by the owner 2026-12-10 ("publish all"); points below kept for a later read-through
Text in `src/surgery/filling.ts` (written by us from standard operative-dentistry teaching, paraphrased; sources in
the file). Hidden link: `/#g=surgery-filling/1`. Please check:
- Steps: assess (look at dried fissures, bitewing; stained intact fissures may only need sealing) → IANB (buccal
  articaine infiltration named as an alternative) → isolate (rubber dam preferred; shown: cotton rolls + saliva
  ejector) → prepare (small bur, high speed with water; low-speed round bur/excavator for soft dentin; keep the
  marginal ridges; "no extension for prevention" for composite) → etch 35–37 % phosphoric acid on enamel 15–30 s,
  rinse, dry, bond, cure → composite in ~2 mm layers, each cured (~20 s) → remove isolation, articulating paper,
  adjust, finish and polish.
- The cavity's numbers (computed on the model): enamel under the fossa 1.5 mm; floor 0.5 mm into dentin where the
  pulp allows; ≥ 1 mm dentin over the pulp everywhere (so the floor rises over the pulp horns and mostly stays in
  enamel — the model's pulp horns sit high); walls ≥ 2.5 mm; ≥ 2.8 mm from 35/37. Is the outline (an oval along the
  central groove, 5 × 2.6 mm) a sensible picture of a small Class I cavity?
- Is anaesthesia expected for a small occlusal filling, or should the step say "usually"?

## Topic pages for search (2026-12-10) — PLEASE REVIEW (live; owner said "write them, don't wait")
Text in `src/atlas/topics.ts` (written by Claude from Wheeler's, Gray's and Malamed, paraphrased) and the table pages
in `src/seo/generate.ts` (`universalPage`, `nerveSupplyPage`, `quizPage`). An independent AI fact-check ran before
publishing (fixes applied); a person has not checked them yet. Each page says "under review by a dental student".
- `/anatomy/muscles-of-mastication/` — origin / insertion / action / nerve table, blood supply, movements table
  (esp. the side-to-side row), dental relevance (trismus after IANB, lateral pterygoid and the TMJ disc).
- `/anatomy/pterygomandibular-space/` — boundaries table, contents, dental relevance (IANB entry point, parotid/facial
  palsy, trismus, spread of infection).
- `/anatomy/mandibular-nerve/` — branch table and the "which injection numbs which branch" table.
- `/teeth/compare/…` (8 pages) — trait tables: upper 1st vs 2nd premolar, lower 1st vs 2nd premolar, upper vs lower
  first molar, upper central vs lateral incisor, lower central vs lateral incisor, upper vs lower canine, lower 1st
  vs 2nd molar, upper 1st vs 2nd molar. Check canal counts and the "quickest way to tell them apart" lines.
- `/teeth/nerve-supply/`, `/teeth/universal-to-fdi/`, `/teeth/numbering-quiz/` — from existing data (`toothNerves`,
  numbering); check the intro paragraph of the nerve-supply page.
- Fact-check fixes applied (AI, 2026-12-10): lower premolar tip (2-cusp second premolar), chorda tympani joins the
  lingual nerve above the space, upper second premolar canals (2 canals common), mental/incisive block reliability,
  peg/missing lateral incisor wording, MSA "when present", masseter "one of the two strongest".
- Longer notes (2026-12-10) so these pages pass the length bar for search: palatine bone, posterior division of V3,
  superficial masseter, inferior head of lateral pterygoid, maxillary artery, temporal / zygomatic / buccal /
  cervical / marginal mandibular branches of the facial nerve, nerve to mylohyoid, carotid triangle, mandibular
  foramen, coronoid process, condylar process, oblique line — PLEASE REVIEW the added sentences in `dental.ts`.

## Root canal treatment of 36 (2026-12-12) — published by the owner 2026-12-26 ("look fine"); points below kept for a later read-through
Text in `src/surgery/rootCanal.ts` (written by us from Cohen's Pathways of the Pulp and the ESE 2006 quality
guidelines, paraphrased). Preview: `https://odont.app/?drafts` → Guides → Procedures. Please check:
- Diagnosis wording (irreversible pulpitis / necrosis; cold and electric tests, percussion, periapical radiograph).
- Anaesthesia: IANB + buccal articaine; intrapulpal / intraligamentary top-up for a "hot" pulp.
- Rubber dam "considered mandatory"; clamp on 36.
- Access: round bur then safe-ended bur, trapezoidal outline wider mesially; perforation risk.
- Working length 0.5–1 mm short of the radiographic apex with apex locator + radiograph.
- Shaping: NiTi files, sodium hypochlorite, EDTA final rinse; risks (separated file, ledge, hypochlorite accident).
- Obturation: paper points, gutta-percha + sealer, lateral or warm vertical compaction.
- Seal: composite / GIC in the access; cuspal coverage (crown/onlay) usually advised later.
- The 3D model has ONE canal per root; the text says most lower first molars have two mesial canals.

## Caldwell-Luc: root tip of 26 out of the left maxillary sinus (2026-12-12) — published by the owner 2026-12-26 ("look fine"); points below kept for a later read-through
Text in `src/surgery/caldwellLuc.ts` (written by us from standard oral-surgery teaching — Peterson's, Wikipedia
"Caldwell-Luc surgery" / "Maxillary sinus", paraphrased). Preview: `https://odont.app/?drafts` → Guides → Procedures.
Please check:
- The scenario: a root tip of 26 (here the apical 3.5 mm of the palatal root) pushed into the sinus during extraction
  and now lying on the sinus floor about 1 cm in front of the socket — out of reach through it, so the sinus is opened
  from the front (a tip right above the socket is first sought through the socket). Two reviewers (agents) noted that
  many surgeons today open a lateral window right over the tip rather than in the canine fossa — **please say which
  you want taught**.
- Imaging and planning: cone-beam CT; the socket of 26 looked at for an opening into the sinus "without probing deep
  into it"; consent.
- Anaesthesia: "often general anaesthesia"; under local (now shown with two needles, checked on the model):
  infra-orbital block from the vestibule over 24, up along the tooth to just in front of the foramen; PSA block from
  the vestibule over 27, up, back and in round the tuberosity, ~16 mm deep; then vestibular infiltration, and a
  greater palatine block "when the socket or the palate is worked on".
- Incision (changed): horizontal in the vestibule from the canine to the first molar, a few mm above the attached
  gum, **with a short vertical release at each end (trapezoid flap)** so the flap turns well up, clear of the window
  (variants in the pearl: horizontal incision alone, retracted; releases down to the gum margin).
- Flap: raised with a periosteal elevator to the infra-orbital foramen, held up by a broad retractor (both shown);
  "foramen roughly in line with the pupil, about 6–10 mm below the orbital rim".
- Window: canine fossa, above the premolar root tips, below the foramen; round bur / chisel, Kerrison rongeurs;
  risks named: roots of 23–25, anterior superior alveolar nerve, infra-orbital nerve. "Bone often only about a
  millimetre thick here." The neighbours' roots are shown through the bone while the window is cut.
- Retrieval: suction, curette, mosquito forceps, saline rinse; "count the root tip against the extracted tooth".
- Closure + aftercare (extended): flap sutured (along the releases too), window left open; **the socket of 26: a small
  opening heals under the clot, a larger one closed at the same visit (e.g. buccal advancement flap)**; check X-ray;
  no nose-blowing, sneeze with the mouth open (~2 weeks), no straws/smoking, chlorhexidine, cold packs, decongestant +
  antibiotics "where prescribed", review at 7–10 days; risks: swelling, nosebleed, sinusitis, oroantral fistula,
  numb cheek/lip/teeth, loss of vitality of the canine/premolars.
- 3D, computed (marked in the text): the **maxillary sinus is derived** (no free model has it): the hollow of the
  model's solid maxilla keeping 1 mm bony walls and 0.5 mm from the roots, in front no further than the canine —
  9.4 ml, 32 mm high, 36 mm long (adults vary widely, often 10–20 ml). The infra-orbital nerve's lip branches are
  drawn by the model over the canine fossa; in reality they run in the soft tissue (the flap), so the flap and window
  steps show only the foramen. The socket of 26 is the shape of its roots.
- Checked on the model: window 9 × 7 mm (big enough for the tip; classic windows are often about 1 cm), ≤ 2.5 mm of
  bone to the sinus, ≥ 6.9 mm from every root (23, 24, 25, 27), ≥ 6 mm from the foramen, ≥ 4.5 mm from the nerve
  trunk, ≥ 3.3 mm above the incision; the flap turns up ~160° (folded against the cheek) without entering bone and
  uncovers the window; the root tip lies inside the sinus on its floor, 10 mm forward of the socket, and its way to
  the window (lifted off the floor, then across) runs inside the sinus; the two needles reach their targets without
  touching bone or teeth.

## Guide "How the jaw opens: the joint in motion" + "Open mouth" button (2026-12-25) — PLEASE REVIEW
Live (guides are not gated); text in `src/atlas/guides.ts` (`how-the-jaw-moves`), motion in `src/atlas/jawMotion.ts`.
Please check:
- Opening: "The start of opening is mostly rotation: the condyle turns under the disc. (Recent measurements find a little
  gliding from the very start.)" — textbooks (after Posselt) teach pure rotation for about the first 20 mm; Jász et al.,
  *BDJ Open* 2024 (first 5 mm) and Mapelli et al., *Clin Anat* 2009 found no pure rotation at all. We teach both.
- "To open wide, condyle and disc slide forwards and down the eminence — over a centimetre. The disc travels less far and
  tips back." Shown: 11.9 mm glide, 33° rotation, 47 mm between the front teeth (reported for
  healthy adults: glide 11.9–12.3 mm — Travers et al. 2000; rotation 32–34° — Mapelli et al. 2009; normal opening
  40–50 mm. Read in abstracts / secondary citations, not the full papers).
- Forwards ("both lateral pterygoids pull") 8 mm; side to side 10 mm: "moving to the left the left condyle mostly turns in
  place, the right one glides forwards" (published means about 9 mm each; ranges differ by source). The small sideways shift
  of the working condyle (Bennett movement) is **not** shown.
- Muscles: masseter and temporalis lengthen as the mouth opens and shorten to close it. The rear fibres of temporalis also
  pull the jaw back — not mentioned.
- Posselt's envelope: drawn from our motion (schematic limits, not a patient's).
- Computed on the model: the glide path follows the model's own articular eminence, leaving the disc its thinnest 1.1 mm;
  the model's eminence is rather flat (3 mm drop). The disc keeps its shape (in life it also deforms), and the tissue behind
  it is not drawn.

## Procedures: changes on 2026-12-25 — PLEASE REVIEW
- Instruments are now modelled ones: aspirating syringe with cartridge (30 mm needle drawn as the block needs), No. 15
  scalpel, straight elevator, lower premolar forceps (handles out of the mouth), high-speed handpiece with round bur,
  straight surgical handpiece, Molt No. 9 periosteal elevator, broad (Minnesota-like) retractor, Lucas curette, Frazier
  suction, needle holder, curing light, K-files. Handles are a little smaller than life.
- Caldwell-Luc: the flap is now peeled off the bone from the incision upwards with the elevator at the peeling front, and
  held up by the retractor in front of its raw side; the back release lies just in front of the zygomatic buttress;
  window 8 × 6 mm, 7 mm from the nearest root and from the foramen, 3 mm above the incision.
- Root canal (public since 2026-12-26): the crown is now really opened. Drawn by rule, not measured: enamel 1.6 mm
  thick at the walls, an oval access (a textbook lower-molar outline is more of a trapezoid/triangle, wider mesially), a chamber
  floor with **two** canal openings joined by a groove — the 3D model only has one mesial and one distal canal, whereas
  most lower first molars have two mesial canals (three canals in all). The steps say so in a note (owner's OK, 2026-12-26).
- Filling: same clean walls and floor (dentin in the lowest 0.5 mm, enamel above); shape and depth unchanged.
- Extraction: gauze is a folded pad pressed between 34 and 36.
- In steps seen from above, the upper jaw is left out (`omit: 'upper'`).
- Jaw film (on the jaw guide page): "It turns and glides", "Moved by muscle: temporalis, masseter, digastric", "Wired by nerves:
  the trigeminal nerve, from brainstem to teeth". The lateral pterygoid is not visible from this side and not named.

## Step player + instrument pictures (2026-12-26) — PLEASE REVIEW
- One line per instrument on what it is for: `src/surgery/instruments.ts` (syringe, No. 15 scalpel, periosteal elevator,
  retractor, forceps, straight elevator, high-speed and straight handpiece, burs, curette, suction, needle holder, curing
  light, files). General textbook knowledge, no single source.
- A few words on what is happening while a step plays: `WORDS` in `src/atlas/player.ts`.
- "See inside" shows the nerves of the atlas model (upper alveolar nerves are schematic in thickness and course).

## Dental implant in place of 36 (2026-12-26) — published 2026-12-26 after the owner's "they look good"; points below kept for a later read-through
Text in `src/surgery/implant.ts`. An AI reviewer (not a clinician) read all text against sources and looked at all pictures; its clinical findings
are fixed. Now backed by a source linked on the page: 2 mm to the nerve canal, drill tips 0.4–1.5 mm deeper than the mark (PMC8470513), 1.5 mm to a
neighbouring tooth (Straumann), 1.5 mm of bone on the cheek side (ITI), drilling near the nerve does not hurt more (trial, PMC6203906), stability
lowest at about 2–6 weeks, numb lip = emergency, removal best within 36 hours (24421983, PMC4306320; a few cases only), risk factors of
peri-implantitis (29926484).
**From general textbook knowledge — please confirm or correct:**
- the patient check in step 1 (medicines acting on bone, radiation, diabetes, smoking, gum disease, growing jaw); one antibiotic dose before
  surgery "national guidelines differ"; 1 mm of bone on the tongue side;
- incision: mid-crestal in firm gum with short releases on the cheek side only; the front release short because of the mental nerve;
- drills 2.2 / 2.8 / 3.5 / 4.2 mm for a 4.8 mm implant (differs between systems); direction pin and X-ray after the pilot drill;
- insertion torque "often about 35 Ncm", and backing out when it is reached too early;
- one-stage healing with a healing cap; stitches out after 7–10 days; crown in the lower jaw after about two to three months;
- calling the patient about 6 hours after surgery; loose crown or screw versus a moving implant;
- tongue-side perforation: bleeding in the floor of the mouth can block the airway.
- 3D: healed ridge (smoothed), gum and implant are schematic; the distances (5.3 mm to the nerve, 3.0 mm to 35, 3.7 mm to 37) are measured on
  this model only. The first version showed 3.6 / 2.6 / 3.1 mm: it had measured to a side branch of the nerve and slantwise to the teeth.
- New lines on instruments (implant drills, driver, implant, healing cap, contra-angle handpiece): `src/surgery/instruments.ts`.

## Root-end surgery (apicoectomy) of 23 (2026-12-26) — published 2026-12-26 after the owner's "they look good"; points below kept for a later read-through
Text in `src/surgery/apical.ts`. An AI reviewer (not a clinician) read all text against sources and looked at all pictures; its clinical findings
are fixed. Backed by PMC7409012, the RCS England guideline 2020, Kim & Kratchman 2006 and a flap review (PMC12395577), all linked on the page:
about 3 mm cut off with little or no bevel, curettage, epinephrine and the wait of about 15 minutes, methylene blue, micro-mirror, ultrasonic
cavity of at least 3 mm, MTA, stitches out after 5–7 days, X-rays once a year for up to four years, success figures with their conditions.
**Please check:**
- **the flap shown (submarginal, in the firm gum) is one choice among several**: many guidelines prefer a cut along the base of the papillae at
  front teeth and some authors no longer advise the one shown. The text says so; is it still the one you want to show?
- why 3 mm: most side branches lie in the last few millimetres (often quoted: 98 % of them; we did not check the original study);
- window drawn 4.8 mm wide; reviews give about 3–4 mm for microsurgery, the text says so;
- general knowledge without a source: needle level with the root tip, the hollow fills with a blood clot, not pulling the lip afterwards,
  a numb spot, scar.
- 3D: inflamed tissue, canal, old root filling and flap are schematic; 3.5 mm to 22, 3.7 mm to 24 are measured on this model only.
- New lines on instruments (ultrasonic root-end tip, micro-plugger): `src/surgery/instruments.ts`.

## Impacted lower wisdom tooth 38 (2026-12-26) — published 2026-12-27 after the owner's "yes publish the wisdom tooth"; points below kept for a later read-through
Text in `src/surgery/wisdomTooth.ts` (replaces the hidden old version `third-molar`). An AI reviewer (not a clinician) read the text against sources; its corrections are in (indication, consent and coronectomy as an
alternative, limits of ibuprofen, calling the patient after about 6 hours, bleeding, chlorhexidine, no air turbine, antibiotics). Two
AI reviewers also went through all pictures; fixed: order and course of the cut, scalpel, bur, retractor and elevator positions, the crown's
way out past the gum, nerve colours (nerves only with "See inside" while operating), cameras. No clinician has seen it yet. **These come from general knowledge, no source found — please check:**
- the chosen technique: envelope flap (cut along 37, then backwards and outwards, no relieving cut), crown cut off at the neck, crown out
  first, roots forwards into its space; a hole for the Cryer elevator;
- the bur cuts about three quarters through and from the cheek side (only teaching notes found); the cut is made wider at the top; cooling;
- buccal nerve injection as a second injection; numb lip as the sign that the block has reached the nerve; testing the gum on both sides;
- a small healthy root tip near the nerve may be left; no levering against 37; cleaning the socket gently near the nerve;
- first stitch right behind 37, one or two further back; warning signs to come back for; check after about a week;
- 3D: the tooth of the model was moved clear of the nerves earlier; distances (1.2 mm to the nerve in the jaw, about 5 mm to the lingual
  nerve) are those of this model, not typical values. In people the lingual nerve is often closer.

## Lower first molar taken out by dividing its roots, 36 (2026-12-27) — published 2027-01-01 (owner: "yes publish it"); points below kept for a later read-through
Text in `src/surgery/sectionedMolar.ts`. An AI reviewer (not a clinician) read the text against open sources; its corrections are in (emergency signs,
throat protection, testing the anaesthesia, where the elevator rests, ibuprofen, dry-socket timing, source titles). A second AI reviewer
went through the pictures (scalpel path, cut faces, depth of the cut, labels). No clinician has seen it yet. The textbook in the source list
(Hupp) could not be opened: nothing was checked against it. **Please check:**
- the version shown is without a flap; many textbooks lift a small envelope flap and take off a little crestal bone (said in the text);
- back half first, then the front half (sources differ; said in the text);
- no source found: forcing the split breaks the crown off above the roots; a smooth round tip means complete and a flat break means a
  piece is left; a forgotten tip can stop healing; chips can become infected; pushing towards the tip can drive a piece deeper; a stitch
  only with a flap, a gaping wound or lasting bleeding; probing the gum to test the anaesthesia;
- 3D: 11 mm from the biting surface to the fork is measured on this model only.
- Also changed on 2026-12-27 in the published wisdom tooth text: trouble breathing or swallowing and heavy bleeding now say "call the
  emergency services" instead of "come back at once".

## Sinus lift with an implant, 26 (2026-12-27) — published 2027-01-01 (owner: "yes publish it"); points below kept for a later read-through
Text in `src/surgery/sinusLift.ts`. An AI reviewer (not a clinician) read the text against open sources; its corrections are in (height of the artery
with little bone left, when to contact the clinic, emergency signs, antibiotics, size of tears, short implants, source titles). A second AI
reviewer went through the pictures. No clinician has seen it yet. StatPearls and the full Cochrane text could not be opened. **Please check:**
- implant in the same session with 4 mm of bone; the limits between small lift, short implant and this operation (sources differ);
- tears: membrane up to about 10 mm, larger ones stopped and repeated after some weeks (expert survey);
- antibiotics: presented as disputed; 6 months of healing before the crown; membrane over the window: benefit unclear (said in the text);
- three injections (behind the molars, cheek side, palate); the implant is closed with a flat screw under the gum;
- from general teaching, not found in the sources read: fever and eye signs in the emergency line, the width of the bone, the lining moving
  with the breath, the order of lifting, no nose-blowing and no straws for 1 to 2 weeks;
- instruments (`src/surgery/instruments.ts`): the sinus elevator is drawn with the shape of a plugger (said there);
- 3D: sinus, 4 mm of bone, lining and graft are schematic; the window's lower edge is about 2 mm above the floor (the text says about 3 mm).

## Coronectomy, 38 (2027-01-01) — DRAFT, hidden: PLEASE REVIEW before publishing
Text in `src/surgery/coronectomy.ts`, questions in `questions.ts`. An AI reviewer (not a clinician) read the text against the sources listed there; its
corrections are in. No clinician has seen it yet. Open it with `https://odont.app/?drafts` → Surgeries. **Please check:**
- who it is for and the list of "not suitable" (loose or dissolving roots, large cyst, flat along the canal, 37 to be moved by braces,
  weak immunity, radiotherapy, medicines acting on bone);
- numbers: nerve injury 0.6 % and 6.5 %, for good 0.13 % and 1.18 %; roots come loose in about 6 in 100; they move up about 3 mm in the first year;
- depth of the stump: sources say 2–3, 3 or about 4 mm below the bone; **the model shows about 7 mm** because its tooth sits deep (said in the step);
- how deep the crown is cut: through the pulp chamber and a little beyond, then split;
- nothing on the opened pulp; antibiotics without an agreed rule; X-ray and check-ups (7–10 days, 6 months, a year);
- from general teaching, not found in the sources read: loose roots lose their blood supply, pulling loosens roots, the space fills with blood,
  the look of enamel and dentin;
- 3D: 38 is turned more upright (48°) and has longer roots than in the atlas, because a tooth lying flat is a reason not to do this. The step says "more upright".

## Closing a hole into the sinus, 26 (2027-01-01) — DRAFT, hidden: PLEASE REVIEW before publishing
Text in `src/surgery/sinusClosure.ts`, questions in `questions.ts`. No clinician has seen it yet. Open it with `https://odont.app/?drafts` → Surgeries.
An AI reviewer checked the text against the sources (14 corrections, all in), another looked at the pictures. Please look at:
- size: about 2 mm or less usually heals, over 5 mm is closed, in between judgement (sources give 2, 3–5 and 5 mm as the limit);
- closing within one or two days; not when the sinus is ill or the gum torn and swollen;
- nose test: not needed when the hole can be seen; once, gently, mouth open, when in doubt;
- trimming the palate edge (sources describe it for old fistulas and for cheek flaps in general; for a fresh socket it is a choice);
- thread: one that dissolves, or silk out after about 10 days; antibiotics: no common guideline, left open;
- advice: two weeks, no flying, diving, wind instruments or heavy exercise; seen within the first days and at about two weeks;
- from general knowledge, not found in a source: the parotid duct's opening near the upper molars, no nose test after closing, "count what was already given";
- schematic: sinus, hole (5.8 mm), the fold, how the flap stretches (48 % longer, mostly at the cut periosteum). The tooth 26 in this model is broader than average.

## Opening and draining an abscess, 36 (2027-01-01) — DRAFT, hidden: PLEASE REVIEW before publishing
Text in `src/surgery/abscessDrainage.ts`, questions in `questions.ts`. No clinician has seen it yet. Open it with `https://odont.app/?drafts` → Surgeries.
**Please check:**
- the list of danger signs that mean "straight to hospital", and the line that no fever does not mean no danger;
- where to numb: nerve block plus buccal nerve, or in front of and behind the swelling, never through it;
- the cut: 1–2 cm, No. 15 or 11, near the softest point, to the bone (most of the technique comes from one source, the MSD Manual);
- the clamp: in closed, opened in the depth, out open, again in another direction;
- drain: up to about 1 cm wide, to the bottom of the hollow, a short end outside, one stitch through healthy tissue; not every small abscess needs one; the sources differ on when it comes out (1–2 days, 2–7 days, when dry);
- antibiotics only when the infection spreads, the patient is unwell or has weak defences, or the pus could not be let out. Sources differ: the MSD Manual
  gives one unless the infection is very localised;
- no source gave a safe distance in millimetres to the mental nerve (in the model the cut is 10 mm away). From general teaching, not found in a source:
  cut along the fold, lengthen it backwards, never into the cheek (facial artery and vein), "usually needs a cut as well", vitality test against a gum abscess,
  latex allergy, buccal nerve 2–4 mm deep;
- an AI reviewer (not a clinician) read the text against the sources; its 14 points are in;
- 3D: swelling, pus, its way through the bone and the fold of the cheek are schematic.

## "What if it goes wrong?" (2027-01-01) — DRAFT, hidden: PLEASE REVIEW before publishing
`src/surgery/trouble.ts`: for each surgery 1–6 questions such as "What if a root tip breaks off?" with the meaning, what to do in order, and what never to do.
They appear under "Step details", only after the app was opened once with `https://odont.app/?drafts`. **Every entry needs the owner's eye.**
An AI reviewer (not a clinician) checked them against open sources; its 16 corrections are in, and each card names its sources. From general reasoning, not found in a source:
no wax into the nerve canal, saline (not hypochlorite) when the pulp floor is open, no filling of the canal on the day of a hypochlorite accident.

Open question: the published Caldwell-Luc says "the wound is never closed with the root tip still in the sinus". Sources allow stopping and planning a second operation.

## Explained words and injection points (2027-01-01) — PLEASE REVIEW
Asked for by the owner. Reviewed by an AI agent against open sources (MSD/Merck Manual, PMC, CDE World); its findings are fixed.
- `src/atlas/glossary.ts`: about 120 short explanations (what it is, how it looks). Structures the 3D model does not have
  (septa, periosteum, periodontal ligament, follicle, vein plexus) say so in the box.
- `src/surgery/injections.ts`: per injection where the needle goes in, the target, what goes numb. Worth a close look:
  - nerve block: 6–10 mm above the biting surface, 20–25 mm deep, bone contact, back 1 mm, aspirate; no bone → do not inject;
  - posterior superior alveolar block: about 16 mm, 10–14 mm in small patients; infra-orbital block over the **first** premolar
    (the Merck Manual enters above the second);
  - the root-end surgery text also mentions a little solution on the palatal side: not drawn.
- The blue spreading along the nerves is schematic (distance from the target, not a simulation).

## "Test yourself", levels, voice (2027-01-01) — PLEASE REVIEW (live)
- `src/surgery/questions.ts`: about 50 questions for the nine public procedures. Every answer comes from the text of its step;
  checked by a second reader (AI, oral-surgeon view), corrections applied. "What comes next?" is made from the checked steps
  and safety rules (`src/surgery/turn.ts`); orders that other surgeons also use are left out there.
- `src/surgery/library.ts`: level per procedure (Basic / Advanced / Specialist): a rough guide, please correct.
- The voice (computer-made, American woman) reads exactly the text of each step. All 112 recordings were heard by a speech
  recogniser: no wrong numbers or tooth names; some Latin words may still sound a little off. Tell us which ones.

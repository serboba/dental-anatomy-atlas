# Surgeries: how agents build them

Goal: dental / oral surgery walkthroughs a student can follow step by step on the real atlas model — every step
showing the right structures from the right side, in a safe order that is **proven**, not hoped for.

Earlier attempt (hidden prototype `#/surgery`, `src/content/procedures/thirdMolar.ts`) used a separate jaw model and
hand-typed camera coordinates: the agent could not see where things were. This setup fixes that with three tools.

## 1. Ask the model (`npm run scene -- …`)
Node tool over `public/models/head.glb` + manifest (`tools/scene/`). Atlas frame: cm, +x patient's left, +y up,
+z forward; distances printed in mm.

| Command | Use |
|---|---|
| `find wisdom` / `find ian` / `find 38` | ids for names, abbreviations, FDI numbers |
| `info 38` | system, side, size, bounding box, centre |
| `dirs 38` | mesial / distal / buccal / lingual / occlusal / apical unit vectors of a tooth |
| `axis 38 --vs 37` | long axis, tilt, Winter's angle to 37 (mesioangular / vertical / horizontal) |
| `near 38 --mm 3 [--system nerves]` | what lies within N mm |
| `dist 38 lingual_nerve_left` | closest distance + closest points |
| `ray mandible --from 38 --dir buccal@38` | first surface hit along a direction (e.g. buccal bone over 38) |
| `surface mandible --near lm_retromolar_triangle_left` | closest surface point |
| `frame 38 37 --dir buccal+occlusal@38` | camera `{position, target}` framing the refs |
| `shot scene.json [--step N]` | picture of a scene in the real app (needs `npm run build && npm run preview:local`; use ≥ 1200 px width) |

Directions (`src/anatomy/frame.ts`, shared with the app camera): `anterior posterior superior inferior left right`,
tooth-relative `mesial distal buccal lingual palatal occlusal apical` written `buccal@38`, blends `buccal+occlusal@38`,
or a vector `x,y,z`.

## 2. Preview any scene in the app (`#scene=` links)
A guide step (or a whole guide) as JSON in the URL: `/#scene=<url-encoded JSON>&step=N` — shown like a visual guide,
never listed. Step fields (`src/atlas/guides.ts` `StepDef`): `title`, `caption`, `groups` (`label`, `color`,
`ids` / `bases` / `fdi` / `landmarks`), `context` (other systems: on/ghost/off), `frameOn`, and the camera as
`look: "buccal@38"` or an exact `camera: {position, target}` (from `scene frame`). In `?shot` mode the app sets
`window.__odontScene` with what each group resolved to and any `missing` names — `scene shot` prints it.

## 3. Surgeries as checked state machines (`src/surgery/`, `npm run surgery -- …`)
A surgery (`src/surgery/types.ts`) is:
- `state`: what the operator can see (`flap: closed → incised → raised → sutured`, `tooth: inPlace → sectioned → out` …)
- `steps`: each `requires` some values and `sets` others, plus its picture (`scene`), `atRisk` structures (drawn red),
  goal, actions, instruments, risks, pearl. `optional` steps are alternatives (shown in the chart, not the walkthrough).
- `rules`: safety rules in plain words + `when → then` ("bone is only removed under a raised flap").
- `anatomy`: distances the 3D model must satisfy for the pictures to be truthful.

`npm run surgery -- check [id]` checks, in order:
1. structure (variables/values exist), every 3D reference exists, `look` directions parse;
2. the main walkthrough runs start → done with every rule holding;
3. **mutation test**: each precondition is dropped in turn — if no rule then breaks, nothing guards it;
4. the anatomy facts, measured on the model (warnings; `--strict` makes them errors);
5. **TLA+ model check of every possible step order** with poteto's statechart skill (vendored in
   `.claude/skills/statechart`, run via `tools/statechart.sh`, needs Java): every rule must hold in every reachable
   state; a break comes with the shortest bad path. Writes `docs/surgery/<id>/chart.mmd` (Mermaid state chart),
   `report.md` and the generated `.tla`.

`npm run surgery -- shots <id>` renders one picture per main step (`tools/out/surgery/`).

Proven to bite: removing `flap: 'raised'` from "remove bone" makes the check fail with the 1-step path
"remove bone" straight from the start.

## 4. The 3D kit: four checked layers on a discrete surgical field
The state machine (section 3) proves the *order* of steps. `npm run surgery -- kit <id>` proves the *geometry*:
it builds a discrete model of the operating field and checks every step on it, in four layers. Each check is
printed, stored in the kit, and `npm run surgery -- check <id>` reports them per layer (and appends them to
`docs/surgery/<id>/report.md`). Any failed check = non-zero exit.

| Layer | Code | What it decides / proves |
|---|---|---|
| **region** | `tools/surgery/field.ts` | Mandible near the tooth subdivided to ~0.4 mm edges; a soft-tissue shell grown on its *outer* surface; every tissue vertex **owned by one tooth** (geodesic Voronoi from the teeth's gum lines). The flap = a rule-based region of 38's own tissue only (depth from the crest, distal limit, turns buccal, never lingual), closed and hole-filled. The incision = the flap's border minus its base. Proves: flap entirely 38's tissue, one continuous cut, ≥ 1 mm from 37/36's tissue, never on the tongue side. |
| **anatomy** | field + mechanics | Distances: incision ↔ lingual nerve, bone window ↔ IAN / lingual nerve, needle tip ↔ IAN (1–3 mm) and lingual nerve. |
| **mechanics** | `tools/surgery/mechanics.ts`, `peelOf` in `kit.ts` | Collision checks with BVHs. Crown, roots and the whole tooth are rigid bodies; their way out is searched (straight moves × tilts, two-segment release moves) for the path that needs the **least bone**. That bone is the window (only where the raised flap exposes it, lingual plate kept). The whole tooth is blocked on every path → **sectioning is proven necessary**. The needle reaches its target without touching bone or teeth. The flap is **reflected** about its base on arcs (the angle is searched: lifted ≥ 4 mm off the bone window, entering nothing, lying closest to the jaw), creasing sharply at the base and gradually towards where it is only held; each point's turn is held back (smoothly) where its arc would enter bone or a tooth; checks: nothing passed through, the window is open, the window lies clear of the flap base, and the stretch of the tissue (known limit: a sheet turned about one axis over a curved base stretches — a constraint-solved sheet is the next step). Bone removal itself must be justified: the step exists only if no way out without it exists. |
| **visibility** | `tools/surgery/visibility.ts` (fast model) + `src/atlas/seen.ts` (exact, in the app) | Every step names its targets (what it operates on, measured in the middle of its own animation, plus 37 for orientation), each with a **probe** — the exact geometry scored in both models. **seen** = share of the target clearly visible (in the picture, not behind anything solid, not under the card/labels/buttons); **size** = √(visible area / free screen) for surfaces (so edge-on fails), on-screen length for curves. Pass: seen ≥ 60 %, size ≥ 20 % (surface) / 25 % (curve); 37: seen ≥ 15 %, size ≥ 8 % (`seenNeed` in `src/surgery/kit.ts`). The **camera of every step is searched** (directions × distances × centres, never inside bone or teeth) for the best worst score per screen type and stored in the kit (`views`); the app shows exactly that camera. `npm run surgery -- seen <id>` then measures the same probes in the real renderer on phone and desktop → `docs/surgery/<id>/seen.md`; `?seen` in the app URL shows the live scores. The fast model proposes, the renderer decides: `seen <id> --pick` measures the kit's runner-up cameras (`views[].alt`) wherever a step fails and writes the best into the kit (workflow: `kit` → `build` → `seen --pick` → `build` → `seen`). |

The renderer (`src/atlas/SurgeryLayer.tsx`) draws exactly the kit: the dropped source triangles are replaced by the
refined bone patch (window triangles discarded as `bone` rises, in the planned removal order) and the tissue shell
(flap peeled by `aPeel`; the same formula as `flapPoint()` in visibility). Crown/roots are clipped copies moved by
`poseAt()` (`src/surgery/motion.ts`, shared with the mechanics). Kit = `<id>.json` + `<id>.bin` (~2.5 MB).

`SurgeryDef.field` says what to operate on (`tooth`, `neighbours`, `vestibule`, `distal`, `margin`, and `sulcular`: neighbours whose gum MARGIN may be cut — envelope flap; their cheek-side gum joins the flap, never cut across).
`SurgeryDef.visual(state)` maps every checked state to how far each effect has gone (`solid`, `needle`, `numb`,
`incision`, `flap`, `bone`, `cut`, `crownOut`, `rootsOut`, `sutures`). One step forward animates the changed effects
one after another; any other jump cross-fades — so the animation only shows states the model checker proved safe.
`window.__odontSurgery`: `busy()` (animation running), `state()`, `pose({flap: 0.5})` (freeze any in-between state for
a picture), `checks`.

Open a walkthrough: `/#g=surgery-third-molar/1` (not listed yet — waits for the owner's content review).
Video: `node pipeline/record_surgery.mjs third-molar <frames> --phone` (virtual clock, smooth without a GPU), then ffmpeg.
Debugging: `?kitdebug` in the app URL colours the tissue by owner (green = flap, blue = 37, purple = 36) and hides
the model's own gingiva (`SHOT_QS='&kitdebug' npm run scene -- shot …`); env `KIT_DEBUG`, `KIT_PROBE`, `KIT_DUMP`,
`KIT_KEEPALL` print internals of the field/mechanics build.

### Simple (closed) extraction — `SurgeryDef.extraction` (`tools/surgery/extraction.ts`)
No flap, no bone removal: `extraction: { tooth, neighbours }` instead of `field`. The builder proves it:
- **way out**: straight lifts within 30° of the root's long axis (the axis first). The tooth may compress its socket
  wall ≤ 0.5 mm anywhere along the way (luxation widens a socket by about that) and may not go deeper into a
  neighbour than the model's teeth already overlap at rest + 0.1 mm (the atlas teeth interpenetrate at their contacts
  by up to ~0.6 mm — a modelling artefact, reported as a check). 35: straight up along the long axis, ≤ 0.4 mm.
- **loosening**: the largest cheek–tongue rocking (8…1°) about the apical third within the same limits (35: ±3°).
- **bone removal**: the procedure has none, and the check fails if no way out exists (→ a surgical extraction).
- **sulcus**: the release cut = where the tooth meets the gingiva, drawn on the gum's visible edge, all round the neck.
- **socket**: the model has none (bone and gum run straight through every tooth). The builder drops the bone/gum
  triangles inside the tooth, re-cuts the coarse bone finely round the opening (only pieces outside the tooth + 0.5 mm
  stay: `bone.patchPos`), and lines the hole with the root's own surface turned inside out (`extraction.lining`).
- **numbing**: the same IANB needle planning as the flap surgery (`planNeedle`).
Visual keys: `needle`, `numb`, `incision`, `luxate` (two rocks, ends in place), `wholeOut`, `inspect` (the tooth turned
to show its root tip), `away` (put away), `gauze`. One pose function for checks and animation: `extractionPose()`
(`src/surgery/motion.ts`). Visibility uses the same core (`tools/surgery/views.ts` `planViews`): each procedure only
supplies its parts and targets. A target can be `oneSided` (the socket counts only seen from inside).

Lessons from it (apply to every kit):
- `Model.bvh()` builds **indirect** BVHs: a normal MeshBVH reorders the geometry's own triangle list, so drop lists
  written afterwards pointed at the wrong triangles in the app (the third-molar kit hid the wrong gum until 2026-12-09).
- The model's gingiva is one mesh for both jaws and the mouth is closed: drop the upper gum (nearest tooth upper) or
  it hides the lower field.
- The fast model cannot see the app's labels; `views[].alt` always includes the best top-down and the best
  authored-direction view, so `--pick` has real alternatives.
- `window.__odontSurgery.along([x,y,z])` lists what the live renderer draws between the camera and a point.

Open: `/#g=surgery-simple-extraction/1` (not listed yet). Video: `node pipeline/record_surgery.mjs simple-extraction <frames> --phone`.

### Filling (Class I composite) — `SurgeryDef.restoration` (`tools/surgery/filling.ts`)
`restoration: { tooth, neighbours }`. The lower first molars in the model are **three nested shells**: the tooth's
surface, the enamel–dentin junction and the pulp (other teeth are one shell). The builder:
- cuts the biting surface out as a fine patch (the outer shell's triangles in the cavity's column, all split the same
  number of times so carving opens no cracks; each patch vertex keeps the tooth's smooth normal);
- carves the cavity: an oval along the central groove (5 × 2.6 mm), walls rising over 0.35 mm, the floor 0.5 mm into
  the dentin under the central fossa (enamel measured: 1.5 mm) but raised, smoothly, wherever it would come within
  1 mm of the pulp (the model's pulp horns are high: most of the floor ends in enamel);
- checks: walls ≥ 1 mm to the tooth's sides, ≥ 1.5 mm from 35/37, ≥ 1 mm of dentin over the pulp, no undercut
  (every cavity point reached straight down the long axis), the bur reaches the whole floor without touching the
  neighbours, cotton rolls inside no bone or tooth;
- stores the patch (original + carved positions, caries stain, depth, dentin flag, normals), the bur path, the rolls.
The renderer (`RestoredTooth`) draws the tooth without its patch and inner shells, carves the patch as `prep` runs
(stain removed, cut surface darker with depth, dentin yellow), shows the etch gel (blue, then frosty), the bond, the
composite rising in three cured layers (curing light) and the polish. Visual keys: `isolate`, `prep`, `etch`, `bond`,
`fill`, `finish`. Orientation is judged on one neighbour (37).

Lessons: the camera controls had a 3 cm minimum distance, silently pushing close kit cameras back — during a walkthrough
it is now 1 cm (`MIN_DISTANCE_SURGERY`, respected by the search), the near plane is 1 mm; the fast model reads small
targets larger than the renderer, so a camera must pass with a 15 % margin (`PASS` in views.ts).
`window.__odontSurgery.lookAt(eye, target)` puts the camera anywhere for a debugging picture.

Open: `/#g=surgery-filling/1` (not listed yet). Video: `node pipeline/record_surgery.mjs filling <frames> --phone`.

### Listing: `SurgeryDef.status`
- `hidden` — never listed (third molar: kept as the builder's stress test); still opens from its own link.
- `draft` — listed under **Procedures** in the Visual guides menu, and found by search, only in the preview: open
  the app once with `?drafts` (remembered on that device; `?drafts=0` forgets it). The step card says
  "Draft · not yet reviewed, not clinical guidance".
- `reviewed` — listed for everyone. Set it only after the owner has reviewed the text (docs/CONTENT.md).
Procedures get no static SEO pages (`resolveGuides(manifest)` in `src/seo` takes the ordinary guides only).
Menu pictures: `public/shots/guides/surgery-<id>-1.jpg` (480 px wide, taken from the app).

### Root canal treatment of 36 (`tools/surgery/endo.ts`, 2026-12-12)
The tooth mesh of 36 has a pulp shell (chamber + one canal per root). The builder slices the pulp along the long
axis; below the chamber each slice splits into one cross-section per canal, linked bottom-up into centre lines
(mesial and distal). Checked: canal lines inside the pulp; files stop 0.5–1 mm short of the root tips (0.78 / 0.75
mm); the access (elliptical, tapered, from the biting surface to the chamber floor) keeps walls ≥ 1 mm (1.79) and
contains every orifice (straight-line entry); the rubber dam sheet is a heightfield over a polar grid round 36's
neck, draped over the other lower teeth (smoothed, never below them, held at the neck under 36's crown bulge) and
cuts no part of 36. Renderer `EndoTooth`: tooth see-through (`xray`), pulp cleared top-down and gutta-percha raised
bottom-up with clipping planes, access walls clipped from the top while a bur descends, files lowered along the
axis (they work up and down while shaping), dam lowered (see-through while the tooth is). With the dam on there is
no orientation target (the neighbours are under it; `planViews` now allows that). Text is a draft for review.

### Caldwell-Luc (`tools/surgery/antrum.ts`, `tools/surgery/sinus.ts`, 2026-12-12)
A root tip of 26 retrieved from the left maxillary sinus through its front wall. The model has **no sinus** (no free
model does; the maxilla mesh is a solid block), so `sinus.ts` derives one: voxels (0.5 mm) inside the maxilla that keep
a 1 mm wall to its surface and 0.5 mm to the roots, in front no further than the canine/first premolar contact, the
largest connected space, blurred and meshed (surface nets) — 9.4 ml, 32 × 35 × 36 mm (checked against the adult
range; shown as schematic). The builder then:
- grows a soft-tissue shell (mucoperiosteum, 1.3 mm) on the front of the maxilla: a grid along the arch (in front of
  the canine → 27) × height (from the attached gum's top, found by raycasts, to above the infra-orbital foramen);
- cuts the incision 3.5 mm above the attached gum from 23 to 26 (the row is duplicated there, walls on both sides)
  with a vertical release at each end up to the flap's base (a trapezoid flap: no quads across the release, walls
  on both sides; without releases the flap had to ease off towards its ends and stood out like a shelf over the
  window); walls get their own vertex copies with one winding (shared vertices bent the surfaces' shading into a
  dark line before the cut; two windings on the same vertices cancelled their normals into stripes);
- lifts the flap about its top edge just above the foramen: the edge curves with the arch, so **each column turns
  about its own piece of it** (per-vertex pivot + axis, `tissue.hingeP/hingeA`, read by the flap shader with
  `localHinge`), as far as it can without entering bone or a tooth on the way (≤ 160°, folded against the cheek;
  tissue pressed ≤ 0.3 mm against a bump next to its base is allowed). The flap is one piece: its turn changes by
  ≤ 0.13 rad (7.5°) from one column to the next (except across a release) and is eased (an earlier version let one
  blocked column stay flat between columns at 131° — the video showed boxes and gaps);
- the shell thins out over its outer 6 rows/columns (no cut-out edge where it meets the rest of the face);
- searches the bony window: the largest ellipse (short axis ≥ 5.2 mm so the tip passes) in the canine fossa that
  opens the sinus through ≤ 3 mm of bone, keeps ≥ 2 mm from the roots of 23/24/25/27, ≥ 4 mm from the foramen,
  ≥ 3 mm from the nerve trunk, ≥ 3 mm above the incision (closure on sound bone), and is uncovered by the raised
  flap; the maxilla's triangles round it are refined into a bone patch drilled from the centre out (`bone.patchRemoveAt`
  = elliptical radius) with a wall from the rim to the sinus;
- the root tip: the apical 3.5 mm of 26's palatal root (roots separated by connectivity), capped, placed by search
  on the sinus floor 8–14 mm in front of the socket (out of reach through it — the case for the front approach),
  wholly inside the sinus; its way out (lifted off the floor to `fragment.via`, across to just behind the window,
  then out) is checked inside the sinus, and it must fit through the window;
- two injections (`kit.needles`, given in turn while `needle` runs 0 → 1): an infra-orbital block (vestibule over
  24 → just in front of the foramen) and a PSA block (vestibule over 27, up/back/in ~16 mm to beside the nerve),
  searched so each needle's way in is clear of bone and teeth and its syringe clear of the lower jaw;
- the socket of 26 (its roots above the gum line, turned inside out) and the neighbours' roots (shown through the
  bone in the planning view and while the window is cut); the periosteal elevator's path on the flap's free edge,
  the retractor blade on the raised flap (`antrum.tools`).
Renderer `Antrum`: the sinus as a see-through air space in the planning view (the tip glows, drawn last) and as its
lining seen through the window; the window wall, a round bur spiralling out, a curette carrying the tip (put away
before closure), suction during retrieval, elevator and retractor; the socket of 26 and the neighbours' roots. The
tissue shell shows only its outer surface while see-through (`seeOuter`: two layers 1 mm apart gave stripes). The infra-orbital nerve's lip branches lie over the canine fossa in the model (in reality in the flap): the flap
and window steps show the foramen only. `planViews` takes `dirOk` (here: cameras only from in front of the face).

### Dental implant at 36 (`tools/surgery/implant.ts`, 2026-12-26)
The atlas has every tooth, so the gap is made: 36 is not drawn, its socket is closed (schematic). Everything is a grid of
sections across the ridge: station `s` along the arch × angle `th` round a line inside the bone × distance `r`.
- **Healed ridge**: the jaw's own surface at the sides, a smooth crest in the gap, sunk into the bone at its border (no seam);
  the old socket's triangles leave the mandible (`bone.drop`), the ridge is the bone patch.
- **Gum**: ridge + 2.2 mm in the gap, the model's own gum beside it. Traps met: rays from above hit the *upper* gum (closed
  mouth); beside 37 the jaw stands higher than the smoothed ridge; triangles may only be dropped where the shell is solid
  at every corner.
- **Two flaps in one shell**: mid-crestal cut, releases on the cheek side only; every vertex has its own hinge, the tongue
  side eases off to nothing at both ends of the cut.
- **Place of the implant** (4.8 × 10 mm): searched over position and tilt; checked: ≥ 2 mm from the drill's point to the nerve,
  ≥ 1.5 mm to 35 and 37, ≥ 1 mm bone on both sides, shoulder level with the ridge, handpiece clear of the crowns.
- **Drilling** is a cylinder cut out in the bone's shader (`hole`, up to two widths at once) with real walls whose upper edge
  follows the ridge (`rims`). Drill, implant and flap movements: `src/surgery/motion.ts` (`bedAt`, `fixtureAt`).
- `kit.measures` = distances drawn as lines with labels (planning, "See inside"); `kit.trim` = a structure drawn without some
  triangles (here the nerve's branches to the lost tooth).

### Root-end surgery at 23 (`tools/surgery/apical.ts`, 2026-12-26)
Why 23: above the tip of 22 the model's bone ends at the floor of the nose after ~1 mm; round 23's tip there is bone all round.
- **Gum** is a grid (angle round the arch × height). The cut is scalloped in the firm gum, > 3 mm above the margin, with two
  releases; the flap folds up on the same `peelPoint` as the others.
- **Root**: long axis measured on the last centimetre; cut plane 3 mm below the tip, at a right angle. The tooth's own mesh is
  drawn twice with opposite clipping planes (root, tip); the cut face is a ring from the measured outline to the canal.
- **Window** in the bone: the `hole` of the bone shader (as for the implant) with a bowl behind it, its upper edge following the
  bone (`rim`). Checked: bone all round, ≥ 1.5 mm to the roots of 22 and 24, nose and palate not opened, tip and cut face both
  inside, room for the 3 mm ultrasonic tip.
- Inflamed tissue, canal and old root filling are schematic. Renderer: `ApicalParts`; new states `curette, resect, retro, retrofill`.
- `planViews` takes `minRadius` (never closer than this) and prefers to keep the operated spot in the middle.
- Trap: directions of the outline without a point must be filled from the *original* values, not from already filled ones.

### Impacted wisdom tooth 38 (`tools/surgery/wisdom.ts`, 2026-12-26)
Replaces the old `third-molar` (kept hidden). Everything is built as height maps seen from the operator's direction (`Grid`, `loc`, `at`).
- **Flap**: a shell in columns from the cut (margin of 37, then `tail`) to the fold (`foldC`); each column peels on its own frame
  (`peelPoint`). On its way over the jaw's ridge the freed gum is lifted by the smallest amount that keeps it out of bone (`dipOf`, the
  shader's `aBend` along `uLift`). Checked: ≥ 80° open over the tooth, no point in bone or a crown.
- **Opening**: `vol` = what the bur takes (down to the middle of the tooth) ∪ the socket, kept off 37; its wall is a surface net
  (`cavity`), the jaw's triangles are cut along it (`carve`), the taken bone goes away in the order of the bur's path (`aRemove`).
- **Tooth**: cut at the neck (`section`), the cut opens in the shader (`uKerf`) from the cheek and stops short of the tongue side; cut faces
  `cap`; ways out of crown and roots searched and checked against bone and 37.
- **Views**: from the operator's side (`dirOk`); step 2 only from the front, with both injections as targets.

### Lower first molar 36 in two halves (`tools/surgery/sectioned.ts`, 2026-12-27)
- Shared with the simple extraction: `tools/surgery/socket.ts` (gum margin, socket, `bladeWay`: how the scalpel is held round the neck
  without passing through a crown; kit field `blade`).
- **Cut**: the fork of the roots is measured (it slopes); the cut plane runs between the roots; the bur's three strokes (`kerfPass`) stop inside
  the tooth. The groove opens in the shader (`uStroke`). `SPLIT_AT` = moment in `luxate` when the elevator breaks the rest.
- **Ways out**: searched for each half (`sectionedPose`), judged by the pressure on the socket; the whole tooth is tried too, for comparison.
- **At the end** both halves are turned like the pages of a book: cut faces and root tips towards the viewer.
- Trap: the model's teeth are three nested surfaces (outer, dentin, pulp): inside tests must use the outer one only.
- Trap: `dirOk` in `planViews` that is too strict leaves no camera and the build stops (`Cannot read … 'view'`).

### Sinus lift at 26 with an implant (`tools/surgery/lift.ts`, 2026-12-27)
- **Lost tooth**: 26 is taken away, the ridge closed and rounded; `deriveSinus(… lost)` lets the sinus grow down into its place and is then nudged so
  that exactly 4.0 mm of bone are left (the voxel grid alone gives 3.7 or 4.2).
- **Window**: searched on the cheek wall (≥ 1.5 mm from the roots, lower edge 2–4 mm above the floor, under the flap, thin bone). Jaw triangles that
  would hang in the opening are removed.
- **Lining**: every point of the sinus surface has a `rise` and a `delay` (distance from the window); `liftAt` in `src/surgery/motion.ts` is the shared maths.
- **Graft**: real grains (instanced), inner side first; grains between the implant and the viewer (`front`) are left out in "See inside".
- **See inside**: `kit.inside` is a camera of its own (straight from the cheek); steps with `inside: true` open that way (not under `?seen`).
- **Cameras** for steps 1, 2, 4, 5, 7, 9, 10, 11 are set by hand in the builder. `seen`: all ✓ but step 2 on the phone (two of three
  needles a little smaller than the limit; looked at, readable).
- `jawGum` (`common.ts`) now drops loose crumbs under 150 triangles; the older kits get this when they are rebuilt.

### Coronectomy at 38 (`tools/surgery/wisdom.ts`, `stumpBelow` set; 2027-01-01, draft)
- Same builder as the wisdom tooth. `wisdom.pose` turns and moves the tooth (`toothPose`), and stretches its roots; the kit carries the new
  vertices (`tooth.pos`), `useTrimmed` swaps them in, so labels and nerves follow.
- The position was searched: small changes decide whether the crown gets past the gum, how near the nerve is, and what the camera sees.
- **Stump**: `wisdom.stump.slices` are cross-sections of the tooth between the cut and the final depth; `trim` runs through them (clip plane + lid).
- The stump is ground parallel to the cut, until its highest point is ≥ 3 mm below the lower edge of the bone.
- `seen`: all ✓ but step 3 (46 % of the cut in view, as in the wisdom tooth: part of it lies in the fold behind 37; looked at, readable).

### Abscess at 36 (`tools/surgery/abscess.ts`, `src/atlas/AbscessLayer.tsx`; 2027-01-01, draft)
- The model's gum ends level with the root tips and has no fold. A **sheet** is laid over it: a grid over gum and bone with two shapes (flat, swollen),
  its own normals, a fading rounded edge, and a seam along the cut whose points carry how far they move up or down when it opens (`lip`).
- The **hollow** lies between bone and sheet; wall and pus share its points, the pus level falls with `abscessPhase().pus`.
- All timing is in one place: `abscessPhase` (`src/surgery/motion.ts`) → swelling, gap, pus, flow, place and opening of the clamp.
- Checked: cut ↔ mental nerve, clamp ↔ bone (open and closed, both directions), needles ↔ bone/teeth, buccal needle ↔ swelling.
- New instrument: `hemostat` (two halves that turn about y = 2.1, and the joint) in `pipeline/build_instruments.py`.

### Hole into the sinus at 26 (`tools/surgery/closure.ts`, `src/atlas/ClosureLayer.tsx`; 2027-01-01, draft)
- The **flap** is a grid, one curve per column from base to edge. Three curves (lying, turned up, drawn over) are blended by their *directions and
  lengths*, never by points, so it bends and is not squeezed. 21 pictures go into the kit; the app blends neighbours.
- Extra length is put round the row where the periosteum is cut (`SCORE`), which is also where the cut gapes.
- The **surroundings** share the flap's outline and have a `shift` per point: they follow the base down and meet the flap's sides again at the end.
  Without it, slits with bare bone stay open beside the flap.
- The sheet over the bone must be *even* (wide average, lifted clear of the bone). Following the bone's relief made the raised flap fold in two.
- The **socket** is its own shape from the tooth's outline; bone and gum inside that outline are dropped, also long triangles that only cross it.
- After a rebuild without changes to the cameras, keep `views` from the previous json instead of running `seen --pick` again.
- `seen`: all ✓ but size in step 1 and 6 on desktop (24 %, 23 % of 25 %) and the needles in step 2 (small, because all three sides must be in view); looked at.
- `npm run surgery -- check` now also checks that every "Test yourself" question has exactly one right answer.

### Phone layout (fixed 2026-12-26)
On a phone the canvas is only the top 60 % of the screen and the card covers the lowest 46 % of the *screen*. `guideLayout`
(`src/anatomy/camera.ts`) therefore describes the whole screen, and the camera's view offset shows its top part. Taking the
card's height off the canvas instead makes everything small and too high, and hides labels that are in plain sight.

## Instruments, flap and socket (2026-12-25)

- **Instruments** are models (`pipeline/build_instruments.py`, Blender from pip: `pip install bpy`), packed with
  `pipeline/pack_glb.mjs` into `public/models/instruments.glb`. Convention: working tip at the origin, handle along +Y, bent ones
  leave along +Z, centimetres, nodes `<instrument>.<part>`. Draw them with `<Tool>`/`<Part>` from `src/atlas/instruments.tsx`.
  Big ones come from the side opposite the camera or are see-through, so they never hide the step.
- **Peeling flap** (Caldwell-Luc): `peelPoint` in `src/surgery/motion.ts`; the shader in `SurgeryLayer.tsx` uses the same maths.
- **Openings in teeth** (root canal access, filling cavity): `src/atlas/access.ts`. The tooth's surface is cut per pixel in its
  shader (an ellipse round the kit's axis, down to the drilled depth), so the edge is clean whatever the mesh; walls, floor,
  seal and composite are their own smooth meshes whose top edge is measured on the tooth's surface. Do **not** carve the source
  mesh itself: its long thin fissure triangles give saw-tooth edges, and snapping them to the outline opens holes.
- **Rebuilding a kit resets its cameras** to the estimated ones. Run `seen <id> --pick` again, or, if the subject has not moved,
  keep the old `views` from git; then `seen <id>` must be all ✓. Look at the pictures too: a camera can pass and still be too close.
- **Socket** (closed extraction): `src/atlas/socket.ts` builds cuff, walls and clot from the tooth's own cross-sections and trims
  the gum mesh. The cuff follows the model's gum; where the root bulges through that gum, the gum is lifted over it.
- Pictures for the procedure pages, taken mid-action: `node pipeline/procedure_shots.mjs [slug]` (preview must be running).

## Adding a surgery
1. `npm run scene -- find …` for every structure; `near`/`dist` to confirm relations you describe.
2. Write `src/surgery/<name>.ts` (copy `thirdMolar.ts`), add it to `src/surgery/index.ts`.
3. `npm run surgery -- check <id>` until all green; read the chart.
4. Add `field` + `visual`, run `npm run surgery -- kit <id>` until every layer passes (use the suggested cameras).
5. `npm run build`, open every step on desktop and phone and LOOK (also mid-animation with `pose()`).
6. Clinical text → `docs/CONTENT.md` for review; cite sources (paraphrase; never copy NC/ND text).

## Status (2026-12-09)
- Done: scene tool, `#scene=` previews, tooth-relative camera directions, surgery format + checker + statechart,
  impacted lower third molar (9 main steps + 1 alternative), all rules proven over all orders.
- Done (phase 2a): 38/48 re-posed as a **mesioangular impaction** (50° to 37, Winter) in `derived.py` `pose_tooth`;
  the pose was searched by `node tools/scene/fit38.ts` (scores rigid poses: roots inside the mandible, ≥ 1 mm from
  IAN, lingual nerve clear, crown touching 37, below 37's occlusal level). Now 1.7 mm from the IAN, 5.3 mm from the
  lingual nerve; `surgery -- check --strict` passes. Use the same approach to place any other added structure.
- Done (phase 2b): kit + animation layer + step details in the card + video recorder (third molar).
- Done (phase 3, after the owner's review of the first video: 37's gum was cut, numbing not visible): discrete
  field with tooth ownership, mechanics (collisions, least-bone paths, sectioning proven), visibility per layout.
- Done (2026-12-09, after the owner found the third-molar technique uncommon/too complex): the simple extraction of
  35 (8 steps, every layer passes, exact app visibility 34/34); the third molar stays hidden as a stress test.
- Done (2026-12-09): a Class I composite filling in 36 (7 steps, every layer passes, exact app visibility 32/32).
- Done (2026-12-09): Procedures section in the guides menu, gated by `status` (extraction + filling are drafts).
- Done (2026-12-10): owner said "publish all" → extraction + filling are `reviewed` (public); third molar stays `hidden`.
- Next: more simple procedures (e.g. an upper extraction, a fissure sealant,
  a scaling step), then flap designs, apicectomy, implant placement.

## Step player, see inside, instrument pictures
- `src/atlas/player.ts`: the step as one timeline (effects in `VISUAL_ORDER`); `SurgeryLayer.tsx` plays it, `StepPlayer.tsx`
  shows play / drag / "See inside". New effect → add its words in `WORDS` there (TypeScript insists).
- "See inside" thins bone and gum (`solidity()`), shows `nervesOf(fdi)` with names, and turns the operated tooth
  see-through where the kit has an inside (`inside()`).
- Instrument pictures: `node pipeline/instrument_shots.mjs` → `public/shots/instruments/`; names in the steps are matched to
  pictures and a one-line purpose in `src/surgery/instruments.ts`.

## Injection points and explained words (2027-01-01)
- `SurgeryDef.injections` (`src/surgery/injections.ts`), in the order of the kit's `needles`: name, where it goes in, target, nerves.
  `InjectionPoints` (`SurgeryLayer.tsx`) draws entry dot, way, target ring, the solution and the nerves going numb; the
  card lists them by number (`Injections` in `StepPlayer.tsx`, tap = show that one). In this step the camera keeps its direction but
  moves to the tightest picture with every entry, every target, the treated tooth and the numb teeth beside it (`CameraRig`). It is an
  overview, so `seen` asks for a smaller size there (`seenNeed(…, overview)` in `kit.ts`); the visible share stays ≥ 60 %.
- Numb teeth turn blue, the treated one too (`numbed()` in `SurgeryLayer.tsx`), until the work starts.
- Words: add to `TERMS` in `src/atlas/glossary.ts`; `npm run glossary -- -v` shows every place a word is underlined (watch for
  other meanings: limit with `only`). `show` points at model structures, landmarks, `userData.seen` tags or kit places.

## Library plan (researched 2027-01-01)
Open sources we may build on (credit them, write our own words): *Oral and Maxillofacial Surgery for the Clinician* (Springer/AOMSI
2021, CC BY 4.0, https://link.springer.com/book/10.1007/978-981-15-1346-6), InTech *A Textbook of Advanced Oral and Maxillofacial
Surgery* 1–3 (CC BY 3.0), CC BY articles on PMC; what a graduate must know: ADEE *Graduating European Dentist* (CC BY 4.0).
Never take a drug dose from one source (the Springer text and its own table disagree on articaine).

Next, by need × how hard to picture × how close to our model (our judgement): 1 surgical removal of a retained root · 2 incision and
drainage of an abscess · 3 upper molar extraction with an opening into the sinus, closed with a buccal flap · 4 flap designs and
suturing · 5 crown lengthening · 6 coronectomy (reuses the wisdom tooth) · 7 exposing an impacted canine · 8 cyst: take out or
open · 9 biopsy · 10 frenectomy · 11 alveoloplasty and tori · 12 free gingival graft.

Where sources disagree (for the owner): size of a sinus opening that needs closing (2, 3–5, 5 mm); flap releases diverging or
parallel; how long a drain stays (1–2 days to 7); coronectomy depth below the bone (2–4 mm) and flap; time to the final crown
after crown lengthening (3 weeks to 6 months).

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

## 4. Animation: the 3D kit and visual states (`src/surgery/kit.ts`, `src/atlas/SurgeryLayer.tsx`)
`npm run surgery -- kit <id>` measures a **kit** on the model → `public/models/surgery/<id>.json`:
- the **flap** is the model's own gingiva: vertices in the flap region (buccal of the crest from behind the tooth
  to the mesial line angle of 37) carry a bend weight; the shader turns them about the flap base; triangles that
  straddle the cut tear open → the incision. Upper gingiva is left out (blocks the view).
- **incision** line (distal on the crest → buccal turn, sulcular along 37, mesial release), **bone window**
  (ellipsoid discarded from the mandible in the shader; lingual plate kept), **section plane** through the tooth
  (crown/roots as two clipped copies), **delivery paths**, **sutures**.
- with checks: incision ≥ 3 mm from the lingual nerve, window ≥ 2 mm from it and ≥ 1 mm from the IAN, no lingual
  plate removed.

`SurgeryDef.visual(state)` maps every checked state to how far each effect has gone (`solid`, `incision`, `flap`,
`bone`, `cut`, `crownOut`, `rootsOut`, `sutures`). Moving one step forward animates the changed effects one after
another; any other jump cross-fades. So the animation can only show states the model checker proved safe.
`window.__odontSurgery.busy()` tells recorders when an animation is running.

Open a walkthrough: `/#g=surgery-third-molar/1` (not listed yet — waits for the owner's content review).
Video: `node pipeline/record_surgery.mjs third-molar <frames>` (virtual clock, smooth without a GPU), then ffmpeg.
Debug the flap outline with `SHOT_QS='&kitdebug' npm run scene -- shot …`.

## Adding a surgery
1. `npm run scene -- find …` for every structure; `near`/`dist` to confirm relations you describe.
2. Write `src/surgery/<name>.ts` (copy `thirdMolar.ts`), add it to `src/surgery/index.ts`.
3. `npm run surgery -- check <id>` until all green; read the chart.
4. `npm run surgery -- shots <id>` and LOOK at every picture; fix `look`/`frameOn`/groups.
5. Clinical text → `docs/CONTENT.md` for review; cite sources (paraphrase; never copy NC/ND text).

## Status (2026-12-08)
- Done: scene tool, `#scene=` previews, tooth-relative camera directions, surgery format + checker + statechart,
  impacted lower third molar (9 main steps + 1 alternative), all rules proven over all orders.
- Done (phase 2a): 38/48 re-posed as a **mesioangular impaction** (50° to 37, Winter) in `derived.py` `pose_tooth`;
  the pose was searched by `node tools/scene/fit38.ts` (scores rigid poses: roots inside the mandible, ≥ 1 mm from
  IAN, lingual nerve clear, crown touching 37, below 37's occlusal level). Now 1.7 mm from the IAN, 5.3 mm from the
  lingual nerve; `surgery -- check --strict` passes. Use the same approach to place any other added structure.
- Done (phase 2b): kit + animation layer + step details in the card + video recorder (third molar).
- Next: procedure animations on the atlas model — incision line on the gingiva surface (points from
  `ray`/`surface`), flap reflection, bone trough (clipping), tooth sectioning and delivery along a path, sutures —
  driven by the state variables, so every animation frame matches a checked state. Then a public "Surgery" section
  (guide-style cards with goal/actions/instruments/risks), and more procedures (simple extraction with forceps
  positions, flap designs, apicectomy, implant placement).

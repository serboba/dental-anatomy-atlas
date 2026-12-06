# Odont — Dental Anatomy Atlas

An interactive 3D atlas of the head and jaws for dental students — free, non-commercial, in the browser.

- **433 structures**: 28 teeth (FDI-numbered), 21 skull bones, 62 nerves, 96 muscles, 60 muscle attachment areas (origins/insertions), 84 vessels, 32 lymph-node groups, 26 facial regions & neck triangles (+ investing fascia), TMJ & ligaments, salivary glands and ducts, tongue, soft palate, gingiva.
- Nerves include everything used in dental anaesthesia: IAN, incisive, lingual, mental, buccal, mylohyoid; maxillary → infra-orbital, PSA, MSA*, ASA*, greater & lesser* palatine, nasopalatine; facial nerve with its 5 branches; IX, X, XI, XII. (*schematic course, labelled in the app.)
- **61 bony landmarks**, incl. computed dental landmarks: mandibular foramen, lingula, coronoid, condyle, mandibular notch, gonion, retromolar triangle, infra-orbital / greater palatine / incisive foramina, maxillary tuberosity, ANS.
- Content scope follows the Anatomical Society *Core Anatomy Syllabus for Dental Undergraduates* (Matthan et al., J Anat 2020). Third molars are approximate copies of the second molars. Not yet included: maxillary sinus, fascial spaces, tensor/levator veli palatini.
- Search by name, abbreviation (IAN, TMJ, V3) or FDI number; per-system Show / See-through / Hide; per-structure hide; isolate; X-ray; view presets.
- Each structure: imported definition (summary + sections) and, where written, a **“For dentists”** note; teeth show roots, cusps and eruption age.

A first **surgery prototype** (impacted lower wisdom tooth removal, 9 animated steps) lives at `#/surgery`. It is not linked from the atlas until its content has been reviewed.

## Run

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # static site in dist/
```

## Deploy

Live at **https://odont.app**. Cloudflare (Worker with static assets, `wrangler.jsonc`) builds and deploys
automatically on every push to `main`. Details, domain, rollback: [`docs/DEPLOY.md`](docs/DEPLOY.md).

## For agents / new contributors

Start with [`CLAUDE.md`](CLAUDE.md), then [`docs/HANDOFF.md`](docs/HANDOFF.md) (status, backlog, how to set up a
new machine). Testing: `npm run preview:local` + `npm run check` ([`docs/TESTING.md`](docs/TESTING.md)).
Project skills for Claude Code live in `.claude/skills/`.

## Code map

| What | Where |
|---|---|
| Atlas app (public site) | `src/atlas/` — `AtlasApp.tsx` layout, `AtlasViewer.tsx` 3D, `Browser.tsx` search + list, `Details.tsx`, `Toolbar.tsx`, `store.tsx` state |
| Dental notes, tooth facts | `src/atlas/dental.ts` |
| Systems, colours, search synonyms | `src/atlas/systems.ts` |
| Design tokens / rules | `src/styles/tokens.css`, `DESIGN.md` |
| Surgery prototype | `src/App.tsx`, `src/scene/`, `src/content/` |
| Model pipelines | `pipeline/` |

## Rebuilding the head model

Needs Blender ≥ 3.1 (tested 3.6 LTS) and Z-Anatomy’s `Startup.blend`
(inside `Z-Anatomy.zip` from https://github.com/Z-Anatomy/Models-of-human-anatomy).
The `.blend` is opened with embedded scripts disabled.

```bash
blender -b --factory-startup --disable-autoexec Startup.blend -P pipeline/zanatomy_inventory.py -- inv.tsv   # optional: list objects
python3 pipeline/head_selection.py inv.tsv                                                                     # preview selection
blender -b --factory-startup --disable-autoexec Startup.blend -P pipeline/build_head.py -- public/models
```

`head_selection.py` holds the rules (which systems/structures are kept); `derived.py` splits nerve branches (incisive, infra-orbital, facial branches), draws nerves missing from Z-Anatomy along their arteries, and computes dental landmarks; `build_head.py` converts nerve/vessel curves
to tubes, decimates heavy meshes, recentres on the mandible (cm), exports Draco-compressed `head.glb` and
`head.manifest.json` (names, systems, FDI numbers, definitions, landmarks).

The surgery prototype’s model (`jaw.glb`) is built from BodyParts3D with `pipeline/build_jaw.py` (Blender 2.82+).

## Licences & attribution

- **3D models & definitions:** [Z-Anatomy](https://github.com/Z-Anatomy/Models-of-human-anatomy) — **CC BY-SA 4.0**, derived from
  [BodyParts3D](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/) © DBCLS (CC BY 4.0). Definitions are based on Wikipedia (CC BY-SA).
  Because of share-alike, **`public/models/head.glb` and `head.manifest.json` are distributed under CC BY-SA 4.0**.
- “For dentists” notes and tooth facts were written for this atlas from standard dental anatomy and should be reviewed.
- Surgery prototype content: paraphrased from RCS England 2020 and open-access papers (see in-app sources).
- Educational use only — not a clinical guideline.

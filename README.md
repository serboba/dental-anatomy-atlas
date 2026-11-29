# Dental Anatomy Atlas

An interactive 3D atlas of the head and jaws for dental students — free, non-commercial, in the browser.

- **253 structures**: 28 teeth (FDI-numbered), 21 skull bones, 30 nerves (trigeminal V1–V3 with inferior alveolar, lingual, mental, buccal; facial, chorda tympani, hypoglossal), 74 muscles (mastication, floor of mouth, facial), 80 vessels, TMJ & ligaments, salivary glands, tongue, gingiva.
- **46 bony landmarks** (mental foramen, mylohyoid line, pterygoid plates, foramen ovale/rotundum/spinosum …).
- Search by name, abbreviation (IAN, TMJ, V3) or FDI number; per-system Show / See-through / Hide; per-structure hide; isolate; X-ray; view presets.
- Each structure: imported definition (summary + sections) and, where written, a **“For dentists”** note; teeth show roots, cusps and eruption age.

A first **surgery prototype** (impacted lower wisdom tooth removal, 9 animated steps) lives at `#/surgery`. It is not linked from the atlas until its content has been reviewed.

## Run

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # static site in dist/
```

## Deploy (Cloudflare Pages)

Connect the GitHub repo in Cloudflare → Workers & Pages → Create → Pages → *Connect to Git*:

| Setting | Value |
|---|---|
| Framework preset | Vite (or None) |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Environment variable | `NODE_VERSION = 20` |

Every push to `main` redeploys.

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

`head_selection.py` holds the rules (which systems/structures are kept); `build_head.py` converts nerve/vessel curves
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

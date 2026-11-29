# Dental Surgery Atlas

An interactive 3D visual dictionary of dental surgery for students. First procedure:
**surgical removal of an impacted lower wisdom tooth (38, mesioangular)**.

- **Explore anatomy** — rotate/zoom the jaw, click any structure for a description and its clinical relevance, toggle layers (visible / see-through / hidden).
- **Procedure** — 9 animated steps (assessment → anaesthesia → incision → flap → bone removal → sectioning → elevation → debridement → closure), with instruments, structures at risk (pulsing red) and clinical pearls.
- Shareable deep links: `?mode=procedure&step=5`, `?select=lingual_nerve`.

## Run

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # static site in dist/ (host anywhere: GitHub Pages, Netlify, …)
```

## Where things live

| What | Where |
|---|---|
| Medical text (glossary) | `src/content/anatomy.ts` |
| Procedure steps, camera views, sources | `src/content/procedures/thirdMolar.ts`, `src/content/views.ts` |
| 3D scene | `src/scene/` — `Viewer.tsx` (composition), `ThirdMolar.tsx` (sectioning), `Mucosa.tsx` (flap), `cutMaterial.ts` (bone drilling shader), `Nerves.tsx`, `Instruments.tsx` |
| Model build pipeline (Blender) | `pipeline/` |

A procedure step only declares target values for six surgery parameters
(`incision`, `flapOpen`, `boneRemoved`, `crownSectioned`, `crownOut`, `rootsOut`, `sutured`);
the viewer animates toward them, so stepping backward works automatically.

## Rebuilding the 3D model

Requires Blender (tested with 2.82).

```bash
blender -b -P pipeline/build_jaw.py -- pipeline/source pipeline/source/parts.tsv public/models/jaw.glb
mv public/models/jaw.meta.json src/scene/data/meta.json
blender -b -P pipeline/landmarks.py -- public/models/jaw.glb src/scene/data/landmarks.json
pipeline/shot.sh "?mode=procedure&step=5" /tmp/shot.png   # headless screenshot (dev server on :5199)
```

- `build_jaw.py` — merges BodyParts3D parts, straightens the head pitch, **derives the wisdom tooth from 37** (BodyParts3D has no third molars) and places it as a mesioangular impaction (`IMPACTION` tunables).
- `landmarks.py` — ray-casts the real mandible to place the inferior alveolar canal, lingual / long buccal / mental nerves, external oblique ridge and the mucosa sheet used for the flap.
- `remote_unzip.py` — fetches single files out of the large BodyParts3D zip via HTTP range requests.

## Accuracy & content

Content is paraphrased from the sources listed in the app (RCS England 2020 *Parameters of care*,
and open-access PMC papers). Items marked **[verify]** are standard teaching not spelled out in the
fetched sources. The wisdom tooth, nerve courses and flap are **schematic**. This is a learning aid,
not a clinical guideline.

## Licences / attribution

- 3D anatomy: **BodyParts3D**, © The Database Center for Life Science (DBCLS), licensed **CC BY 4.0** — https://dbarchive.biosciencedbc.jp/en/bodyparts3d/
- Several cited papers are CC BY-NC / NC-ND: their text is not reproduced, only paraphrased and cited.
- Intended for free, non-commercial educational use.

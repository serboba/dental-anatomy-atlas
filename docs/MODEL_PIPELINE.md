# 3D model pipeline

Two independent models:

| Model | Used by | Source | Built with |
|---|---|---|---|
| `public/models/head.glb` + `head.manifest.json` | the atlas (public site) | Z-Anatomy (CC BY-SA 4.0) | Blender **3.6** + `pipeline/build_head.py` |
| `public/models/jaw.glb` (+ `src/scene/data/*.json`) | surgery prototype `#/surgery` | BodyParts3D (CC BY 4.0) | Blender **2.82+** + `pipeline/build_jaw.py` |

Only rebuild when the content changes; the built files are committed.

## Atlas model (head.glb)

### 1. Get the tools (temporary, ~1.6 GB — delete afterwards)
```bash
W=$(mktemp -d)   # or a scratch dir
cd $W
curl -L -o b.tar.xz https://download.blender.org/release/Blender3.6/blender-3.6.23-linux-x64.tar.xz
tar -xJf b.tar.xz && rm b.tar.xz            # → blender-3.6.23-linux-x64/blender
curl -L -o z.zip https://raw.githubusercontent.com/Z-Anatomy/Models-of-human-anatomy/master/Z-Anatomy.zip
unzip -j z.zip 'Z-Anatomy/Startup.blend' && rm z.zip   # 307 MB .blend (needs Blender ≥ 3.1)
B=$W/blender-3.6.23-linux-x64/blender
```
Blender 2.82 cannot open it. **Always** pass `--factory-startup --disable-autoexec`: the .blend is
third-party and could contain auto-run Python (an auto-mode safety classifier blocked opening it without).
Tip: `pipeline/remote_unzip.py <url> <out_dir> <names…>` extracts single files from a remote zip via HTTP
range requests (used for BodyParts3D; saves downloading 100+ MB archives).

### 2. Build
```bash
cd /path/to/repo
$B -b --factory-startup --disable-autoexec $W/Startup.blend -P pipeline/build_head.py -- public/models
# expect: "DERIVED 32 objects … landmarks 15" and "EXPORTED … structures 433 … landmarks 61"
npm run build && npm run preview:local & npm run check
```
Optional inspection helpers: `zanatomy_inventory.py` (dump all objects → TSV; then
`python3 pipeline/head_selection.py inv.tsv` previews the selection without Blender), `zanatomy_probe.py`
(custom props/text blocks), `zanatomy_splines.py` (lists the splines/branches of nerve & artery curves).

After every build (and after re-applying snapped landmarks) run `node pipeline/fix_manifest.mjs`: it corrects
source-data errors found in the factual audit (a swapped left/right label, wrong names, landmarks far off the bone)
by measuring `head.glb` (`pipeline/glb_meshes.mjs` decodes the Draco meshes in Node). It is idempotent.

### 3. What the scripts do
- **`head_selection.py`** — which Z-Anatomy objects are kept and into which system:
  head-region objects (collection path contains `Main divisions/Head`) plus some neck structures
  (`NECK_KEEP`); peripheral cranial nerves only; vessels limited to the face/jaw territory
  (`VESSEL_KEEP`/`VESSEL_DROP`, no brain arteries); soft tissue/glands/ducts (`SOFT_KEEP`); lymph node groups
  (`LYMPH_KEEP`); TMJ joint parts; muscle origin/insertion patches named `Muscle.o1l`/`.el`
  (`ATTACH`, `ATTACH_KEEP`) → system `attachments`; facial regions & neck triangles + investing fascia
  (`REGION_KEEP`) → `regions`; teeth split from bones. 2-vertex `.j` objects are label anchors → landmarks
  (`LANDMARK_KEEP`). `EXCLUDE` drops brain, eye, ear, nasal cartilages etc.
- **`derived.py`** — fills dental gaps:
  - Splits nerve curves by spline: IAN spline reaching the midline → **incisive nerve**; maxillary trunk split
    at the infra-orbital canal → **infra-orbital nerve** (+ terminal branches); facial nerve splines classified
    by end point → **temporal / zygomatic / buccal / marginal mandibular / cervical branches**.
  - Draws missing nerves: **greater palatine** along descending + greater palatine arteries, **nasopalatine**
    along the septal sphenopalatine branches; **PSA** (maxillary trunk → beside the PSA artery → 8/7/6 apices),
    **MSA, ASA** (from inside the infra-orbital canal, kept inside the maxilla by `inside()`), **lesser palatine**
    schematically (manifest `note: 'schematic'`, shown in UI).
  - Redraws the **lingual nerve** anterior-medial to the IAN (source runs it behind), and adds the
    **pterygomandibular raphe** (hamulus = lowest sphenoid vertex → back of the mylohyoid line), both schematic.
  - **Third molars** 18/28/38/48: `copy_tooth()` of the second molar, 90 %, shifted one tooth back
    (`note: 'added'` → "Approximate model" in the UI).
  - `PLACED`: label landmarks whose source anchor is far off get a computed position (pterygoid hamulus).
  - Computes landmarks (manifest `computed: true`): mandibular foramen (IAN entry), lingula, coronoid,
    condyle, mandibular notch, gonion, retromolar triangle, infra-orbital / greater palatine / incisive
    foramina, maxillary tuberosity, ANS; snapped to the bone surface.
- **`build_head.py`** — evaluates/converts curves to tube meshes (nerve radius ≥ 0.8 mm, vessels ≥ 0.7 mm),
  transforms to the **atlas frame** (cm; centred on the Z-Anatomy mandible bbox; Blender Z-up → glTF Y-up;
  +X = patient's left, +Y up, +Z anterior), clips everything below `NECK_CLIP = -9 cm`, decimates meshes
  > 7000 verts, exports Draco-compressed GLB (no materials; colours come from `src/atlas/systems.ts`), writes
  the manifest: `id, name, base, system, side, definition, fdi?, note?, attach?` + landmarks
  `id, name, position, definition, computed?`. Definitions come from the .blend's text blocks
  (Wikipedia-based, CC BY-SA), with page-ref artefacts removed; renames occipital "Condylar fossa/canal".

### Adding a structure
1. Find its exact Z-Anatomy name (inventory TSV or `zanatomy_splines.py`).
2. Extend the right regex in `head_selection.py` (check with `python3 pipeline/head_selection.py inv.tsv`).
3. New system? Add it to `SystemId` (`src/atlas/types.ts`) and `SYSTEMS` (`src/atlas/systems.ts`) — an unknown
   system renders grey instead of crashing, but has no layer toggle.
4. Write a "For dentists" note in `src/atlas/dental.ts` and list it in `docs/CONTENT.md` for review.
5. Rebuild, `npm run check`, look at screenshots, commit.

## Surgery prototype model (jaw.glb)
BodyParts3D OBJs for jaw/teeth are committed in `pipeline/source/` (+ `parts.tsv`), so no download is needed:
```bash
blender -b -P pipeline/build_jaw.py -- pipeline/source pipeline/source/parts.tsv public/models/jaw.glb
mv public/models/jaw.meta.json src/scene/data/meta.json
blender -b -P pipeline/landmarks.py -- public/models/jaw.glb src/scene/data/landmarks.json
```
`build_jaw.py` straightens the head pitch (-23°), derives the third molar 38 from 37 as a mesioangular
impaction (`IMPACTION` tunables), recentres on the mandible (cm). `landmarks.py` ray-casts the mandible to
place the IAN canal, lingual/long buccal/mental nerves, external oblique ridge and the mucosa sheet (flap).
`render_check.py` renders quick Cycles previews; `probe.py` prints cross-sections.

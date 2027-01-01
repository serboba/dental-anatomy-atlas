<div align="center">

# Odont — free 3D dental anatomy atlas

**Interactive 3D atlas of the head, jaws and teeth for dental students — in the browser, on phone and desktop.**
Free, non-profit, no ads, no tracking, no sign-up.

### [▶ Open the atlas at odont.app](https://odont.app)

[![Live site](https://img.shields.io/badge/live-odont.app-0b7a75)](https://odont.app)
[![Code: MIT](https://img.shields.io/badge/code-MIT-blue)](LICENSE)
[![3D data: CC BY-SA 4.0](https://img.shields.io/badge/3D%20data-CC%20BY--SA%204.0-orange)](THIRD_PARTY_NOTICES.md)

<img src="docs/readme/atlas-nerve.jpg" alt="Odont: the inferior alveolar nerve highlighted on the 3D skull, with its details panel" width="100%">

</div>

## What it is

Odont shows the anatomy a dentist needs in 3D: every tooth (FDI-numbered), the bones of the skull and jaws, the nerves
used in dental anaesthesia, muscles, vessels, lymph nodes, glands and the TMJ. Rotate it, see through bone, isolate a
structure, and read what it is, what supplies it and what lies next to it. Step-by-step **picture guides** and
animated **procedures** (an extraction, a filling, a root canal, a Caldwell-Luc) show how the anatomy matters
in the clinic.

It was built by a dental student who wanted the pictures from the textbooks to be 3D, accurate and free.

<table>
<tr>
<td width="50%"><img src="docs/readme/atlas-tooth.jpg" alt="Lower first molar (36) selected: nerve supply, roots, cusps and eruption age"></td>
<td width="50%"><img src="docs/readme/guide-ianb.jpg" alt="Picture guide: inferior alveolar nerve block, what you feel with your thumb"></td>
</tr>
<tr>
<td><b>Every tooth</b> — FDI, Universal and Palmer numbers, nerve supply of tooth and gum, roots, cusps, eruption age, and the structures it touches.</td>
<td><b>Picture guides</b> — colour-coded step stories: which nerve supplies which tooth, the IAN block, the jaw joint in motion, the muscles of mastication, the salivary glands.</td>
</tr>
</table>

### Procedures, animated on the real model

<img src="docs/readme/procedures.jpg" alt="Stills from the animated procedures: simple extraction of 35, root canal treatment of 36, Caldwell-Luc approach to the maxillary sinus" width="100%">

<table>
<tr>
<td width="30%"><img src="docs/readme/extraction.gif" alt="Animated simple extraction of a lower premolar" width="100%"></td>
<td>

Each procedure is a sequence of steps on the same 3D model: the anaesthetic needle, the incision, the flap, the bur,
the instruments, the sutures. Behind every step is a **checked plan**:

- the order of the steps is a state machine, model-checked with TLA+ so that no order of steps can break a safety
  rule (no cut before anaesthesia, no closure over a root tip left behind…);
- the geometry is measured on the model: the needle reaches its target without touching bone, the flap folds up
  without entering bone, the bony window keeps millimetres from every root, the tooth leaves its socket along a
  collision-free path;
- every camera is tested in a real browser so the action is actually visible on phone and desktop.

Public now: **simple extraction of 35**, **composite filling in 36**, **root canal treatment of 36**, **Caldwell-Luc: root
tip out of the maxillary sinus**, **dental implant in place of 36**, **root-end surgery (apicoectomy) of 23**, **removal
of an impacted wisdom tooth (38)**, **lower first molar taken out in two halves (36)**, **sinus lift with an implant (26)**.

</td>
</tr>
</table>

### Made for the phone

<img src="docs/readme/phone.jpg" alt="Odont on a phone: the 3D skull, a tooth's details, an extraction step" width="100%">

## Features

- **433 structures**: 32 teeth (FDI-numbered), 21 skull bones, 62 nerves, 96 muscles, 60 muscle attachment areas,
  84 vessels, 32 lymph-node groups, salivary glands and ducts, tongue, soft palate, gingiva, TMJ and ligaments,
  facial regions and neck triangles.
- **Dental anaesthesia nerves**: inferior alveolar, lingual, buccal, mental, incisive, mylohyoid; infra-orbital,
  posterior / middle / anterior superior alveolar, greater and lesser palatine, nasopalatine — plus the facial nerve
  and its branches and cranial nerves IX–XII.
- **61 bony landmarks**, including computed dental ones: mandibular foramen, lingula, retromolar triangle,
  infra-orbital, greater palatine and incisive foramina, maxillary tuberosity.
- **Search** by name, abbreviation (IAN, TMJ, V3, PSA) or tooth number (FDI `36`, or Universal `#19`).
- **See-through, X-ray, isolate, hide**, per system or per structure; view presets; landmarks on/off.
- **A moving jaw**: open the mouth anywhere in the atlas — muscles, nerves and tongue move along — and a guide through the
  temporomandibular joint in motion: condyle, disc and eminence in a live section, with Posselt's envelope.
- **A surgery library**: nine procedures by field and level; a natural voice reads every step, and "Test yourself" asks what
  comes next and explains what goes wrong if a step is skipped.
- **Neighbours**: what each structure touches, runs inside or lies close to — measured on the 3D model.
- **"For dentists" notes** and tooth facts (roots, cusps, eruption), written for the atlas and listed for review.
- **Share a view**: every selection, guide step and camera angle has its own link.
- **~280 static pages** (one per structure, tooth, guide and procedure) with pictures, so the atlas is found on
  search engines and works as a reference without 3D.
- **Private by design**: no cookies, no analytics, no third-party requests (fonts and decoders are self-hosted).

Scope follows the Anatomical Society *Core Anatomy Syllabus for Dental Undergraduates* (Matthan et al., J Anat 2020).

## Accuracy

Odont is a learning aid, **not clinical guidance**. The 3D data comes from Z-Anatomy / BodyParts3D (one adult
model). Structures the source data lacks are computed and labelled as such in the app — for example some nerve
courses (drawn along their arteries) and the maxillary sinus (derived from the shape of the maxilla). Clinical text is
written from standard textbooks, cites its sources, and is listed for review in
[`docs/CONTENT.md`](docs/CONTENT.md); procedures stay hidden as drafts until reviewed.

Found a mistake? Please [open an issue](https://github.com/serboba/dental-anatomy-atlas/issues) — corrections from
students, dentists and anatomists are very welcome.

## Run it locally

Needs Node 20 (see `.node-version`).

```bash
npm ci
npm run dev             # http://localhost:5173
npm run build           # static site in dist/
npm run preview:local   # serve dist/ on http://127.0.0.1:4173
npm run check           # real-browser test, desktop + phone (needs the preview running)
```

## How it is built

| Part | Tech / where |
|---|---|
| App | React + three.js ([@react-three/fiber](https://github.com/pmndrs/react-three-fiber)), Vite, TypeScript — `src/atlas/` |
| 3D model | Blender 3.6 pipeline from Z-Anatomy → one Draco-compressed `head.glb` (~2.3 MB) — `pipeline/`, [`docs/MODEL_PIPELINE.md`](docs/MODEL_PIPELINE.md) |
| Neighbours, measurements | BVH distance queries on the meshes — `src/atlas/neighbours.ts`, `npm run scene` |
| Procedures | state machines + TLA+ model check, kit builder that measures and plans every step on the model — `src/surgery/`, `tools/surgery/`, [`docs/SURGERY.md`](docs/SURGERY.md) |
| Static pages, sitemap | a Vite plugin — `src/seo/`, [`docs/SEO.md`](docs/SEO.md) |
| Tests | Playwright in a real browser at desktop and iPhone size — `tools/check.mjs`, [`docs/TESTING.md`](docs/TESTING.md) |
| Hosting | Cloudflare Workers (static assets), deployed on every push to `main` — [`docs/DEPLOY.md`](docs/DEPLOY.md) |

Working on the code with an AI agent? Start with [`CLAUDE.md`](CLAUDE.md) and [`docs/HANDOFF.md`](docs/HANDOFF.md);
project skills live in `.claude/skills/`.

### Rebuilding the head model

Needs Blender 3.6 LTS and Z-Anatomy's `Startup.blend` (from
[Z-Anatomy/Models-of-human-anatomy](https://github.com/Z-Anatomy/Models-of-human-anatomy)). The `.blend` is always
opened with embedded scripts disabled:

```bash
blender -b --factory-startup --disable-autoexec Startup.blend -P pipeline/build_head.py -- public/models
```

Details: [`docs/MODEL_PIPELINE.md`](docs/MODEL_PIPELINE.md).

## Contributing

Issues and pull requests are welcome — especially anatomical and clinical corrections (with a source), new picture
guides, translations and accessibility fixes. Please run `npm run check` before a pull request, and keep the app free
of trackers and third-party requests.

## Licence

- **Code**: [MIT](LICENSE).
- **3D models and definitions** (`public/models/`, and data derived from them): **CC BY-SA 4.0** —
  [Z-Anatomy](https://github.com/Z-Anatomy/Models-of-human-anatomy), based on
  [BodyParts3D](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/) © DBCLS (CC BY 4.0); definitions based on
  Wikipedia (CC BY-SA). If you reuse them, keep the attribution and the licence.
- Other third-party parts (Draco decoder, Inter font, statechart skill): see
  [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).

<sub>Keywords: dental anatomy, 3D anatomy, tooth anatomy, head and neck anatomy, dental anaesthesia, inferior alveolar
nerve block, FDI tooth numbering, oral surgery, tooth extraction, root canal, dental education, dentistry, WebGL,
three.js.</sub>

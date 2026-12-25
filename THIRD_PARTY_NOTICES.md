# Third-party material

The source code of Odont is MIT-licensed (see `LICENSE`). The following parts come from others and keep their
own licences.

| What | Where | Licence | Source |
|---|---|---|---|
| 3D anatomy models and definitions | `public/models/head.glb`, `public/models/head.manifest.json` and data derived from them (`public/models/surgery/*`, `public/shots/*`, `src/seo/neighbours.json`) | **CC BY-SA 4.0** | [Z-Anatomy](https://github.com/Z-Anatomy/Models-of-human-anatomy), based on [BodyParts3D](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/) © DBCLS (CC BY 4.0); definitions based on Wikipedia (CC BY-SA) |
| Lower-jaw motion weights | `public/models/jaw.bin`, `src/atlas/jaw.json` (computed from the model above) | CC BY-SA 4.0 | as above |
| Surgery prototype jaw model | `public/models/jaw.glb` | CC BY 4.0 | [BodyParts3D](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/) © DBCLS |
| Draco 3D decoder | `public/draco/` | Apache License 2.0 | [google/draco](https://github.com/google/draco) (copied from three.js) |
| Statechart skill | `.claude/skills/statechart/` | MIT, © 2026 Lauren Tan (see its `LICENSE`) | [cursor/plugins](https://github.com/cursor/plugins) |
| Inter font | npm `@fontsource-variable/inter` | SIL Open Font License 1.1 | [rsms/inter](https://github.com/rsms/inter) |
| React, three.js, @react-three/fiber, @react-three/drei, three-mesh-bvh | npm dependencies | MIT | their repositories |

The dental instruments (`public/models/instruments.glb`) were modelled for Odont (`pipeline/build_instruments.py`) and are
MIT-licensed like the code.

**Share-alike:** if you redistribute the 3D data or anything derived from it, it must stay under CC BY-SA 4.0
with the attribution above. The clinical notes, guides and procedure texts were written for this atlas from
standard dental textbooks (paraphrased, sources cited in the app); several are still drafts awaiting review.
Educational use only — not clinical guidance.

# The path-traced jaw film (Blender / Cycles, 15 s, vertical)

The atlas' own model and the atlas' own jaw motion (`src/atlas/jawMotion.ts`), rendered with real light. Bone → muscles →
see-through with the nerves of the teeth. About 3 hours on 4 CPU cores.

```bash
export FILM_DIR=/tmp/odont-film; mkdir -p $FILM_DIR; cd $FILM_DIR
python3.13 -m venv v && v/bin/pip install bpy            # Blender as a Python module
npm i @gltf-transform/core @gltf-transform/extensions draco3dgltf && cp <repo>/pipeline/film/unpack.mjs .
node unpack.mjs <repo>/public/models/head.glb head_plain.glb   # without Draco
node <repo>/pipeline/film/motion.ts 360                  # → motion.json (the jaw, frame by frame)
v/bin/python <repo>/pipeline/film/film.py -- $FILM_DIR/film 0:360 0.6667 12   # out, frames, scale of 1080×1920, samples
node <repo>/pipeline/film/caps.mjs                       # captions (preview server must be running)
<repo>/pipeline/film/assemble.sh $FILM_DIR out.mp4
```

Finished frames are kept, so a stopped render goes on where it was (delete the last file if it was cut off).
Any film shown must keep the credit line: 3D: Z-Anatomy / BodyParts3D © DBCLS, CC BY-SA 4.0.

On the site: a 720p copy (`public/films/how-the-jaw-opens.mp4`, about 2 MB, loads only on play) with a frame as its poster, set
up in `FILMS` in `src/seo/generate.ts` (also gives search engines the `VideoObject`). The two strands behind the jaw are the
trigeminal **nuclei** in the brainstem, not branches — hence "from brainstem to teeth".

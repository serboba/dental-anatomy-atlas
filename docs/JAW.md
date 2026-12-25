# The moving lower jaw

Guide **How the jaw opens: the joint in motion** (`#g=how-the-jaw-moves/1`), the **Open mouth** button in the toolbar
(`v=open` in links), and `window.__odontJaw.pose({ open, forward, side })` for recordings.

## Motion (`src/atlas/jawMotion.ts`)
Three controls: `open` 0…1, `forward` 0…1, `side` −1…1. Each condyle glides along its own path; the mandible turns about the
line through both condyles. Sideways, the condyle of the side the jaw moves to stays and turns, the other glides.
Set to values reported for healthy adults: 11.9 mm glide (11.9–12.3 mm, Travers et al., *Arch Oral Biol* 2000) and 33° rotation
at widest opening (32–34°, Mapelli et al., *Clin Anat* 2009) → 47 mm between the front teeth *comes out* on this model
(normal 40–50 mm). Both numbers were read in abstracts / secondary citations, not in the full papers. Individuals vary a
lot, and opening does not predict glide (both papers). Rotation and glide run together from the start (Mapelli 2009; Jász
et al., *BDJ Open* 2024), so ours do too: little glide at first, most of it later.

## Data and checks: `npm run jaw` (`tools/jaw/build.ts`)
- **Glide path**: moved forwards in 0.5 mm steps, the condyle goes down until the room to the temporal bone is again the
  disc's thinnest part (1.1 mm), measured on three slices through the joint.
- **Disc**: for every glide the place where it cuts least into bone and condyle. It turns out to glide ~60 % as far as the
  condyle and to tip backwards over it — as the literature describes.
- **Teeth**: the small opening they need to pass each other forwards and sideways.
- **Weights** (`public/models/jaw.bin`, one byte per vertex): 0 = hangs on the skull, 255 = part of the mandible. Muscles with
  attachment patches stretch evenly from origin to insertion; everything else by its distance to the mandible and to the
  other bones, evened out along the surface. **Rebuild after every change of `head.glb`** (the app warns if they do not fit).
- Prints ✓/✗ for every property; all must pass.

## Drawing (`src/atlas/jaw.tsx`, `CutCaps.tsx`)
`jawPatch` adds one matrix + the weight attribute to a structure's shader. Guide steps say how the jaw moves (`jaw: { pose,
play, controls, trace }`), and may cut structures open (`cut: { x, bases }`): the meshes are sliced at that plane every
frame and the outlines filled.

Not modelled: Bennett shift of the working condyle, deformation of the disc, retrodiscal tissue, bending of the mandible.

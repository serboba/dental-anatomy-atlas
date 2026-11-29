# Design — Dental Anatomy Atlas

**Character:** a calm, precise study atlas for dental students. The anatomy is the hero; the UI floats quietly around it.

## Tokens
All colours, radii, shadows and motion live in `src/styles/tokens.css` (accent hue 205, clinical teal-blue; light + dark).
Components use token names only. The only raw colours are the **3D material colours** in `src/atlas/systems.ts`
(WebGL can't read CSS variables) — keep them in sync with the `--sys-*` tokens.

Contrast checked with `node ~/.claude/skills/soft-clean-ui/scripts/contrast.mjs src/styles/tokens.css` (all pairs ≥ 4.5:1).

## Layout
- Full-bleed 3D canvas on a soft vertical gradient.
- Desktop: floating translucent panels — **Browse** (left: search, systems, structure list) and **Details** (right) — plus a pill **toolbar** (views, X-ray, Landmarks, Reset) bottom-centre. The camera projection is offset so the model is centred in the gap between panels.
- ≤ 860 px: canvas on top, one bottom sheet with **Browse / Details** tabs; toolbar scrolls horizontally.

## Rules
- One primary action per view; everything else is tonal.
- Selection = tint + soft ring (`--shadow-selected`), never colour alone. In 3D, the selected structure also draws a see-through silhouette so it is visible inside bone.
- System visibility is a 3-way segmented control: Show / See-through / Hide. Each system is always named, never colour-only.
- Every structure row: colour dot, name, L/R side picker, eye toggle. Teeth are listed individually with FDI numbers.
- Motion: 150–220 ms ease-out for UI; camera moves ~0.9 s ease-out-cubic. Reduced motion respected.
- Text from imported definitions is shown as a short summary + collapsible sections, always with attribution.

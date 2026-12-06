// Post-build corrections to public/models/head.manifest.json, from the factual audit (docs/AUDIT-2026-12.md).
// Run after every model rebuild (and after re-applying snapped landmarks):
//   node pipeline/fix_manifest.mjs
// Idempotent. Everything is measured from head.glb, so it survives small model changes.
import fs from 'node:fs';
import { loadMeshes } from './glb_meshes.mjs';

const MANIFEST = 'public/models/head.manifest.json';
const m = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
const meshes = await loadMeshes('public/models/head.glb');
const r3 = (p) => p.map((x) => Math.round(x * 1000) / 1000);
const pick = (pts, filter, score) => pts.filter(filter).reduce((a, c) => (!a || score(c) > score(a) ? c : a), null);
const cx = (pts) => pts.reduce((s, v) => s + v[0], 0) / pts.length;

// 1. Structures whose source mesh carries the wrong side label: keep the id (pictures/links), fix side + name.
for (const s of m.structures) {
  if (!s.side) continue;
  const pts = meshes[s.id];
  if (!pts) continue;
  const x = cx(pts);
  const real = x > 0.5 ? 'left' : x < -0.5 ? 'right' : null; // patient's left = +x
  if (real && real !== s.side) {
    console.log(`side: ${s.id} is labelled ${s.side} but lies on the ${real}`);
    s.name = s.name.replace(`(${s.side})`, `(${real})`);
    s.side = real;
  }
}

// 2. Wrong names: the Z-Anatomy "superficial investing cervical fascia" is the investing layer of the deep
//    cervical fascia (encloses SCM, trapezius, parotid and submandibular glands); its imported definition
//    describes the superficial fascia (platysma) instead, so it is dropped — the dental note explains the layer.
//    The trigeminal "roots" are shaped like (and defined as) the brainstem nuclei: named after what they show.
const RENAME = {
  'Superficial investing cervical fascia': { to: 'Investing layer of deep cervical fascia', dropDefinition: true },
  'Sensory root of trigeminal nerve': { to: 'Trigeminal sensory nuclei (brainstem)' },
  'Motor root of trigeminal nerve': { to: 'Trigeminal motor nucleus (brainstem)' },
};
for (const s of m.structures) {
  const r = RENAME[s.base];
  if (!r) continue;
  s.name = s.name.replace(s.base, r.to);
  s.base = r.to;
  if (r.dropDefinition) s.definition = '';
}

// 2b. Meshes the source places away from their textbook position (shown with a warning).
const MISPLACED = new Set(['Submandibular nodes', 'Submental nodes']);
for (const s of m.structures) if (MISPLACED.has(s.base)) s.note = 'misplaced';

// 3. Landmarks the source puts far off the bone (centimetres): hidden until placed by hand.
const HIDE = [
  'lm_medial_pterygoid_plate',
  'lm_lateral_pterygoid_plate',
  'lm_pterygoid_notch',
  'lm_pterygoid_process',
  'lm_foramen_rotundum',
  'lm_pterygoid_canal',
  'lm_infratemporal_surface_of_greater_wing',
];
const lm = Object.fromEntries(m.landmarks.map((l) => [l.id, l]));
for (const id of HIDE) if (lm[id]) lm[id].hidden = true;

// 4. Landmarks placed from the model (computed).
const place = (id, p, why) => {
  if (!lm[id] || !p) return console.warn('could not place', id);
  lm[id].position = r3(p);
  lm[id].computed = true;
  delete lm[id].approx;
  delete lm[id].hidden;
  console.log(`placed ${id} at ${r3(p)} (${why})`);
};
const mand = meshes.mandible;
const maxL = meshes.maxilla_left;
const maxBoth = [...meshes.maxilla_left, ...meshes.maxilla_right];
const lower8 = meshes.lower_third_molar_tooth_left;
const upper8 = meshes.upper_third_molar_tooth_left;
const l6 = meshes.lower_first_molar_tooth_left;
const minZ = (pts) => Math.min(...pts.map((v) => v[2]));
const meanZ = (pts) => pts.reduce((s, v) => s + v[2], 0) / pts.length;

// mylohyoid line: on the mylohyoid origin (which lies along the line), level with the first molar
const myo = meshes.mylohyoid_muscle_origin_left;
place('lm_mylohyoid_line', myo && pick(myo, () => true, (v) => -Math.abs(v[2] - meanZ(l6))), 'on the mylohyoid origin below 36');
// retromolar triangle: top of the bone just behind the (added) lower third molar, at its biting level
const z8 = minZ(lower8);
const top8 = Math.max(...lower8.map((v) => v[1]));
place('lm_retromolar_triangle_left', pick(mand, (v) => v[0] > 2.4 && v[0] < 3.6 && v[2] < z8 - 0.05 && v[2] > z8 - 0.55 && v[1] < top8 + 0.2, (v) => v[1]), 'behind 38');
// (maxillary tuberosity stays where it is: the source maxilla ends just behind 27, so the added 28 sits
//  partly behind the bone — the tuberosity landmark marks the back of the real bone.)
// anterior nasal spine: most anterior midline point of the maxillae at the base of the nasal opening
place('lm_anterior_nasal_spine', pick(maxBoth, (v) => Math.abs(v[0]) < 0.5 && v[1] > 1.2 && v[1] < 2.2, (v) => v[2]), 'front of maxilla at nasal floor');

// same layout as build_head.py (json.dump indent=0): one value per line, no indentation
fs.writeFileSync(MANIFEST, JSON.stringify(m, null, 1).replace(/^ +/gm, ''));
console.log('written', MANIFEST);

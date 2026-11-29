import type { Structure, StructureId } from './types';
import { VIEWS } from './views';

// Glossary for the structures in the 3D scene, written in our own words from
// the sources listed in procedures/thirdMolar.ts. Numbers are cited inline.

export const STRUCTURES: Structure[] = [
  {
    id: 'mandible',
    focus: VIEWS.overview,
    name: 'Mandible (body and ramus)',
    group: 'bone',
    description:
      'The lower jaw. The horizontal body carries the teeth; the ramus rises behind them to the coronoid process and condyle. The lower third molar sits where body and ramus meet, at the angle region.',
    clinical:
      'Impaction happens when there is not enough room between the second molar and the ramus. The angle is a mechanically weak zone, so heavy elevator force can fracture it — rare (about 1 in 22,000 operations, RCS 2020) but more likely in older patients and deep impactions.',
  },
  {
    id: 'external_oblique_ridge',
    focus: VIEWS.siteBuccal,
    name: 'External oblique ridge',
    group: 'landmarks',
    description:
      'A thick bony ridge on the outer (buccal) surface, running from the front edge of the ramus down and forward onto the body, lateral to the molars.',
    clinical:
      'The distal incision is angled buccally toward this ridge, which keeps the scalpel away from the lingual nerve. The buccal bone here is thick and dense, which is why bone is removed buccally (guttering) rather than lingually.',
  },
  {
    id: 'lingual_plate',
    focus: VIEWS.lingualLow,
    name: 'Lingual cortical plate',
    group: 'landmarks',
    description:
      'The thin layer of bone on the tongue side of the third molar. Directly behind it lie the lingual nerve and the floor of the mouth.',
    clinical:
      'Never drill through it. A bur that perforates it, or a root pushed through it, can injure the lingual nerve or displace a fragment into the submandibular space. In high-risk CBCT cases the plate was thin or missing in about two thirds (RCS 2020).',
  },
  {
    id: 'retromolar_mucosa',
    focus: VIEWS.siteOcclusal,
    name: 'Mucoperiosteum (retromolar & buccal)',
    group: 'soft_tissue',
    description:
      'The gum and the periosteum beneath it, covering the retromolar area behind the second molar and the buccal bone. In surgery both layers are lifted together as one full-thickness flap.',
    clinical:
      'A clean full-thickness flap bleeds less and heals better. The distal incision crosses the retromolar area; it must stay buccal because the lingual nerve can lie at or even above the crest on the lingual side.',
  },
  {
    id: 'gingiva',
    focus: VIEWS.overview,
    name: 'Gingiva',
    group: 'soft_tissue',
    description: 'Attached gum tissue around the necks of the teeth, firmly bound to the underlying bone.',
    clinical:
      'In an envelope flap the incision runs in the gingival sulcus around the second (and sometimes first) molar, so the papillae and periodontium of the second molar should be handled gently and repositioned exactly.',
  },
  {
    id: 'tooth_38',
    focus: VIEWS.xraySide,
    internal: true,
    name: 'Lower left third molar (38, wisdom tooth)',
    group: 'teeth',
    description:
      'The last molar to erupt, often impacted because of lack of space. In this model it is mesioangular — the crown tips forward against the second molar — the most common pattern (about 45% in a Dutch series of 813 teeth).',
    clinical:
      'Angulation (Winter), depth and available space (Pell & Gregory), and root shape decide how much bone must be removed and how the tooth is sectioned. Impaction prevalence for lower third molars is reported at 36–59% (RCS 2020).',
  },
  {
    id: 'follicle',
    focus: VIEWS.xraySide,
    internal: true,
    name: 'Dental follicle',
    group: 'soft_tissue',
    description: 'The soft-tissue sac that surrounds the crown of an unerupted tooth.',
    clinical:
      'Remnants are curetted out after delivery because they can develop into a cyst. The risk of a dentigerous cyst around a healthy third molar is low (under about 1%).',
  },
  {
    id: 'tooth_37',
    focus: VIEWS.siteBuccal,
    name: 'Lower left second molar (37)',
    group: 'teeth',
    description: 'The tooth directly in front of the wisdom tooth, and the front landmark for the incision.',
    clinical:
      'Mesioangular and horizontal third molars trap food against its distal surface: distal caries of the second molar is a common reason for removal. During elevation, never use it as a fulcrum — it can be loosened or its crown/restoration fractured.',
  },
  {
    id: 'tooth_36',
    focus: VIEWS.siteBuccal,
    name: 'Lower left first molar (36)',
    group: 'teeth',
    description: 'The large first permanent molar.',
    clinical: 'An envelope flap may extend sulcularly to the first molar for better access without a relieving incision.',
  },
  {
    id: 'other_teeth',
    focus: VIEWS.front,
    name: 'Other lower teeth',
    group: 'teeth',
    description: 'Premolars, canines and incisors of the lower arch.',
    clinical:
      'The mental foramen usually lies below the second premolar or between the premolars — where numbness of the lip appears if the inferior alveolar nerve is injured.',
  },
  {
    id: 'upper_teeth',
    focus: VIEWS.front,
    name: 'Upper teeth',
    group: 'teeth',
    description: 'The maxillary dentition, shown for orientation in explore mode.',
    clinical: 'Hidden during the procedure view, as the mouth is held wide open for access.',
  },
  {
    id: 'maxilla',
    focus: VIEWS.front,
    name: 'Maxilla',
    group: 'bone',
    description: 'The upper jaw bone, shown for orientation.',
    clinical: 'Oro-antral communication is a risk of UPPER third molar removal, not lower.',
  },
  {
    id: 'ian',
    focus: VIEWS.xraySide,
    internal: true,
    name: 'Inferior alveolar nerve (IAN)',
    group: 'nerves',
    description:
      'A sensory branch of the mandibular division of the trigeminal nerve (V3). It enters the mandibular foramen on the inner surface of the ramus, runs forward in the mandibular canal below the tooth roots with its artery and vein, and exits at the mental foramen.',
    clinical:
      'Injury causes numbness or altered sensation of the lower lip and chin. Reported rates: roughly 1–5% temporary and under 1% permanent. Risk rises with roots close to the canal, deep and horizontal impactions, and age. In CT studies the canal ran below the roots in ~44%, buccal in ~33%, lingual in ~22% of cases.',
  },
  {
    id: 'mental_nerve',
    focus: VIEWS.siteBuccal,
    name: 'Mental nerve & foramen',
    group: 'nerves',
    description:
      'The end branch of the IAN, exiting the mental foramen on the buccal surface (usually below the second premolar) to supply the lower lip and chin.',
    clinical:
      'This is where the patient feels an IAN injury — far from the surgical site. Check lip and chin sensation at review.',
  },
  {
    id: 'lingual_nerve',
    focus: VIEWS.lingualLow,
    name: 'Lingual nerve',
    group: 'nerves',
    description:
      'A V3 branch giving sensation to the front two thirds of the tongue, the lingual gingiva and floor of mouth, and carrying taste fibres (chorda tympani). At the third molar it lies directly against the lingual plate, covered only by mucoperiosteum.',
    clinical:
      'Cadaver studies place it on average about 2 mm medial and 2–3 mm below the lingual crest, but in roughly 10–18% it lies at or above the crest. Keep incisions buccal, never drill through the lingual plate. Lingual nerve injury is mostly temporary (~2–5%); permanent injury is rare (under ~0.6%).',
  },
  {
    id: 'long_buccal_nerve',
    focus: VIEWS.siteBuccal,
    name: 'Long buccal nerve',
    group: 'nerves',
    description:
      'A V3 branch that crosses the front edge of the ramus around the level of the occlusal plane and supplies the buccal gingiva and mucosa next to the lower molars.',
    clinical:
      'Not anaesthetised by the IAN block — it needs its own small buccal injection before the flap is raised.',
  },
];

export const STRUCTURE_BY_ID = Object.fromEntries(STRUCTURES.map((s) => [s.id, s])) as Record<StructureId, Structure>;

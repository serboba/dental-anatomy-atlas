import type { StructureEntry, SystemId, Visibility } from './types';

export interface SystemMeta {
  id: SystemId;
  label: string;
  /** 3D colour (WebGL can't read CSS variables) — keep in sync with --sys-* tokens. */
  color: string;
  defaultVis: Visibility;
}

export const SYSTEMS: SystemMeta[] = [
  { id: 'bones', label: 'Bones', color: '#e8dcc2', defaultVis: 'on' },
  { id: 'teeth', label: 'Teeth', color: '#f7f2e6', defaultVis: 'on' },
  { id: 'nerves', label: 'Nerves', color: '#f0c232', defaultVis: 'on' },
  { id: 'muscles', label: 'Muscles', color: '#c4554c', defaultVis: 'off' },
  { id: 'attachments', label: 'Muscle attachments', color: '#e0675c', defaultVis: 'off' },
  { id: 'vessels', label: 'Vessels', color: '#cf3a3f', defaultVis: 'off' },
  { id: 'lymph', label: 'Lymph nodes', color: '#7bae63', defaultVis: 'off' },
  { id: 'joints', label: 'TMJ & ligaments', color: '#9db8cc', defaultVis: 'off' },
  { id: 'soft', label: 'Glands & soft tissue', color: '#e29a95', defaultVis: 'off' },
  { id: 'regions', label: 'Regions & triangles', color: '#4fb0a5', defaultVis: 'off' },
];

/** Max opacity per system — surface regions are drawn translucent over the anatomy. */
export const MAX_OPACITY: Partial<Record<SystemId, number>> = { regions: 0.5 };

// Distinguishable translucent colours for neighbouring regions.
const REGION_COLORS = ['#4fb0a5', '#d08bd0', '#e4b04a', '#6f9be0', '#e07a66', '#8cc063', '#c99a72'];

export const SYSTEM_BY_ID = Object.fromEntries(SYSTEMS.map((s) => [s.id, s])) as Record<SystemId, SystemMeta>;

const VEIN = '#3f6fcf';

/** Per-structure colour: veins blue, arteries red, everything else by system. */
export function colorOf(s: StructureEntry): string {
  if (s.system === 'vessels' && /vein|jugular|plexus/i.test(s.base)) return VEIN;
  if (s.attach) return s.attach.kind === 'origin' ? '#e0675c' : '#4f7fd6';
  if (s.system === 'regions' && /fascia/i.test(s.base)) return '#9aaebf';
  if (s.system === 'regions') {
    let h = 0;
    for (const c of s.base) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    return REGION_COLORS[h % REGION_COLORS.length];
  }
  return SYSTEM_BY_ID[s.system]?.color ?? '#b8b8b8'; // unknown system: neutral, never crash
}

/** Plain-language search synonyms → terms that appear in structure names. */
export const SYNONYMS: Record<string, string[]> = {
  ian: ['inferior alveolar nerve'],
  ida: ['inferior alveolar artery'],
  'medial incisor': ['central incisor'],
  pterygomandibular: ['superior pharyngeal constrictor', 'buccinator', 'medial pterygoid', 'pterygoid hamulus'],
  raphe: ['superior pharyngeal constrictor', 'buccinator', 'pterygoid hamulus'],
  tmj: ['temporomandibular', 'condylar process', 'articular', 'sphenomandibular', 'stylomandibular', 'lateral pterygoid'],
  v3: ['mandibular nerve', 'inferior alveolar nerve', 'lingual nerve', 'buccal nerve'],
  v2: ['maxillary nerve'],
  v1: ['ophthalmic nerve'],
  'cn v': ['trigeminal'],
  'cn vii': ['facial nerve'],
  'cn xii': ['hypoglossal'],
  'long buccal': ['buccal nerve'],
  jaw: ['mandible', 'maxilla'],
  'lower jaw': ['mandible'],
  'upper jaw': ['maxilla'],
  chewing: ['masseter', 'temporalis', 'pterygoid'],
  mastication: ['masseter', 'temporalis', 'pterygoid'],
  gum: ['gingiva'],
  saliva: ['parotid', 'submandibular gland', 'sublingual gland'],
  incisor: ['incisor'],
  origin: ['origin'],
  insertion: ['insertion'],
  attachment: ['origin', 'insertion'],
  space: ['triangle', 'fascia'],
  'fascial space': ['triangle', 'fascia'],
  ludwig: ['submandibular triangle', 'submental triangle'],
  // local anaesthesia words → the nerves that are blocked
  numb: ['inferior alveolar nerve', 'lingual nerve', 'buccal nerve', 'mental nerve', 'superior alveolar nerve', 'palatine nerve', 'nasopalatine'],
  anaesthesia: ['inferior alveolar nerve', 'lingual nerve', 'buccal nerve', 'mental nerve', 'superior alveolar nerve', 'palatine nerve', 'nasopalatine'],
  anesthesia: ['inferior alveolar nerve', 'lingual nerve', 'buccal nerve', 'mental nerve', 'superior alveolar nerve', 'palatine nerve', 'nasopalatine'],
  injection: ['inferior alveolar nerve', 'lingual nerve', 'buccal nerve', 'mental nerve', 'superior alveolar nerve', 'palatine nerve', 'nasopalatine'],
  block: ['inferior alveolar nerve', 'lingual nerve', 'buccal nerve', 'mental nerve', 'superior alveolar nerve', 'palatine nerve', 'nasopalatine'],
  ianb: ['inferior alveolar nerve'],
  psa: ['posterior superior alveolar'],
  msa: ['middle superior alveolar'],
  asa: ['anterior superior alveolar'],
};

/**
 * Meshes whose measured "neighbours" are anatomically implausible (oversized or misplaced in the source
 * model — found in an independent review, 2026-12-05). They are left out of neighbour lists.
 */
/**
 * Hand-checked corrections to the measured neighbour lists (both directions, same side), from the
 * oral-surgeon review. 'remove' = mesh artefact, not a real contact; 'near' = real relation the
 * meshes miss (shown under "Close by"); 'touches' = real contact the meshes miss.
 */
export const NEIGHBOUR_FIXES: { a: string; b: string; fix: 'remove' | 'near' | 'touches' }[] = [
  { a: 'Facial artery', b: 'Internal carotid artery', fix: 'remove' },
  { a: 'Facial artery', b: 'Submandibular gland', fix: 'touches' },
  { a: 'Upper first molar tooth', b: 'Maxillary artery', fix: 'remove' },
  { a: 'Submandibular gland', b: 'Gingiva', fix: 'remove' },
  { a: 'Lower first molar tooth', b: 'Tongue', fix: 'near' },
  { a: 'Lingual nerve', b: 'Lower third molar tooth', fix: 'near' }, // soft tissue, a few mm away (sources: docs/CONTENT.md)
  { a: 'Lingual nerve', b: 'Lower second molar tooth', fix: 'near' },
  { a: 'Lingual nerve', b: 'Lower first molar tooth', fix: 'near' },
  { a: 'Lingual nerve', b: 'Submandibular duct', fix: 'touches' },
  { a: 'Lingual nerve', b: 'Submandibular gland', fix: 'near' },
  // factual audit (docs/AUDIT-2026-12.md), section 4
  { a: 'Upper second molar tooth', b: 'Maxillary artery', fix: 'remove' },
  { a: 'Upper third molar tooth', b: 'Maxillary artery', fix: 'remove' },
  { a: 'Lower third molar tooth', b: 'Facial artery', fix: 'remove' },
  { a: 'Lower third molar tooth', b: 'Facial vein', fix: 'remove' },
  { a: 'Lower third molar tooth', b: 'Submandibular gland', fix: 'near' },
  { a: 'Tongue', b: 'Anterior belly of digastric muscle', fix: 'remove' },
  { a: 'Tongue', b: 'Posterior belly of digastric muscle', fix: 'remove' },
  { a: 'Tongue', b: 'Intermediate tendon of digastric muscle', fix: 'remove' },
  { a: 'Tongue', b: 'Stylohyoid muscle', fix: 'remove' },
  { a: 'Tongue', b: 'Submandibular nodes', fix: 'remove' },
  { a: 'Tongue', b: 'Vagus nerve (X)', fix: 'remove' },
  { a: 'Tongue', b: 'Hypoglossal nerve (XII)', fix: 'touches' },
  { a: 'Nerve to mylohyoid muscle', b: 'Submandibular duct', fix: 'remove' },
  { a: 'Mental nerve', b: 'Submental artery', fix: 'remove' },
  { a: 'Infra-orbital nerve', b: 'Gingiva', fix: 'remove' },
  { a: 'Medial pterygoid muscle', b: 'Facial vein', fix: 'remove' },
  { a: 'Inferior alveolar nerve', b: 'Mylohyoid muscle', fix: 'remove' },
  { a: 'Inferior alveolar nerve', b: 'Anterior belly of digastric muscle', fix: 'remove' },
  { a: 'Incisive nerve', b: 'Mylohyoid muscle', fix: 'remove' },
  { a: 'Incisive nerve', b: 'Anterior belly of digastric muscle', fix: 'remove' },
  { a: 'Inferior alveolar nerve', b: 'Lower lateral incisor', fix: 'remove' },
  { a: 'Inferior alveolar nerve', b: 'Lower medial incisor', fix: 'remove' },
  { a: 'Maxillary veins', b: 'Superior labial artery', fix: 'remove' },
  { a: 'Maxillary veins', b: 'Zygomaticus major muscle', fix: 'remove' },
  { a: 'Articular disc of temporomandibular joint', b: 'Superficial temporal artery', fix: 'near' },
  { a: 'Trigeminal sensory nuclei (brainstem)', b: 'Glossopharyngeal nerve (IX)', fix: 'remove' },
  { a: 'Trigeminal sensory nuclei (brainstem)', b: 'Vagus nerve (X)', fix: 'remove' },
  { a: 'Trigeminal sensory nuclei (brainstem)', b: 'Accessory nerve (XI)', fix: 'remove' },
  { a: 'Trigeminal sensory nuclei (brainstem)', b: 'Facial nerve (VII)', fix: 'remove' },
];

export const NEIGHBOUR_UNRELIABLE = new Set([
  'Ascending pharyngeal artery',
  'Lingual vein',
  'Palatine tonsil',
  'Inferior labial artery',
  'Inferior labial veins',
  // lymph node meshes placed too close to the midline in the source (fix_manifest.mjs marks them)
  'Submandibular nodes',
  'Submental nodes',
  // brainstem nuclear columns (the source calls them "roots"): their contacts with IX–XI are artefacts
  'Trigeminal sensory nuclei (brainstem)',
  'Trigeminal motor nucleus (brainstem)',
]);

/** Surgery layer (WebGL): mucosa of the flap, its raw underside, cut bone, cut tooth, incision, sutures, instruments. */
export const SURGERY_COLORS = {
  mucosa: '#d98c8c',
  mucosaUnder: '#bd5d54',
  boneCut: '#c99a7c',
  toothCut: '#e8d6a8',
  incision: '#8e1d1d',
  suture: '#1d2a4a',
  steel: '#c9ced4',
  steelDark: '#3d454d',
  bur: '#d9b54a',
  debug: '#22cc44',
  debugOwn: '#e08a3c',
  debugPart2: '#e0e03c',
  debugNb1: '#3c7be0',
  debugNb2: '#8a3ce0',
  debugNone: '#9a9a9a',
  bone: '#e3d8c6',
  numb: '#5b8fd9',
  injection: '#1769d2',
  spot: '#f08a00',
  syringe: '#d8e4ec',
  gauze: '#f4f1ea',
  socket: '#9b3b36',
  socketDeep: '#4a1916',
  boneChip: '#ddd0b4',
  caries: '#5a3a1e',
  dentin: '#e0c48a',
  etchGel: '#2f7fd6',
  frosted: '#f7f7f4',
  composite: '#efe6cf',
  cotton: '#fbfaf6',
  cureLight: '#4f7dff',
  pulp: '#c8423c',
  canalEmpty: '#f2e3c4',
  gutta: '#e46f2e',
  dam: '#2f9e86',
  fileHandle: '#e9c23a',
  fileHandle2: '#d9534f',
  accessWall: '#a8875a',
  toothEnamel: '#f1ebdf',
  chamberFloor: '#b98f5c',
  canalDark: '#3a1a14',
  sinusAir: '#8fc3e8',
  sinusLining: '#c97a74',
  graft: '#efe6d2',
  collagen: '#fffdf6',
  rootTip: '#efe3c2',
  rootGhost: '#7d93a3',
  stopper: '#8d2f28',
  plastic: '#dfe5e9',
  hub: '#e3b13a',
  raw: '#b4443d',
  deep: '#5f1512',
  clot: '#6e0f10',
  nerve: '#e3a81c',
  lesion: '#b8392f',
  rootCement: '#8fa3b5',
  rootSurface: '#e3c88f',
  dye: '#2f6fb0',
  implantPlan: '#3f86e0',
  measure: '#1f5fbf',
  pus: '#dcc873',
  saline: '#8cc7e6',
  deadPulp: '#5b3a34',
  drain: '#e9a63a',
  periosteum: '#f1e6ee',
} as const;

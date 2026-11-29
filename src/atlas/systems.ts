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
  { id: 'vessels', label: 'Vessels', color: '#cf3a3f', defaultVis: 'off' },
  { id: 'lymph', label: 'Lymph nodes', color: '#7bae63', defaultVis: 'off' },
  { id: 'joints', label: 'TMJ & ligaments', color: '#9db8cc', defaultVis: 'off' },
  { id: 'soft', label: 'Glands & soft tissue', color: '#e29a95', defaultVis: 'off' },
];

export const SYSTEM_BY_ID = Object.fromEntries(SYSTEMS.map((s) => [s.id, s])) as Record<SystemId, SystemMeta>;

const VEIN = '#3f6fcf';

/** Per-structure colour: veins blue, arteries red, everything else by system. */
export function colorOf(s: StructureEntry): string {
  if (s.system === 'vessels' && /vein|jugular|plexus/i.test(s.base)) return VEIN;
  return SYSTEM_BY_ID[s.system]?.color ?? '#b8b8b8'; // unknown system: neutral, never crash
}

/** Plain-language search synonyms → terms that appear in structure names. */
export const SYNONYMS: Record<string, string[]> = {
  ian: ['inferior alveolar nerve'],
  ida: ['inferior alveolar artery'],
  tmj: ['temporomandibular'],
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
  wisdom: ['molar'],
};

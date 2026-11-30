export type SystemId =
  | 'bones'
  | 'teeth'
  | 'nerves'
  | 'muscles'
  | 'attachments'
  | 'vessels'
  | 'lymph'
  | 'joints'
  | 'soft'
  | 'regions';
export type Visibility = 'on' | 'ghost' | 'off';

export interface StructureEntry {
  id: string;
  name: string;
  base: string;
  system: SystemId;
  side: 'left' | 'right' | null;
  definition: string;
  fdi?: number;
  /** 'schematic' = drawn for this atlas (not modelled from data); position is indicative. */
  note?: 'schematic';
  /** Muscle origin / insertion area on bone. */
  attach?: { kind: 'origin' | 'insertion'; muscle: string };
}

export interface LandmarkEntry {
  id: string;
  name: string;
  position: [number, number, number];
  definition: string;
  /** Computed from the 3D model (nerve entry points / bone shape), not a hand-placed anchor. */
  computed?: boolean;
}

export interface Manifest {
  source: string;
  units: string;
  structures: StructureEntry[];
  landmarks: LandmarkEntry[];
}

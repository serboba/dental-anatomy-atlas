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
  /** 'schematic' = drawn for this atlas (not modelled from data); position is indicative.
   *  'added' = a tooth missing from the source, approximated from its neighbour. */
  note?: 'schematic' | 'added' | 'misplaced';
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
  /** Source position was off the bone and was moved onto the nearest bone surface (pipeline/snap_landmarks.mjs). */
  approx?: boolean;
  /** Source position too far off to show. */
  hidden?: boolean;
}

export interface Manifest {
  source: string;
  units: string;
  structures: StructureEntry[];
  landmarks: LandmarkEntry[];
}

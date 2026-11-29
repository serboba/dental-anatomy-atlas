export type SystemId = 'bones' | 'teeth' | 'nerves' | 'muscles' | 'vessels' | 'joints' | 'soft';
export type Visibility = 'on' | 'ghost' | 'off';

export interface StructureEntry {
  id: string;
  name: string;
  base: string;
  system: SystemId;
  side: 'left' | 'right' | null;
  definition: string;
  fdi?: number;
}

export interface LandmarkEntry {
  id: string;
  name: string;
  position: [number, number, number];
  definition: string;
}

export interface Manifest {
  source: string;
  units: string;
  structures: StructureEntry[];
  landmarks: LandmarkEntry[];
}

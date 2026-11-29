import type { StructureGroup, SurgeryParams } from './content/types';

export type Mode = 'explore' | 'procedure';

export const ZERO_PARAMS: SurgeryParams = {
  incision: 0,
  flapOpen: 0,
  boneRemoved: 0,
  crownSectioned: 0,
  crownOut: 0,
  rootsOut: 0,
  sutured: 0,
};

export type LayerVisibility = Record<StructureGroup, 'on' | 'ghost' | 'off'>;

export const DEFAULT_LAYERS: LayerVisibility = {
  bone: 'on',
  soft_tissue: 'on',
  teeth: 'on',
  nerves: 'on',
  landmarks: 'off',
};

export const GROUP_LABEL: Record<StructureGroup, string> = {
  bone: 'Bone',
  soft_tissue: 'Soft tissue',
  teeth: 'Teeth',
  nerves: 'Nerves',
  landmarks: 'Landmarks',
};

export const GROUP_COLOR: Record<StructureGroup, string> = {
  bone: '#e8dcc4',
  soft_tissue: '#e59a9a',
  teeth: '#f7f3ea',
  nerves: '#f2c84b',
  landmarks: '#5cc3d4',
};

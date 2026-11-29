import { createContext, useContext } from 'react';
import type * as THREE from 'three';
import type { StructureId } from '../content/types';

export type Vis = 'on' | 'ghost' | 'off';

export interface ViewerStateValue {
  selected: StructureId | null;
  hovered: StructureId | null;
  setHovered: (id: StructureId | null, point: THREE.Vector3 | null) => void;
  onSelect: (id: StructureId | null) => void;
  visibilityOf: (id: StructureId) => Vis;
  atRisk: StructureId[];
}

export const ViewerStateContext = createContext<ViewerStateValue | null>(null);

export function useViewerState() {
  const v = useContext(ViewerStateContext);
  if (!v) throw new Error('useViewerState outside Viewer');
  return v;
}

// Content model for the visual surgery dictionary.
// Medical text lives in plain data files (anatomy.ts, procedures/*.ts) so that
// adding a new surgery is mostly writing content, not code.

/** Ids of every clickable 3D structure. Must match node names in the scene. */
export type StructureId =
  | 'mandible'
  | 'maxilla'
  | 'gingiva'
  | 'retromolar_mucosa'
  | 'tooth_38'
  | 'tooth_37'
  | 'tooth_36'
  | 'other_teeth'
  | 'upper_teeth'
  | 'ian'
  | 'mental_nerve'
  | 'lingual_nerve'
  | 'long_buccal_nerve'
  | 'follicle'
  | 'external_oblique_ridge'
  | 'lingual_plate';

export type StructureGroup = 'bone' | 'soft_tissue' | 'teeth' | 'nerves' | 'landmarks';

export interface Structure {
  id: StructureId;
  name: string;
  group: StructureGroup;
  /** 2–3 sentence plain-language description. */
  description: string;
  /** Why it matters in this surgery. */
  clinical: string;
  /** Camera view used when the structure is selected in explore mode. */
  focus?: CameraView;
  /** Inside bone: make bone and soft tissue see-through when selected. */
  internal?: boolean;
}

/**
 * Continuous parameters that drive every surgical animation.
 * Each step declares target values; the viewer tweens between them.
 * 0 = untouched, 1 = fully done.
 */
export interface SurgeryParams {
  incision: number; // scalpel line drawn along the flap outline
  flapOpen: number; // mucoperiosteal flap reflected
  boneRemoved: number; // buccal/distal guttering
  crownSectioned: number; // bur cut through the crown
  crownOut: number; // crown fragment lifted away
  rootsOut: number; // roots elevated and delivered
  sutured: number; // flap repositioned and sutured
}

export type InstrumentId =
  | 'syringe'
  | 'scalpel'
  | 'periosteal_elevator'
  | 'bur'
  | 'straight_elevator'
  | 'irrigation'
  | 'needle_holder';

export interface CameraView {
  position: [number, number, number];
  target: [number, number, number];
}

export interface ProcedureStep {
  id: string;
  title: string;
  goal: string;
  actions: string;
  instruments: string[];
  /** Structures highlighted in red as "at risk" during this step. */
  atRisk: StructureId[];
  risksText: string;
  pearl: string;
  params: SurgeryParams;
  instrument: InstrumentId | null;
  camera: CameraView;
  /** Layers forced semi-transparent so the student can see inside. */
  xray?: StructureId[];
  /** Structures hidden in this step (e.g. nerves lying in the reflected flap). */
  hide?: StructureId[];
}

export interface Procedure {
  id: string;
  title: string;
  summary: string;
  steps: ProcedureStep[];
  sources: { title: string; url: string }[];
}

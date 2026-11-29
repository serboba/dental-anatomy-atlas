import type { CameraView } from './types';

// Named camera views (three.js world, cm). Wisdom tooth 38 sits at ~(3.3, -1.0, -0.4);
// +x is the patient's left (buccal for the left molars), +y up, +z anterior.
const V = (position: [number, number, number], target: [number, number, number]): CameraView => ({ position, target });

export const VIEWS = {
  overview: V([13.5, 3.5, 9.0], [1.6, -0.6, 0.6]),
  siteBuccal: V([9.0, 6.0, 3.6], [3.3, -0.8, -0.3]),
  siteOcclusal: V([5.6, 8.8, 2.6], [3.3, -0.7, -0.4]),
  /** From inside the arch (where the tongue would be), looking at the lingual surface of the left molars. */
  lingualLow: V([-1.3, 0.9, 3.5], [3.0, -1.0, -0.7]),
  lingual: V([-4.6, 7.0, 8.6], [2.9, -0.9, -0.8]),
  xraySide: V([13.5, 0.6, 1.8], [3.0, -1.3, 0.4]),
  front: V([2.0, 1.5, 14.0], [1.5, -1.2, 1.0]),
};

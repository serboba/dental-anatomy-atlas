import * as THREE from 'three';
import landmarksJson from './data/landmarks.json';
import metaJson from './data/meta.json';

// Everything here is in three.js world space (Y up, centimetres), produced by
// pipeline/build_jaw.py (meta) and pipeline/landmarks.py (nerves, mucosa grid).

type V3 = [number, number, number];
const v = (a: number[]) => new THREE.Vector3(a[0], a[1], a[2]);

export const META = {
  t38Center: v(metaJson.tooth38.center),
  /** Long axis of 38, pointing from roots to crown. */
  t38Axis: v(metaJson.tooth38.axis).normalize(),
  t37Center: v(metaJson.tooth37.center),
  mesial: v(metaJson.mesial).normalize(),
  buccal: new THREE.Vector3(1, 0, 0),
};

export const LM = {
  ian: (landmarksJson.ian as V3[]).map(v),
  mentalNerve: (landmarksJson.mentalNerve as V3[]).map(v),
  lingualNerve: (landmarksJson.lingualNerve as V3[]).map(v),
  longBuccalNerve: (landmarksJson.longBuccalNerve as V3[]).map(v),
  externalObliqueRidge: (landmarksJson.externalObliqueRidge as V3[]).map(v),
  mandibularForamen: v(landmarksJson.mandibularForamen),
  mentalForamen: v(landmarksJson.mentalForamen),
  retromolar: v(landmarksJson.retromolar),
  crestDistal37: v(landmarksJson.crestDistal37),
  crest38: v(landmarksJson.crest38),
  apex38: v(landmarksJson.apex38),
  mucosa: landmarksJson.mucosa as { nu: number; nv: number; crestV: number; grid: V3[][] },
};

/** Section plane of 38: perpendicular to the long axis, near the cervical line. */
export const SECTION = {
  point: META.t38Center.clone().addScaledVector(META.t38Axis, 0.12),
  normal: META.t38Axis.clone(),
};

/** Bone removed by buccal + occlusal guttering around the crown of 38. */
export const BONE_CUT = {
  center: META.t38Center.clone().addScaledVector(META.t38Axis, 0.4).add(new THREE.Vector3(0.45, 0.15, 0)),
  radii: new THREE.Vector3(0.8, 0.72, 0.82),
};

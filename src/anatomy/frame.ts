// Anatomical directions in the atlas frame, shared by the app (camera) and the agent tools (tools/scene).
// Atlas frame: centimetres, +x = patient's LEFT, +y = up (superior), +z = forward (anterior).
// Pure functions on plain numbers: no three.js, no imports, so Node can run this file directly.

export type Vec3 = [number, number, number];

/** Directions that need no tooth: patient-relative. */
export const GLOBAL_DIRS = {
  anterior: [0, 0, 1],
  posterior: [0, 0, -1],
  superior: [0, 1, 0],
  inferior: [0, -1, 0],
  left: [1, 0, 0], // patient's left
  right: [-1, 0, 0],
} as const satisfies Record<string, Vec3>;
export type GlobalDir = keyof typeof GLOBAL_DIRS;

/** Directions relative to one tooth (dental terms). Palatal = lingual for upper teeth. */
export const TOOTH_DIRS = ['mesial', 'distal', 'buccal', 'lingual', 'palatal', 'occlusal', 'apical'] as const;
export type ToothDir = (typeof TOOTH_DIRS)[number];

export interface ToothFrame {
  fdi: number;
  centre: Vec3;
  mesial: Vec3;
  distal: Vec3;
  /** cheek/lip side (labial for front teeth) */
  buccal: Vec3;
  /** tongue/palate side */
  lingual: Vec3;
  /** towards the biting surface */
  occlusal: Vec3;
  /** towards the root tips */
  apical: Vec3;
}

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const neg = (a: Vec3): Vec3 => [-a[0], -a[1], -a[2]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const normalize = (a: Vec3): Vec3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const horizontal = (a: Vec3): Vec3 => normalize([a[0], 0, a[2]]);

/**
 * Local dental frame of a tooth from the centres of the teeth (FDI → centre).
 * mesial: towards the neighbouring tooth nearer the midline (horizontal);
 * buccal: horizontal, perpendicular to mesial, away from the arch centre; occlusal: up for lower teeth.
 */
export function toothFrame(fdi: number, centres: Record<number, Vec3>): ToothFrame | null {
  const c = centres[fdi];
  if (!c) return null;
  const q = Math.floor(fdi / 10);
  const n = fdi % 10;
  const upper = q === 1 || q === 2;
  // the midline neighbour of a central incisor is the other central incisor
  const otherQ = { 1: 2, 2: 1, 3: 4, 4: 3 }[q]!;
  const towardsMidline = n === 1 ? centres[otherQ * 10 + 1] : centres[fdi - 1];
  const awayFromMidline = centres[fdi + 1];
  let mesial: Vec3;
  if (towardsMidline && awayFromMidline) mesial = horizontal(sub(towardsMidline, awayFromMidline));
  else if (towardsMidline) mesial = horizontal(sub(towardsMidline, c));
  else if (awayFromMidline) mesial = horizontal(sub(c, awayFromMidline));
  else return null;
  // arch centre of this jaw (horizontal): buccal points away from it
  const jaw = Object.entries(centres).filter(([k]) => (Math.floor(+k / 10) <= 2) === upper).map(([, v]) => v);
  const mid: Vec3 = [jaw.reduce((s, v) => s + v[0], 0) / jaw.length, c[1], jaw.reduce((s, v) => s + v[2], 0) / jaw.length];
  let buccal: Vec3 = normalize([mesial[2], 0, -mesial[0]]); // horizontal perpendicular
  if (dot(buccal, sub(c, mid)) < 0) buccal = neg(buccal);
  const occlusal: Vec3 = upper ? [0, -1, 0] : [0, 1, 0];
  return { fdi, centre: c, mesial, distal: neg(mesial), buccal, lingual: neg(buccal), occlusal, apical: neg(occlusal) };
}

/**
 * Parse a direction: a global name ("posterior"), a tooth-relative one ("buccal@38"),
 * a blend ("buccal+occlusal@38", "left+superior") or a vector "x,y,z". Returns a unit vector.
 */
export function parseDir(spec: string, centres: Record<number, Vec3>): Vec3 | null {
  const v = spec.split(',').map(Number);
  if (v.length === 3 && v.every((x) => Number.isFinite(x))) return normalize(v as Vec3);
  const [names, tooth] = spec.split('@');
  const frame = tooth ? toothFrame(Number(tooth), centres) : null;
  if (tooth && !frame) return null;
  const sum: Vec3 = [0, 0, 0];
  for (const raw of names.split('+')) {
    const name = raw.trim() === 'palatal' ? 'lingual' : raw.trim();
    const d: Vec3 | undefined = frame && name in frame && name !== 'fdi' && name !== 'centre' ? (frame[name as Exclude<ToothDir, 'palatal'>] as Vec3) : (GLOBAL_DIRS as Record<string, Vec3>)[name];
    if (!d) return null;
    sum[0] += d[0];
    sum[1] += d[1];
    sum[2] += d[2];
  }
  return normalize(sum);
}

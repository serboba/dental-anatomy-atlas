// The access cavity of a root canal treatment as a real opening: the kit's checked shape (an elliptical, tapered
// opening down to the chamber floor), its walls carried up to the tooth's own biting surface, a floor with the canal
// openings, and a seal that has the shape of the surface it replaces.
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import type { SurgeryKit } from '../surgery/kit';

const SEG = 192;
const ENAMEL = 0.16; // cm of enamel at the biting surface (schematic)
const V = (a: readonly number[]) => new THREE.Vector3(a[0], a[1], a[2]);

type P3 = readonly number[];
export interface OpeningFrame {
  bottom: P3;
  top: P3;
  mesial: P3;
  buccal: P3;
  bottomR: readonly [number, number];
  topR: readonly [number, number];
}

/** An elliptical, tapered opening in a tooth: where its points lie, where the tooth's surface is above it, and the
 *  shader cut that takes it out of the tooth's drawn surface (per pixel: a clean edge whatever the mesh). */
function opening(outer: THREE.BufferGeometry, a: OpeningFrame, widest = 1.35) {
  const bottom = V(a.bottom), up = V(a.top).sub(bottom), L = up.length();
  up.normalize();
  const m = V(a.mesial), b = V(a.buccal);
  const radius = (h: number, i: 0 | 1) => a.bottomR[i] + (a.topR[i] - a.bottomR[i]) * Math.min(widest, h / L);
  const at = (ang: number, h: number, k = 1) =>
    bottom.clone().addScaledVector(up, h).addScaledVector(m, Math.cos(ang) * radius(h, 0) * k).addScaledVector(b, Math.sin(ang) * radius(h, 1) * k);
  const bvh = new MeshBVH(outer.clone());
  const down = up.clone().negate();
  /** height of the biting surface at this place of the opening */
  const surface = (ang: number, k: number) => {
    let h = L;
    for (let it = 0; it < 3; it++) {
      const p = at(ang, h, k);
      const hit = bvh.raycastFirst(new THREE.Ray(p.addScaledVector(up, L + 1 - h), down), THREE.DoubleSide);
      if (!hit) break;
      h = hit.point.clone().sub(bottom).dot(up);
    }
    return h;
  };
  /** the matrix that carries the bottom disc to height h (it widens with the taper) */
  const discAt = (h: number, out: THREE.Matrix4) => {
    const w = up.clone().cross(m).normalize(), sm = radius(h, 0) / a.bottomR[0], sb = radius(h, 1) / a.bottomR[1];
    const basis = new THREE.Matrix4().makeBasis(m, up, w);
    return out
      .makeTranslation(bottom.clone().addScaledVector(up, h))
      .multiply(basis)
      .multiply(new THREE.Matrix4().makeScale(sm, 1, sb))
      .multiply(basis.clone().invert())
      .multiply(new THREE.Matrix4().makeTranslation(bottom.clone().negate()));
  };
  const uniforms = {
    uB: { value: bottom }, uU: { value: up }, uM: { value: m }, uA: { value: b },
    uR0: { value: new THREE.Vector2(...a.bottomR) }, uR1: { value: new THREE.Vector2(...a.topR) }, uL: { value: L }, uWide: { value: widest },
    /** the opening is cut out down to this height over its floor (1e3: not at all) */
    uTo: { value: 1e3 }, uGlass: { value: 0 },
  };
  const cut = (mat: THREE.MeshStandardMaterial) => {
    const before = mat.onBeforeCompile, key = mat.customProgramCacheKey();
    mat.onBeforeCompile = (s, gl) => {
      before.call(mat, s, gl);
      Object.assign(s.uniforms, uniforms);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAcc;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAcc = position;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vAcc;\nuniform vec3 uB, uU, uM, uA;\nuniform vec2 uR0, uR1;\nuniform float uL, uTo, uGlass, uWide;')
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
{
  vec3 d = vAcc - uB; float h = dot(d, uU); vec2 r = mix(uR0, uR1, min(uWide, h / uL));
  if (h > uTo && length(vec2(dot(d, uM), dot(d, uA)) / r) < 1.0) discard;
}`)
        .replace('#include <opaque_fragment>', `${FRESNEL('uGlass')}\n#include <opaque_fragment>`);
    };
    mat.customProgramCacheKey = () => `access-cut-${key}`;
    return mat;
  };
  return { bottom, up, L, m, b, radius, at, surface, discAt, uniforms, cut, free: () => bvh.geometry.dispose() };
}

const make = (pos: number[], tris: number[], col?: number[]) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (col) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(tris);
  g.computeVertexNormals();
  return g;
};
/** (rows + 1) rings of SEG points; `inward`: faces look into the opening, otherwise up out of it */
const grid = (rows: number, inward: boolean) => {
  const t: number[] = [];
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < SEG; i++) {
      const v0 = j * SEG + i, v1 = j * SEG + ((i + 1) % SEG), v2 = v0 + SEG, v3 = v1 + SEG;
      if (inward) t.push(v0, v1, v2, v1, v3, v2);
      else t.push(v0, v2, v1, v1, v2, v3);
    }
  return t;
};
const ANGLES = Array.from({ length: SEG }, (_, i) => (i / SEG) * Math.PI * 2);
const bottomDisc = (o: ReturnType<typeof opening>) => make([o.bottom.toArray(), ...ANGLES.map((x) => o.at(x, 0).toArray())].flat(), ANGLES.flatMap((_, i) => [0, 1 + i, 1 + ((i + 1) % SEG)]));

export type Access = ReturnType<typeof accessCavity>;

/** Root canal treatment: the access down to the chamber floor. */
export function accessCavity(outer: THREE.BufferGeometry, e: NonNullable<SurgeryKit['endo']>, colors: { enamel: string; dentin: string; floor: string; seal: string }) {
  const o = opening(outer, e.access);
  const { bottom, up, m, at, surface } = o;
  const enamel = new THREE.Color(colors.enamel), dentin = new THREE.Color(colors.dentin), floorC = new THREE.Color(colors.floor), sealC = new THREE.Color(colors.seal);
  const c = new THREE.Color();
  const angs = ANGLES;
  const rim = angs.map((x) => surface(x, 1));

  // walls: fine rows near the surface (the enamel edge is sharp), dentin below
  const ROWS = 40;
  const wp: number[] = [], wc: number[] = [];
  for (let j = 0; j <= ROWS; j++)
    for (let i = 0; i < SEG; i++) {
      const h = rim[i] * (1 - (1 - j / ROWS) ** 1.6);
      const p = at(angs[i], h);
      wp.push(p.x, p.y, p.z);
      const en = THREE.MathUtils.smoothstep(h, rim[i] - ENAMEL - 0.015, rim[i] - ENAMEL + 0.015);
      c.copy(floorC).lerp(dentin, THREE.MathUtils.smoothstep(h, 0, 0.45)).lerp(enamel, en).toArray(wc, wc.length);
    }
  const walls = make(wp, grid(ROWS, true), wc);

  // floor: slightly domed, darker, with the darker groove between the canal openings
  const openings = e.canals.map((k) => {
    // where the canal's line passes the floor
    const path = k.path.map(V);
    for (let i = 1; i < path.length; i++) {
      const h0 = path[i - 1].clone().sub(bottom).dot(up), h1 = path[i].clone().sub(bottom).dot(up);
      if (h0 >= 0 && h1 < 0) return path[i - 1].clone().lerp(path[i], h0 / (h0 - h1));
    }
    return path[1].clone();
  });
  const FR = 18;
  const fp: number[] = [], fc: number[] = [];
  const line = openings.length > 1 ? new THREE.Line3(openings[0], openings[openings.length - 1]) : null;
  const near = new THREE.Vector3();
  for (let j = 0; j <= FR; j++)
    for (let i = 0; i < SEG; i++) {
      const k = j / FR;
      const flat = at(angs[i], 0, k);
      const open = Math.min(...openings.map((o) => o.distanceTo(flat)));
      const groove = line ? line.closestPointToPoint(flat, true, near).distanceTo(flat) : 1;
      const p = flat.clone().addScaledVector(up, 0.02 * (1 - k * k) - 0.05 * Math.exp(-((open / 0.05) ** 2)));
      fp.push(p.x, p.y, p.z);
      c.copy(floorC).multiplyScalar(1 - 0.35 * Math.exp(-((groove / 0.02) ** 2)) - 0.45 * Math.exp(-((open / 0.055) ** 2))).toArray(fc, fc.length);
    }
  const floor = make(fp, grid(FR, false), fc);
  // a plain disc: the bottom of the hole while the bur goes down
  const disc = bottomDisc(o);
  // the canal openings: small discs a hair above the floor
  const dots = openings.flatMap((o) => {
    const g = new THREE.CircleGeometry(0.036, 28);
    g.applyMatrix4(new THREE.Matrix4().makeBasis(m, up.clone().cross(m), up).setPosition(o.clone().addScaledVector(up, -0.024)));
    return [g];
  });

  // the seal: the tooth's own surface over the opening, with a fine margin
  const SR = 16;
  const sp: number[] = [], sc: number[] = [];
  for (let j = 0; j <= SR; j++)
    for (let i = 0; i < SEG; i++) {
      const k = (j / SR) * 1.004;
      const h = j === SR ? rim[i] : surface(angs[i], k);
      const p = at(angs[i], h, k).addScaledVector(up, 0.003);
      sp.push(p.x, p.y, p.z);
      c.copy(sealC).multiplyScalar(j === SR ? 0.72 : 1).toArray(sc, sc.length);
    }
  const seal = make(sp, grid(SR, false), sc);
  o.free();
  return { walls, floor, disc, dots, seal, depth: Math.max(...rim), discAt: o.discAt, uniforms: o.uniforms, cut: o.cut, dispose: () => [walls, floor, disc, seal, ...dots].forEach((g) => g.dispose()) };
}

/** A filling's cavity: clean walls and floor inside the kit's checked outline, and the composite that fills it.
 *  `floorAt`: the floor's height over the frame's bottom (it is raised over the pulp horns). */
export function fillingCavity(surfaceGeo: THREE.BufferGeometry, c: NonNullable<SurgeryKit['restoration']>['outline'], floorAt: (p: THREE.Vector3) => number) {
  // the walls lean only in their lower part: the outline at the surface is one clean line, also across the fissures
  const top = V(c.bottom).lerp(V(c.top), 0.6).toArray();
  const o = opening(surfaceGeo, { ...c, top, bottomR: [c.half[0] * c.foot, c.half[1] * c.foot], topR: c.half }, 1);
  const { at, surface, up, bottom } = o;
  const FR = 14, WR = 26;
  const rim = ANGLES.map((x) => surface(x, 1));
  const pos: number[] = [], dentin: number[] = [];
  const floorH = (ang: number, k: number) => floorAt(at(ang, 0, k));
  const foot = ANGLES.map((x) => floorH(x, 1));
  // the floor, rounding a little into the wall (a line angle is never sharp)
  for (let j = 0; j <= FR; j++)
    for (let i = 0; i < SEG; i++) {
      const k = (j / FR) * 0.97;
      const h = floorH(ANGLES[i], k) + 0.004 * (j / FR) ** 6;
      pos.push(...at(ANGLES[i], h, k).toArray());
      dentin.push(1);
    }
  for (let j = 1; j <= WR; j++)
    for (let i = 0; i < SEG; i++) {
      const h = foot[i] + 0.006 + (rim[i] - foot[i] - 0.006) * (j / WR);
      pos.push(...at(ANGLES[i], h).toArray());
      // the enamel starts where the wall leaves the dentin
      dentin.push(c.dentin > 0 ? 1 - THREE.MathUtils.smoothstep(h, c.dentin - 0.008, c.dentin + 0.008) : 0);
    }
  const cavity = make(pos, grid(FR + WR, false), new Array(pos.length).fill(1));
  // the composite's free surface: between the floor and the tooth's own surface, inside the walls
  const FILL = 16;
  const floorR = ANGLES.map((x) => Array.from({ length: FILL + 1 }, (_, j) => floorH(x, j / FILL)));
  const topR = ANGLES.map((x, i) => Array.from({ length: FILL + 1 }, (_, j) => (j === FILL ? rim[i] : surface(x, j / FILL))));
  // (the fissures' folded triangles give single stray heights)
  for (let it = 0; it < 2; it++)
    for (let j = 1; j < FILL; j++) {
      const row = topR.map((q) => q[j]);
      for (let i = 0; i < SEG; i++) topR[i][j] = (row[(i + SEG - 1) % SEG] + 2 * row[i] + row[(i + 1) % SEG] + topR[i][j - 1] + topR[i][j + 1]) / 6;
    }
  const fill = make(new Array((FILL + 1) * SEG * 3).fill(0), grid(FILL, false));
  const setLevel = (level: number) => {
    const p = fill.getAttribute('position');
    for (let j = 0; j <= FILL; j++)
      for (let i = 0; i < SEG; i++) {
        // the soft composite creeps up the wall a little
        const h = floorR[i][j] + (topR[i][j] - floorR[i][j]) * Math.min(1, level + 0.05 * (j / FILL) ** 8 * (1 - level));
        const q = at(ANGLES[i], h, j / FILL).addScaledVector(up, 0.002);
        p.setXYZ(j * SEG + i, q.x, q.y, q.z);
      }
    p.needsUpdate = true;
    fill.computeVertexNormals();
  };
  setLevel(1);
  const disc = bottomDisc(o);
  o.free();
  return { cavity, dentin, fill, setLevel, disc, bottom, up, depth: Math.max(...rim), discAt: o.discAt, uniforms: o.uniforms, cut: o.cut, dispose: () => [cavity, fill, disc].forEach((g) => g.dispose()) };
}

/** See-through things read by their outline: clear where one looks straight at the surface, denser at the edges. */
const FRESNEL = (amount: string) =>
  `{ float edge = 1.0 - abs(dot(normalize(vViewPosition), normalize(normal))); diffuseColor.a *= mix(1.0, mix(0.45, 2.6, edge * edge), ${amount}); diffuseColor.a = min(diffuseColor.a, 1.0); }`;
export function glass(mat: THREE.MeshStandardMaterial) {
  mat.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `${FRESNEL('1.0')}\n#include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'glass-edge';
  return mat;
}

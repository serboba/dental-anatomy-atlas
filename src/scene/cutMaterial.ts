import * as THREE from 'three';

/**
 * A MeshStandardMaterial that can "drill away" an ellipsoid region.
 *
 * Fragments inside the ellipsoid (scaled by `amount`) are discarded, and the
 * inside faces of the mesh (back faces) are tinted with `innerColor`, so the
 * hole reads as cut bone / exposed dentin instead of an empty shell.
 * This lets bone removal animate smoothly with no mesh booleans.
 */
export interface CutUniforms {
  uCutCenter: { value: THREE.Vector3 };
  uCutRadii: { value: THREE.Vector3 };
  uCutAmount: { value: number };
  uInnerColor: { value: THREE.Color };
}

export function makeCutMaterial(
  params: THREE.MeshStandardMaterialParameters & { innerColor?: THREE.ColorRepresentation },
): THREE.MeshStandardMaterial & { userData: { cut: CutUniforms } } {
  const { innerColor = '#b5653f', ...rest } = params;
  const mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, ...rest });
  const cut: CutUniforms = {
    uCutCenter: { value: new THREE.Vector3() },
    uCutRadii: { value: new THREE.Vector3(1, 1, 1) },
    uCutAmount: { value: 0 },
    uInnerColor: { value: new THREE.Color(innerColor) },
  };
  mat.userData.cut = cut;

  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, cut);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCutWorld;')
      .replace(
        '#include <project_vertex>',
        '#include <project_vertex>\nvCutWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vCutWorld;
uniform vec3 uCutCenter;
uniform vec3 uCutRadii;
uniform float uCutAmount;
uniform vec3 uInnerColor;`,
      )
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
if (uCutAmount > 0.001) {
  vec3 d = (vCutWorld - uCutCenter) / (uCutRadii * uCutAmount);
  if (dot(d, d) < 1.0) discard;
}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
if (!gl_FrontFacing) diffuseColor.rgb = uInnerColor;`,
      );
  };
  // Distinct cache key so three.js doesn't share the program with plain materials.
  mat.customProgramCacheKey = () => 'cut-material';
  return mat as THREE.MeshStandardMaterial & { userData: { cut: CutUniforms } };
}

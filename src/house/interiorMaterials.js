import * as THREE from 'three';
import { pbrParams } from '../textures/pbr.js';
import { buildWood } from '../textures/naturals.js';
import { buildWeave, buildRug, buildStripedCloth } from '../textures/interior.js';

/**
 * Interior materials. Image-based light and the hemisphere light ignore walls,
 * so indoors they are scaled down in the shader (uIndoor). Sunlight still
 * enters only through the openings, thanks to the shadow maps.
 */
export const indoorLight = { value: 0.4 };

function indoor(mat) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uIndoor = indoorLight;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uIndoor;')
      .replace(
        '#include <aomap_fragment>',
        `#include <aomap_fragment>
        reflectedLight.indirectDiffuse *= uIndoor;
        reflectedLight.indirectSpecular *= uIndoor;`,
      );
  };
  mat.customProgramCacheKey = () => 'indoor';
  return mat;
}

const repeat = (set, r) => {
  for (const t of [set.map, set.normalMap, set.ormMap]) t.repeat.set(r, r);
  return set;
};

let cache = null;

export function getInteriorMaterials() {
  if (cache) return cache;
  const std = (o) => indoor(new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, ...o }));
  // planed boards: larger, softer grain than the weathered exterior wood
  const wood = (o) =>
    std({ ...pbrParams(repeat(buildWood(o), 0.6)), vertexColors: true, normalScale: new THREE.Vector2(0.3, 0.3) });
  const both = { side: THREE.DoubleSide };

  cache = {
    plank: wood({ seed: 21, light: '#a8713f', mid: '#84532c', dark: '#6a4022', greyAmount: 0.04 }),
    beam: wood({ seed: 22, light: '#5a3c26', mid: '#402a1a', dark: '#2e1d12', greyAmount: 0.08 }),
    floor: wood({ seed: 23, light: '#80522e', mid: '#643e22', dark: '#4d2f1a', greyAmount: 0.06 }),
    furniture: wood({ seed: 24, light: '#c08a4c', mid: '#a06c37', dark: '#85572b', greyAmount: 0 }),
    ceiling: std({ ...pbrParams(repeat(buildWeave({ seed: 31 }), 1.6)), ...both }),
    mat: std(pbrParams(repeat(buildWeave({ seed: 32, cells: 64, colors: ['#b5935c', '#a98751', '#bf9e68'] }), 1.4))),
    rug: std(pbrParams(buildRug())),
    mattress: std({ ...pbrParams(repeat(buildStripedCloth(), 2.5)), ...both }),
    red: std({ color: 0xa10f26, roughness: 0.72, ...both }),
    cushion: std({ color: 0xb3141c, roughness: 0.8 }),
    linen: std({ color: 0x8d7454, roughness: 0.95, ...both }),
    fringe: std({ color: 0xc9bb9c, roughness: 1, ...both }),
    pot: std({ color: 0xdedad0, roughness: 0.45 }),
    soil: std({ color: 0x2a1d13, roughness: 1 }),
    leaf: std({ color: 0x2f6b2c, roughness: 0.5, ...both }),
    clay: std({ color: 0x7a4a32, roughness: 0.8 }),
    rattan: std({ color: 0x9b6a38, roughness: 0.6 }),
    metal: std({ color: 0x2b2826, roughness: 0.45, metalness: 0.7 }),
    glow: std({ name: 'lampu', color: 0xffd9a0, emissive: 0xffa550, emissiveIntensity: 2.2, roughness: 0.4 }),
  };
  return cache;
}

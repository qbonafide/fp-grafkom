import * as THREE from 'three';
import { COLORS, TEX } from './params.js';
import { createWoodSet } from './textures/wood.js';
import { createCarvingSet } from './textures/carvings.js';
import { stoneTexture, groundTexture, wovenBambooTexture } from './textures/stone.js';
import { shingleTexture, fasciaTexture, gableBoardTexture } from './textures/shingles.js';

let cache = null;

/**
 * Bangun seluruh material yang dipakai scene.
 * @returns {object} peta nama -> THREE.Material
 */
export function getMaterials() {
  if (cache) return cache;

  const wood = createWoodSet();
  const carvings = createCarvingSet();
  const stoneTex = stoneTexture({ size: TEX.stone.size });
  const groundTex = groundTexture({ size: TEX.ground.size });
  const wovenTex = wovenBambooTexture();

  // Atap: repeat disetel besar supaya sisik terlihat kecil dan rapat.
  const roofTex = shingleTexture({
    size: TEX.shingle.size,
    rows: 14,
    perRow: 12,
    seed: 77,
    // repeat dibiarkan 1: skala sisik diatur lewat UV atap (lihat roof.js)
    repeat: [1, 1],
    anisotropy: TEX.anisotropy,
  });
  const fasciaTex = fasciaTexture({ repeat: [6, 1] });
  const gableTex = gableBoardTexture({ repeat: [3, 2] });

  const ground = groundTex;
  ground.repeat.set(26, 26);

  const plank = wood.plank;
  plank.repeat.set(2, 6);

  const std = (opts) => new THREE.MeshStandardMaterial(opts);

  const mats = {
    // ---- Struktur ----
    stone: std({ map: stoneTex, color: 0xffffff, roughness: 0.94, metalness: 0.0 }),
    post: std({ map: wood.post, color: 0xffffff, roughness: 0.82, metalness: 0.0 }),
    beam: std({ map: wood.beam, color: 0xffffff, roughness: 0.86, metalness: 0.0 }),
    frame: std({ map: wood.frame, color: 0xffffff, roughness: 0.84, metalness: 0.0 }),
    plank: std({ map: plank, color: 0xffffff, roughness: 0.88, metalness: 0.0 }),

    // ---- Atap ----
    roof: std({
      map: roofTex,
      color: 0xffffff,
      roughness: 0.92,
      metalness: 0.0,
      side: THREE.DoubleSide,
    }),
    fascia: std({ map: fasciaTex, color: 0xffffff, roughness: 0.85, metalness: 0.0 }),
    gableBoard: std({
      map: gableTex,
      color: 0xffffff,
      roughness: 0.9,
      metalness: 0.0,
      side: THREE.DoubleSide,
    }),
    ridge: std({ color: new THREE.Color(COLORS.redDark), roughness: 0.7, metalness: 0.0 }),

    // ---- Dinding ----
    wallPlain: std({ map: wood.frame, color: 0xffffff, roughness: 0.86, metalness: 0.0 }),
    door: std({ map: wood.frame, color: 0x8a6a4a, roughness: 0.8, metalness: 0.0 }),
    windowDark: std({ color: 0x0d0a07, roughness: 0.95, metalness: 0.0 }),
    interiorDark: std({ color: 0x120d09, roughness: 1.0, metalness: 0.0, side: THREE.BackSide }),

    // ---- Lain-lain ----
    bamboo: std({ map: wood.bamboo, color: 0xffffff, roughness: 0.8, metalness: 0.0 }),
    woven: std({ map: wovenTex, color: 0xffffff, roughness: 0.9, metalness: 0.0, side: THREE.DoubleSide }),
    ground: std({ map: ground, color: 0xffffff, roughness: 1.0, metalness: 0.0 }),

    // ---- Panel ukir ----
    carvings,
  };

  // Material per panel ukir: satu material per tekstur (texture sharing).
  for (const [key, tex] of Object.entries(carvings)) {
    mats[`carve_${key}`] = std({ map: tex, color: 0xffffff, roughness: 0.78, metalness: 0.0 });
  }

  cache = mats;
  return mats;
}

/** Daftar nama material panel ukir (untuk variasi dinding). */
export const CARVING_KEYS = [
  'sunburstRed',
  'buffaloRed',
  'roosterRed',
  'latticeBlack',
  'sunburstBlack',
  'zigzagBlack',
  'zigzagWhite',
  'latticeWhite',
  'latticeWood',
  'zigzagWood',
  'sunburstYellow',
];

export function disposeMaterials() {
  if (!cache) return;
  const seen = new Set();
  const disposeOne = (m) => {
    if (!m || seen.has(m)) return;
    seen.add(m);
    for (const v of Object.values(m)) {
      if (v && v.isTexture) v.dispose();
    }
    m.dispose();
  };
  for (const m of Object.values(cache)) {
    if (m && m.isMaterial) disposeOne(m);
    else if (m && typeof m === 'object') {
      for (const sub of Object.values(m)) if (sub && sub.isMaterial) disposeOne(sub);
    }
  }
  cache = null;
}

import * as THREE from 'three';
import { ROOF } from './params.js';
import { createFoundation } from './parts/foundation.js';
import { createFloorFrame } from './parts/floorFrame.js';
import { createWalls } from './parts/walls.js';
import { createRoof, disposeGroup } from './parts/roof.js';
import { createGables } from './parts/gables.js';
import { createStairs } from './parts/stairs.js';
import { mergeStaticMeshes } from './geometry/merge.js';

/**
 * Bangun rumah Tongkonan lengkap.
 * @param {object} opts
 * @param {number} opts.liftScale  pengali tinggi ujung atap
 * @param {number} opts.endPower   eksponen lengkung memanjang
 * @returns {THREE.Group}
 */
export function buildTongkonan({ liftScale = 1, endPower = ROOF.endPower } = {}) {
  const root = new THREE.Group();
  root.name = 'tongkonan';

  const foundation = createFoundation();
  const floor = createFloorFrame();
  const walls = createWalls();

  const roof = createRoof({ liftScale, endPower });
  const gables = createGables(roof.userData.roofPoint);

  const stairs = createStairs();

  root.add(foundation, floor, walls, roof, gables, stairs);

  // Gabungkan mesh statis per material -> jumlah draw call turun drastis.
  // Dilakukan per bagian supaya toggle (atap/dinding) tetap bisa menyembunyikan
  // bagian tertentu secara utuh.
  for (const part of [foundation, floor, walls, roof, gables, stairs]) {
    mergeStaticMeshes(part);
  }

  root.userData = {
    liftScale,
    endPower,
    parts: { foundation, floor, walls, roof, gables, stairs },
  };

  return root;
}

/**
 * Dispose seluruh geometry di dalam root (dipakai saat halaman ditutup).
 * Material & tekstur diurus oleh disposeMaterials() di materials.js.
 */
export function disposeTongkonan(root) {
  disposeGroup(root);
}

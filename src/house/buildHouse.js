import * as THREE from 'three';
import { makeHouseParams } from './houseParams.js';
import { makeRoofSurface, buildRoofShell, makeUndersideProbe } from './roofSurface.js';
import { getHouseMaterials as getClayMaterials } from './clayMaterials.js';
import { getPBRMaterials } from './pbrMaterials.js';
import { createBody } from './parts/body.js';
import { createSubstructure } from './parts/substructure.js';
import { createStair } from './parts/stair.js';
import { createTulakSomba } from './parts/tulakSomba.js';
import { createFrontOrnaments } from './parts/kabongo.js';
import { shadowed, resetTint } from './util.js';
import { mergeStaticMeshes } from '../geometry/merge.js';

/**
 * Generator satu rumah Tongkonan dari parameter.
 * @param {object} overrides lihat DEFAULT_HOUSE di houseParams.js
 * @returns {THREE.Group}
 */
export function buildHouse(overrides = {}) {
  const P = makeHouseParams(overrides);
  // ?clay -> material abu-abu polos (untuk menilai bentuk saja)
  const clay = typeof location !== 'undefined' && new URLSearchParams(location.search).has('clay');
  const mats = clay ? getClayMaterials() : getPBRMaterials();
  resetTint(P.seed * 977 + 1);
  const root = new THREE.Group();
  root.name = 'tongkonan';

  // Atap dibangun pertama: bagian lain menyesuaikan sisi bawahnya.
  const surface = makeRoofSurface(P);
  const shell = buildRoofShell(surface, P.roof);
  const roofMesh = shadowed(new THREE.Mesh(shell.geometry, mats.roof));
  roofMesh.name = 'roofShell';
  const roof = new THREE.Group();
  roof.name = 'roof';
  roof.add(roofMesh);
  root.add(roof);

  const underside = makeUndersideProbe(roofMesh);

  const body = createBody(P, mats, underside);
  const substructure = createSubstructure(P, mats);
  const stair = createStair(P, mats);
  const tulakSomba = createTulakSomba(P, mats, underside);
  const ornaments = createFrontOrnaments(P);
  root.add(body, substructure, stair, tulakSomba, ornaments);

  for (const part of [body, substructure, stair, tulakSomba, ornaments]) mergeStaticMeshes(part);

  // Skala seluruh rumah diterapkan paling akhir, setelah semua bagian
  // menyesuaikan diri terhadap atap dalam satuan parameter.
  root.scale.setScalar(P.scale ?? 1);

  root.userData = { params: P, surface, parts: { roof, body, substructure, stair, tulakSomba, ornaments } };
  return root;
}

export function disposeHouse(root) {
  root.traverse((o) => {
    if (o.isMesh) o.geometry?.dispose();
  });
}

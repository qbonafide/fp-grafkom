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
import { createInterior } from './parts/interior.js';
import { shadowed, resetTint, detail } from './util.js';
import { mergeStaticMeshes } from '../geometry/merge.js';
import { measureParts } from '../info/picker.js';

/** Build one Tongkonan house from parameters (see houseParams.js). */
export function buildHouse(overrides = {}) {
  const P = makeHouseParams(overrides);
  // ?clay = plain grey materials for shape checks
  const clay = typeof location !== 'undefined' && new URLSearchParams(location.search).has('clay');
  const mats = clay ? getClayMaterials() : getPBRMaterials();
  resetTint(P.seed * 977 + 1);
  detail.low = !!P.low;
  const root = new THREE.Group();
  root.name = 'tongkonan';

  // Roof first: the other parts fit against its underside
  const surface = makeRoofSurface(P);
  const roofOpts = P.low
    ? { ...P.roof, segU: Math.round(P.roof.segU / 3), segV: Math.round(P.roof.segV / 3) }
    : P.roof;
  const shell = buildRoofShell(surface, roofOpts);
  tintRoof(shell.geometry, P.roofAge ?? 0.5, P.seed);
  const roofMesh = shadowed(new THREE.Mesh(shell.geometry, mats.roof));
  roofMesh.name = 'roofShell';
  const roof = new THREE.Group();
  roof.name = 'roof';
  roof.add(roofMesh);
  root.add(roof);

  const underside = makeUndersideProbe(shell);

  const body = createBody(P, mats, underside);
  const substructure = createSubstructure(P, mats);
  const stair = createStair(P, mats);
  const tulakSomba = createTulakSomba(P, mats, underside);
  const ornaments = createFrontOrnaments(P);
  root.add(body, substructure, stair, tulakSomba, ornaments);

  // part bounding boxes for click info, measured while the parts still exist
  const partBoxes = measureParts(root);

  // merge per building: one mesh per material
  mergeStaticMeshes(root);

  // furnished interior: merged on its own so it can be toggled
  const interior = P.low ? null : createInterior(P, underside);
  if (interior) root.add(interior);

  // scale last, after all parts are fitted
  root.scale.setScalar(P.scale ?? 1);

  detail.low = false;
  root.userData = { params: P, partBoxes, surface, parts: { roof, body, substructure, stair, tulakSomba, ornaments } };
  if (interior) {
    Object.assign(root.userData, {
      interior,
      dark: body.getObjectByName('interior'),
      door: body.getObjectByName('doorPivot'),
    });
  }
  return root;
}

/** Roof age as vertex color: old roofs darker and greener (moss). */
export function tintRoof(geo, age, seed) {
  const pos = geo.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const young = [1.12, 1.02, 0.86];
  const old = [0.66, 0.74, 0.6];
  const ph = seed * 1.7;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const n = 0.5 + 0.25 * Math.sin(x * 0.9 + z * 0.37 + ph) + 0.25 * Math.sin(z * 0.61 - y * 0.8 + ph * 2);
    const t = Math.min(1, Math.max(0, age + (n - 0.5) * 0.5));
    col[i * 3] = young[0] + (old[0] - young[0]) * t;
    col[i * 3 + 1] = young[1] + (old[1] - young[1]) * t;
    col[i * 3 + 2] = young[2] + (old[2] - young[2]) * t;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
}

export function disposeHouse(root) {
  root.traverse((o) => {
    if (o.isMesh) o.geometry?.dispose();
  });
}

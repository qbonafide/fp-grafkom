import * as THREE from 'three';
import { buildPaving } from '../textures/naturals.js';
import { pbrParams } from '../textures/pbr.js';
import { applyWeathering } from '../house/weathering.js';
import { bevelBox } from '../house/util.js';
import { getPBRMaterials } from '../house/pbrMaterials.js';
import { makeHouseParams } from '../house/houseParams.js';
import { groundHeight } from './terrain.js';
import { STREET, HOUSES, toWorld } from './plan.js';
import { mulberry32 } from '../textures/noise.js';

/** Paved street between the rows, side paths to each house, and curb stones. */
export const PAVE_LIFT = 0.05; // paving sits slightly above the ground

/** Side path per house: from the stair foot straight to the street (passes the terrace entrance). */
export function sidePaths() {
  const half = STREET.width / 2;
  return HOUSES.map((h) => {
    const P = makeHouseParams(h.params);
    const s = P.scale ?? 1;
    const S = P.stair;
    const stairX = S.side * (P.derived.floorHalfWidth + S.landingDepth / 2);
    const zFoot = S.landingZ + S.landingLength / 2 + (S.treads + 1) * S.run;
    const [fx, fz] = toWorld(h, stairX * s, zFoot * s);
    const towardStreet = Math.sign(STREET.z - fz);
    return {
      x0: fx - 0.7,
      x1: fx + 0.7,
      z0: Math.min(fz, STREET.z - towardStreet * half),
      z1: Math.max(fz, STREET.z - towardStreet * half),
    };
  });
}

/** Is (x, z) on paving? */
export function onPaving(x, z, pad = 0) {
  const half = STREET.width / 2 + pad;
  if (x > STREET.x0 - pad && x < STREET.x1 + pad && Math.abs(z - STREET.z) < half) return true;
  return sidePaths().some((p) => x > p.x0 - pad && x < p.x1 + pad && z > p.z0 - pad && z < p.z1 + pad);
}

/** Paved rectangle following the terrain, UVs in meters. */
function pavedRect(x0, x1, z0, z1, step = 1) {
  const nx = Math.max(1, Math.ceil((x1 - x0) / step));
  const nz = Math.max(1, Math.ceil((z1 - z0) / step));
  const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, nx, nz);
  g.rotateX(-Math.PI / 2);
  g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
  const pos = g.attributes.position;
  const uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setY(i, groundHeight(x, z) + PAVE_LIFT);
    uv.setXY(i, x, -z);
  }
  g.computeVertexNormals();
  return g;
}

export function createStreet() {
  const group = new THREE.Group();
  group.name = 'jalan';

  const set = buildPaving();
  for (const t of [set.map, set.normalMap, set.ormMap]) t.repeat.set(0.5, 0.5);
  const paveMat = applyWeathering(new THREE.MeshStandardMaterial(pbrParams(set)), { dirt: 0, fade: 0.08, moss: 0.18, mossColor: 0x4b5632 });

  const half = STREET.width / 2;
  const main = new THREE.Mesh(pavedRect(STREET.x0, STREET.x1, STREET.z - half, STREET.z + half), paveMat);
  main.receiveShadow = true;
  main.name = 'jalanUtama';
  group.add(main);
  for (const p of sidePaths()) {
    const m = new THREE.Mesh(pavedRect(p.x0, p.x1, p.z0, p.z1, 0.6), paveMat);
    m.receiveShadow = true;
    group.add(m);
  }

  // curb stones along both sides, broken at the side paths
  const stoneMat = getPBRMaterials().stone;
  const rnd = mulberry32(5);
  const kerbGeo = bevelBox(0.5, 0.2, 0.22);
  const mats = [];
  const paths = sidePaths();
  for (const side of [-1, 1]) {
    const z = STREET.z + side * (half + 0.11);
    for (let x = STREET.x0 + 0.26; x < STREET.x1; x += 0.52) {
      if (paths.some((p) => x > p.x0 - 0.3 && x < p.x1 + 0.3 && z > p.z0 - 0.4 && z < p.z1 + 0.4)) continue;
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler((rnd() - 0.5) * 0.04, (rnd() - 0.5) * 0.06, (rnd() - 0.5) * 0.04));
      m.compose(new THREE.Vector3(x, groundHeight(x, z) + 0.06, z), q, new THREE.Vector3(1, 0.85 + rnd() * 0.3, 1));
      mats.push(m);
    }
  }
  const kerbs = new THREE.InstancedMesh(kerbGeo, stoneMat, mats.length);
  mats.forEach((m, i) => kerbs.setMatrixAt(i, m));
  kerbs.castShadow = true;
  kerbs.receiveShadow = true;
  kerbs.name = 'batuTepi';
  group.add(kerbs);
  return group;
}

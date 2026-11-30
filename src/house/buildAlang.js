import * as THREE from 'three';
import { makeHouseParams } from './houseParams.js';
import { makeRoofSurface, buildRoofShell, makeUndersideProbe } from './roofSurface.js';
import { getHouseMaterials as getClayMaterials } from './clayMaterials.js';
import { getPBRMaterials } from './pbrMaterials.js';
import { createBody } from './parts/body.js';
import { tintRoof } from './buildHouse.js';
import { box, stone, shadowed, resetTint, detail, linspace } from './util.js';
import { mergeStaticMeshes } from '../geometry/merge.js';

/**
 * Alang (rice barn): a small tongkonan from the same generator, with smooth
 * palm-trunk posts and a bamboo platform between them. (Not used in the current village.)
 */
export const DEFAULT_ALANG = {
  scale: 1,
  body: { length: 3.8, width: 2.7, floorY: 2.5, floorThickness: 0.25, floorOverhang: 0.3, wallHeight: 1.45, wallThickness: 0.1 },
  roof: {
    ridgeMinY: 5.6,
    ridgeMinZ: 0,
    frontOverhang: 2.6,
    backOverhang: 2.6,
    frontTipY: 8.7,
    backTipY: 8.7,
    frontPower: 2.3,
    backPower: 2.3,
    eaveY: 4.15,
    sideOverhang: 0.5,
    eavePowerFront: 2.0,
    eavePowerBack: 2.0,
    frontTipDepth: 0.9,
    backTipDepth: 0.9,
    frontTipLean: -0.35,
    backTipLean: -0.35,
    tipHalfWidthRatio: 0.45,
    crossPower: 1.5,
    thickness: 0.36,
    segU: 90,
    segV: 28,
  },
  openings: {
    door: { width: 0.6, height: 1.0, sill: 0.2 },
    window: { width: 0.5, height: 0.42, sill: 0.42 }, // only drives the panel rows
    front: [],
    back: [],
    left: [],
    right: [],
    framing: 0.95,
  },
  floorBeams: {
    sill: { width: 0.24, height: 0.3, projection: 0.45 },
    cross: { width: 0.2, height: 0.26, projection: 0.3 },
  },
  stair: { enabled: false, side: -1, landingZ: 0 },
  palm: { radius: 0.17, rows: 3 },
  bale: { height: 0.78 },
};

let palmMat = null;
let bambooMat = null;
function alangMats(base) {
  if (!palmMat) {
    palmMat = new THREE.MeshStandardMaterial({ color: 0x8c8073, roughness: 0.48, metalness: 0, vertexColors: true });
    bambooMat = new THREE.MeshStandardMaterial({ color: 0x83704c, roughness: 0.6, metalness: 0, vertexColors: true });
  }
  return { ...base, palm: palmMat, bamboo: bambooMat };
}

/** Slightly bulging palm trunk with faint rings. */
function palmTrunk(r, h, seed) {
  const g = new THREE.CylinderGeometry(r * 0.92, r, h, detail.low ? 8 : 20, detail.low ? 2 : 12);
  const pos = g.attributes.position;
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / h + 0.5;
    const bulge = 1 + 0.06 * Math.sin(y * Math.PI) + 0.012 * Math.sin(y * 60 + seed);
    pos.setX(i, pos.getX(i) * bulge);
    pos.setZ(i, pos.getZ(i) * bulge);
    const ring = 0.9 + 0.1 * Math.sin(y * 70 + seed * 3);
    const dirt = 0.75 + 0.25 * Math.min(1, y * 3);
    col.set([ring * dirt, ring * dirt * 0.98, ring * dirt * 0.95], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

function bambooPole(r, len, seed) {
  const g = new THREE.CylinderGeometry(r, r, len, detail.low ? 5 : 8, detail.low ? 1 : 6);
  g.rotateZ(Math.PI / 2);
  const pos = g.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const tone = 0.85 + ((seed * 0.618) % 1) * 0.3;
  for (let i = 0; i < pos.count; i++) {
    const node = Math.abs(Math.sin((pos.getX(i) + seed) * 4.2)) > 0.97 ? 0.7 : 1;
    col.set([tone * node, tone * node * 0.95, tone * node * 0.8], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

function createAlangBase(P, mats) {
  const g = new THREE.Group();
  g.name = 'alangBase';
  const { halfLength: hl, halfWidth: hw, floorBottom } = P.derived;
  const R = P.palm.radius;
  const xs = [-hw + 0.08, hw - 0.08];
  const zs = linspace(-hl + 0.25, hl - 0.25, P.palm.rows);
  let seed = P.seed * 41;
  const stoneH = 0.32;

  for (const x of xs) {
    for (const z of zs) {
      g.add(stone(0.6, stoneH, mats.stone, x, z, seed++));
      const h = floorBottom - stoneH + 0.05;
      const trunk = shadowed(new THREE.Mesh(palmTrunk(R, h, seed), mats.palm));
      trunk.position.set(x, stoneH - 0.03 + h / 2, z);
      g.add(trunk);
    }
  }

  // bamboo platform
  const by = P.bale.height;
  for (const z of zs) g.add(box(hw * 2 + 0.5, 0.16, 0.12, mats.beam, 0, by - 0.1, z));
  for (const x of [-hw + 0.3, hw - 0.3]) g.add(box(0.1, 0.12, hl * 2 - 0.1, mats.beam, x, by - 0.02 - 0.08, 0));
  const slat = 0.085;
  for (let x = -hw + 0.06; x <= hw - 0.06; x += slat) {
    const pole = shadowed(new THREE.Mesh(bambooPole(0.038, hl * 2 + 0.2, seed++), mats.bamboo));
    pole.rotation.y = Math.PI / 2;
    pole.position.set(x, by + 0.03, 0);
    g.add(pole);
  }

  for (const x of xs) g.add(box(0.26, 0.24, hl * 2 + 0.9, mats.beam, x, floorBottom - 0.12, 0));
  return g;
}

export function buildAlang(overrides = {}) {
  const P = makeHouseParams({ ...DEFAULT_ALANG, ...overrides, body: { ...DEFAULT_ALANG.body, ...(overrides.body || {}) }, roof: { ...DEFAULT_ALANG.roof, ...(overrides.roof || {}) } });
  P.palm = { ...DEFAULT_ALANG.palm, ...(overrides.palm || {}) };
  P.bale = { ...DEFAULT_ALANG.bale, ...(overrides.bale || {}) };
  const clay = typeof location !== 'undefined' && new URLSearchParams(location.search).has('clay');
  const mats = alangMats(clay ? getClayMaterials() : getPBRMaterials());
  resetTint(P.seed * 613 + 7);
  detail.low = !!P.low;

  const root = new THREE.Group();
  root.name = 'alang';
  const surface = makeRoofSurface(P);
  const roofOpts = P.low ? { ...P.roof, segU: 30, segV: 10 } : P.roof;
  const shell = buildRoofShell(surface, roofOpts);
  tintRoof(shell.geometry, P.roofAge ?? 0.5, P.seed);
  const roofMesh = shadowed(new THREE.Mesh(shell.geometry, mats.roof));
  roofMesh.name = 'roofShell';
  root.add(roofMesh);

  const underside = makeUndersideProbe(shell);
  const body = createBody(P, mats, underside);
  const base = createAlangBase(P, mats);
  root.add(body, base);
  mergeStaticMeshes(root);
  root.scale.setScalar(P.scale ?? 1);
  detail.low = false;
  root.userData = { params: P };
  return root;
}

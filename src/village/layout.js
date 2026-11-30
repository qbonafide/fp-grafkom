import * as THREE from 'three';
import { buildHouse } from '../house/buildHouse.js';
import { makeHouseParams } from '../house/houseParams.js';
import { groundHeight } from './terrain.js';
import { HOUSES } from './plan.js';

/** Village layout: five identical tongkonan in two facing rows, each with LOD. */
export const LOD_DISTANCE = 34; // switch to low detail beyond this (m)

export function villagePlan() {
  return { houses: HOUSES, alangs: [] };
}

/**
 * Colliders for one house, derived from the same parameters as its geometry:
 *   boxes  {x, z, rot, hx, hz, bottom, top}: block only within bottom..top
 *   floors {x, z, rot, hx, hz, h0, h1}: walkable, height ramps from h0 (-z) to h1 (+z)
 */
export function houseColliders(item) {
  const P = makeHouseParams(item.params);
  const s = P.scale ?? 1;
  const base = groundHeight(item.x, item.z) + 0.02;
  const { halfLength: hl, halfWidth: hw, floorHalfWidth: fhw, wallTop } = P.derived;
  const { floorY } = P.body;
  const S = P.stair;
  const T = P.terrace;
  const side = S.side;
  const boxes = [];
  const floors = [];
  const B = (cx, cz, hx, hz, bottom, top) => boxes.push({ cx, cz, hx, hz, bottom, top });
  const F = (cx, cz, hx, hz, h0, h1 = h0) => floors.push({ cx, cz, hx, hz, h0, h1 });

  // stilts under the floor
  B(0, 0, hw + 0.2, hl + 0.3, -1, floorY - 0.3);
  // walls above the floor (blocks while on the landing)
  B(0, 0, hw + 0.06, hl + 0.2, floorY - 0.3, wallTop + 1);

  // terrace: fence on three sides, entrance in the side fence
  const tz0 = hl + 0.05;
  const tz1 = hl + T.depth;
  const fTop = T.height + T.fenceHeight;
  const gs = T.gateSide;
  const gz0 = T.gateZ - T.gateWidth / 2;
  const gz1 = T.gateZ + T.gateWidth / 2;
  B(0, tz1 - 0.03, hw, 0.07, -1, fTop);
  for (const sx of [-1, 1]) {
    const x = sx * (hw - 0.03);
    if (sx === gs) {
      B(x, (tz0 + gz0) / 2, 0.07, (gz0 - tz0) / 2, -1, fTop);
      B(x, (gz1 + tz1) / 2, 0.07, (tz1 - gz1) / 2, -1, fTop);
    } else {
      B(x, (tz0 + tz1) / 2, 0.07, (tz1 - tz0) / 2, -1, fTop);
    }
  }
  // terrace floor overlaps the entrance step (no gap at the threshold)
  F(0, (tz0 + tz1) / 2, hw + 0.05, (tz1 - tz0) / 2 - 0.02, T.height);
  F(gs * (hw + T.stepDepth / 2 + 0.02), T.gateZ, T.stepDepth / 2 + 0.08, T.gateWidth / 2 + 0.05, T.height / 2);

  // stair ramp, handrails, landing
  const risers = S.treads + 1;
  const lz0 = S.landingZ - S.landingLength / 2;
  const lz1 = S.landingZ + S.landingLength / 2;
  const zBottom = lz1 + risers * S.run;
  const lx0 = fhw;
  const lx1 = fhw + S.landingDepth;
  const cx = side * (lx0 + lx1) / 2;
  const half = S.width / 2;
  F(cx, (lz1 + zBottom) / 2, half, (zBottom - lz1) / 2, floorY, 0);
  for (const e of [-1, 1]) B(cx + e * (half + 0.08), (lz1 + zBottom) / 2, 0.06, (zBottom - lz1) / 2, -1, 30);
  F(side * (lx0 + lx1) / 2, S.landingZ, (lx1 - lx0) / 2, S.landingLength / 2, floorY);
  B(side * (lx1 - 0.04), S.landingZ, 0.06, S.landingLength / 2, floorY - 0.3, floorY + 2);
  B(side * (lx0 + lx1) / 2, lz0 + 0.04, (lx1 - lx0) / 2, 0.06, floorY - 0.3, floorY + 2);

  for (const z of [hl + P.tulakSomba.frontGap, -hl - P.tulakSomba.backGap]) B(0, z, 0.55, 0.55, -1, 30);

  const c = Math.cos(item.rotY);
  const sn = Math.sin(item.rotY);
  const toW = (b) => {
    const lx = b.cx * s;
    const lz = b.cz * s;
    return { x: item.x + lx * c + lz * sn, z: item.z - lx * sn + lz * c, rot: item.rotY, hx: b.hx * s, hz: b.hz * s };
  };
  return {
    boxes: boxes.map((b) => ({ ...toW(b), bottom: base + b.bottom * s, top: base + b.top * s })),
    floors: floors.map((f) => ({ ...toW(f), h0: base + f.h0 * s, h1: base + f.h1 * s })),
  };
}

/** Build the village incrementally (one building per tick) so the first frame shows fast. */
export function buildVillage({ parent, onBuilt, mainHigh = null }) {
  const group = new THREE.Group();
  group.name = 'kampung';
  parent.add(group);
  const plan = villagePlan();
  const items = plan.houses;
  const colliders = items.map(houseColliders);

  const lods = items.map((it) => {
    const lod = new THREE.LOD();
    lod.name = it.kind;
    lod.position.set(it.x, groundHeight(it.x, it.z) + 0.02, it.z);
    lod.rotation.y = it.rotY;
    lod.userData.item = it;
    group.add(lod);
    return lod;
  });

  const tick = () => new Promise((r) => setTimeout(r, 0));
  const ready = (async () => {
    const mainIdx = items.findIndex((it) => it.main);
    if (mainHigh) lods[mainIdx].addLevel(mainHigh, 0);
    for (let i = 0; i < items.length; i++) {
      const low = buildHouse({ ...items[i].params, low: true });
      onBuilt?.(low);
      lods[i].addLevel(low, mainHigh && i === mainIdx ? LOD_DISTANCE : 0);
      await tick();
    }
    const order = items.map((_, i) => i).filter((i) => !(mainHigh && i === mainIdx));
    order.sort((a, b) => Math.hypot(items[a].x, items[a].z) - Math.hypot(items[b].x, items[b].z));
    for (const i of order) {
      const high = buildHouse({ ...items[i].params, low: false });
      onBuilt?.(high);
      const lowObj = lods[i].levels[0].object;
      lods[i].remove(lowObj);
      lods[i].levels.length = 0;
      lods[i].addLevel(high, 0);
      lods[i].addLevel(lowObj, LOD_DISTANCE);
      await tick();
    }
  })();

  return { group, plan, lods, ready, colliders };
}

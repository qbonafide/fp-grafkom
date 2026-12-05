import * as THREE from 'three';
import { buildHouse } from '../house/buildHouse.js';
import { makeHouseParams } from '../house/houseParams.js';
import { groundHeight } from './terrain.js';
import { interiorLayout } from '../house/interiorPlan.js';
import { HOUSES } from './plan.js';

/** Village layout: five identical tongkonan in two facing rows, each with LOD. */
export const LOD_DISTANCE = 34; // switch to low detail beyond this (m)

export function villagePlan() {
  return { houses: HOUSES, alangs: [] };
}

/**
 * Colliders for one house, derived from the same parameters as its geometry:
 *   boxes  {x, z, rot, hx, hz, bottom, top}: block only within bottom..top
 *           cam: also blocks the camera, body = false: blocks only the camera
 *   floors {x, z, rot, hx, hz, h0, h1}: walkable, height ramps from h0 (-z) to h1 (+z)
 *   rooms  {x, z, rot, hx, hz, bottom, top, ceiling, house}: indoor volume (tighter camera)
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
  const B = (cx, cz, hx, hz, bottom, top, o = {}) => boxes.push({ cx, cz, hx, hz, bottom, top, ...o });
  const F = (cx, cz, hx, hz, h0, h1 = h0, turn = 0) => floors.push({ cx, cz, hx, hz, h0, h1, turn });
  const CAM = { cam: true };
  const CAM_ONLY = { cam: true, body: false };

  // stilts under the floor
  B(0, 0, hw + 0.2, hl + 0.3, -1, floorY - 0.3, CAM);

  // walls above the floor: one box per wall, with a gap at the door
  const L = interiorLayout(P);
  const D = P.openings.door;
  const w0 = floorY - 0.3;
  const w1 = wallTop + 1;
  const xOut = hw + 0.06;
  const zOut = hl + 0.2;
  const wx = (L.ix + xOut) / 2;
  const whx = (xOut - L.ix) / 2;
  const d0 = S.landingZ - D.width / 2;
  const d1 = S.landingZ + D.width / 2;
  for (const sz of [-1, 1]) B(0, (sz * (L.iz + zOut)) / 2, xOut, (zOut - L.iz) / 2, w0, w1, CAM);
  B(-side * wx, 0, whx, zOut, w0, w1, CAM);
  B(side * wx, (d0 - zOut) / 2, whx, (d0 + zOut) / 2, w0, w1, CAM);
  B(side * wx, (d1 + zOut) / 2, whx, (zOut - d1) / 2, w0, w1, CAM);
  // camera only: door lintel, floor, and the roof space above the tie beams
  B(side * wx, S.landingZ, whx, D.width / 2, floorY + D.sill + D.height, w1, CAM_ONLY);
  B(0, 0, hw, hl, w0 - 0.1, L.floor, CAM_ONLY);
  B(0, 0, hw, hl, wallTop - 0.05, w1, CAM_ONLY);
  // roof space (stays below the roof surface, which drops toward the eaves)
  B(0, 0, hw, hl, w1 - 0.05, w1 + 0.3, CAM_ONLY);
  B(0, 0, 1.5, hl, w1 - 0.05, P.roof.ridgeMinY - 0.9, CAM_ONLY);

  // indoor floor (reaching the landing) and small ramps over the door sill
  F(0, 0, hw + P.body.floorOverhang + 0.02, hl, floorY);
  F(0, 0, hw - P.body.wallThickness, hl - P.body.wallThickness, L.floor);
  // ramp between distances a < b from the house center line, across the door wall;
  // turned 90 degrees so the region's own z runs along the house's x
  const across = (a, b, ha, hb) => {
    const [h0, h1] = side > 0 ? [ha, hb] : [hb, ha];
    F((side * (a + b)) / 2, S.landingZ, D.width / 2, (b - a) / 2, h0, h1, Math.PI / 2);
  };
  const sillY = floorY + D.sill;
  across(L.ix - 0.3, L.ix, L.floor, sillY);
  across(L.ix, xOut, sillY, sillY);
  across(xOut, xOut + 0.3, sillY, floorY);

  // partition and furniture
  const pt = L.partition;
  for (const sx of [-1, 1]) {
    B((sx * (pt.halfOpening + L.ix)) / 2, pt.z, (L.ix - pt.halfOpening) / 2, pt.thickness / 2, w0, L.floor + pt.height);
    B(sx * pt.halfOpening, pt.z, 0.05, 0.05, w0, wallTop);
  }
  for (const f of Object.values(L.furniture)) {
    B(f.x, f.z, f.hx, f.hz, w0, L.floor + f.h, f.cam ? CAM : {});
    if (!f.cam) F(f.x, f.z, f.hx, f.hz, L.floor + f.h);
  }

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
    return { x: item.x + lx * c + lz * sn, z: item.z - lx * sn + lz * c, rot: item.rotY + (b.turn ?? 0), hx: b.hx * s, hz: b.hz * s };
  };
  const span = (b) => ({ bottom: base + b.bottom * s, top: base + b.top * s });
  const room = { cx: 0, cz: 0, hx: hw, hz: hl, bottom: floorY - 0.2, top: w1 };
  const ceiling = base + (wallTop - 0.05) * s; // bottom of the camera-only roof box
  return {
    boxes: boxes.map((b) => ({ ...toW(b), ...span(b), cam: !!b.cam, body: b.body !== false })),
    rooms: [{ ...toW(room), ...span(room), ceiling, house: HOUSES.indexOf(item) }],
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

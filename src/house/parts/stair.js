import * as THREE from 'three';
import { box, column, beamBetween, stone } from '../util.js';

/**
 * Side stair (-X): runs along the side wall, foot at the front, climbing back
 * to a fenced landing at the side door.
 */
export function createStair(P, mats) {
  const g = new THREE.Group();
  g.name = 'stair';
  const S = P.stair;
  const side = S.side;
  const { floorY } = P.body;
  const { floorHalfWidth } = P.derived;

  const risers = S.treads + 1;
  const rise = floorY / risers;
  const run = S.run;

  // Landing
  const lx0 = floorHalfWidth;
  const lx1 = floorHalfWidth + S.landingDepth;
  const lz0 = S.landingZ - S.landingLength / 2;
  const lz1 = S.landingZ + S.landingLength / 2; // stair arrives here
  const deckT = 0.1;
  const X = (d) => side * d; // distance -> x on the stair side

  g.add(box(S.landingDepth, deckT, S.landingLength, mats.plank, X((lx0 + lx1) / 2), floorY - deckT / 2, S.landingZ));
  g.add(box(0.12, 0.2, S.landingLength, mats.beam, X(lx1 - 0.06), floorY - deckT - 0.1, S.landingZ));

  let seed = P.seed * 307;
  for (const z of [lz0 + 0.08, lz1 - 0.08]) {
    g.add(stone(0.4, 0.25, mats.stone, X(lx1 - 0.08), z, seed++));
    g.add(column(0.16, 0.23, floorY - deckT, mats.post, X(lx1 - 0.08), z));
  }

  // landing fence: outer and back sides
  const rh = S.railHeight;
  const railPost = (x, z) => column(0.08, floorY, floorY + rh + 0.05, mats.beam, x, z);
  g.add(railPost(X(lx1 - 0.05), lz0 + 0.05), railPost(X(lx0 + 0.05), lz0 + 0.05));
  for (const h of [rh, rh * 0.5]) {
    g.add(box(0.06, 0.07, S.landingLength, mats.beam, X(lx1 - 0.05), floorY + h, S.landingZ));
    g.add(box(S.landingDepth, 0.07, 0.06, mats.beam, X((lx0 + lx1) / 2), floorY + h, lz0 + 0.05));
  }

  const cx = (lx0 + lx1) / 2;
  const half = S.width / 2;
  const zTop = lz1;
  const zBottom = zTop + risers * run;

  // stringers
  const strW = 0.07;
  const strH = 0.24;
  for (const e of [-1, 1]) {
    const x = X(cx + e * (half + strW / 2));
    const b = beamBetween([x, -0.05 - 0.08, zBottom + 0.05], [x, floorY - 0.08, zTop], strW, strH, mats.stair);
    g.add(b);
  }

  // open plank treads
  for (let i = 1; i <= S.treads; i++) {
    const y = i * rise;
    const zf = zTop + (risers - i) * run;
    g.add(box(S.width, 0.045, run + 0.03, mats.stair, X(cx), y - 0.0225, zf - run / 2));
  }

  // handrails: posts + two sloped rails
  const zAt = (y) => zTop + (1 - y / floorY) * (zBottom - zTop);
  for (const e of [-1, 1]) {
    const x = X(cx + e * (half + strW / 2));
    const postW = 0.09;
    g.add(column(postW, 0, rh + 0.1, mats.beam, x, zBottom - 0.12));
    g.add(column(postW, floorY - 0.1, floorY + rh + 0.05, mats.beam, x, zTop + 0.05));
    const yMid = floorY * 0.5;
    g.add(column(postW * 0.85, yMid - 0.2, yMid + rh + 0.02, mats.beam, x, zAt(yMid)));
    for (const h of [rh, rh * 0.5]) {
      g.add(beamBetween([x, h, zBottom - 0.12], [x, floorY + h, zTop + 0.05], 0.06, 0.07, mats.beam));
    }
    g.add(stone(0.36, 0.14, mats.stone, x, zBottom - 0.05, seed++));
  }

  g.userData.door = { side, z: S.landingZ };
  return g;
}

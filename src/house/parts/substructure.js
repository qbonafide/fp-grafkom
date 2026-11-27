import * as THREE from 'three';
import { box, column, stone, linspace } from '../util.js';

/**
 * Kolong rumah: tiang kayu persegi di atas umpak batu, dua tingkat balok
 * pengikat yang menembus tiang, dan teras depan rendah berpagar papan.
 */
export function createSubstructure(P, mats) {
  const g = new THREE.Group();
  g.name = 'substructure';
  const S = P.stilts;
  const { halfLength: hl, halfWidth: hw, floorBottom } = P.derived;

  const xs = linspace(-hw + S.inset, hw - S.inset, S.rows);
  const zs = linspace(-hl + S.inset, hl - S.inset, S.cols);
  let seed = P.seed * 101;

  // --- Tiang + umpak ---
  for (const x of xs) {
    for (const z of zs) {
      g.add(stone(S.stoneWidth, S.stoneHeight, mats.stone, x, z, seed++));
      g.add(column(S.size, S.stoneHeight - 0.02, floorBottom, mats.post, x, z));
    }
  }

  // --- Balok pengikat dua tingkat, menembus tiang terluar ---
  const pj = S.tieProjection;
  for (const y of S.tieLevels) {
    for (const x of xs) {
      const len = zs[zs.length - 1] - zs[0] + pj * 2;
      g.add(box(S.tieWidth, S.tieHeight, len, mats.beam, x, y, 0));
    }
    for (const z of zs) {
      const len = xs[xs.length - 1] - xs[0] + pj * 2;
      g.add(box(len, S.tieHeight, S.tieWidth, mats.beam, 0, y + S.tieHeight, z));
    }
  }

  // --- Teras depan rendah ---
  const T = P.terrace;
  const z0 = hl + 0.05;
  const z1 = hl + T.depth;
  const deckT = 0.1;
  g.add(box(hw * 2, deckT, z1 - z0, mats.plank, 0, T.height - deckT / 2, (z0 + z1) / 2));

  // tiang teras + umpak kecil
  const tx = linspace(-hw + 0.15, hw - 0.15, 3);
  for (const x of tx) {
    g.add(stone(0.42, 0.25, mats.stone, x, z1 - 0.15, seed++));
    g.add(column(0.18, 0.23, T.height - deckT, mats.post, x, z1 - 0.15));
  }

  // pagar papan vertikal (depan + dua sisi)
  const plankW = 0.2;
  const gap = 0.025;
  const fy0 = T.height;
  const fy1 = T.height + T.fenceHeight;
  const plank = (x, z, alongX) =>
    box(alongX ? plankW - gap : 0.05, fy1 - fy0, alongX ? 0.05 : plankW - gap, mats.plank, x, (fy0 + fy1) / 2, z);

  for (let x = -hw + plankW / 2; x < hw; x += plankW) g.add(plank(x, z1 - 0.03, true));
  for (const sign of [-1, 1]) {
    for (let z = z0 + plankW / 2; z < z1 - 0.05; z += plankW) g.add(plank(sign * (hw - 0.03), z, false));
  }
  // tiang sudut & tiang tengah pagar
  for (const x of [-hw + 0.03, 0, hw - 0.03]) g.add(column(0.12, fy0 - 0.02, fy1 + 0.12, mats.post, x, z1 - 0.03));
  for (const sign of [-1, 1]) g.add(column(0.12, fy0 - 0.02, fy1 + 0.12, mats.post, sign * (hw - 0.03), z0 + 0.06));
  // palang atas pagar
  g.add(box(hw * 2 + 0.06, 0.08, 0.09, mats.beam, 0, fy1 + 0.04, z1 - 0.03));
  for (const sign of [-1, 1]) g.add(box(0.09, 0.08, z1 - z0, mats.beam, sign * (hw - 0.03), fy1 + 0.04, (z0 + z1) / 2));

  return g;
}

import * as THREE from 'three';
import { box, column, beamBetween, stone } from '../util.js';

/**
 * Tangga samping (sisi -X): menempel sejajar dinding samping, kaki di arah
 * depan, naik ke belakang menuju bordes di depan pintu samping.
 *
 *  - dua balok ibu tangga miring
 *  - anak tangga papan terbuka (tanpa penutup tegak)
 *  - pagar kedua sisi: tiang pegangan + dua palang miring sejajar
 *  - bordes rata lantai, ditopang tiang sendiri, berpagar
 */
export function createStair(P, mats) {
  const g = new THREE.Group();
  g.name = 'stair';
  const S = P.stair;
  const side = S.side;
  const { floorY } = P.body;
  const { floorHalfWidth } = P.derived;

  const risers = S.treads + 1; // anak tangga + naik terakhir ke bordes
  const rise = floorY / risers;
  const run = S.run;

  // Bordes
  const lx0 = floorHalfWidth; // jarak dari sumbu ke tepi dalam bordes
  const lx1 = floorHalfWidth + S.landingDepth;
  const lz0 = S.landingZ - S.landingLength / 2; // belakang
  const lz1 = S.landingZ + S.landingLength / 2; // depan (tempat tangga tiba)
  const deckT = 0.1;
  const X = (d) => side * d; // jarak positif -> koordinat x pada sisi tangga

  g.add(box(S.landingDepth, deckT, S.landingLength, mats.plank, X((lx0 + lx1) / 2), floorY - deckT / 2, S.landingZ));
  // balok tepi bordes
  g.add(box(0.12, 0.2, S.landingLength, mats.beam, X(lx1 - 0.06), floorY - deckT - 0.1, S.landingZ));

  let seed = P.seed * 307;
  for (const z of [lz0 + 0.08, lz1 - 0.08]) {
    g.add(stone(0.4, 0.25, mats.stone, X(lx1 - 0.08), z, seed++));
    g.add(column(0.16, 0.23, floorY - deckT, mats.post, X(lx1 - 0.08), z));
  }

  // Pagar bordes: sisi luar dan sisi belakang (sisi depan terbuka ke tangga)
  const rh = S.railHeight;
  const railPost = (x, z) => column(0.08, floorY, floorY + rh + 0.05, mats.beam, x, z);
  g.add(railPost(X(lx1 - 0.05), lz0 + 0.05), railPost(X(lx0 + 0.05), lz0 + 0.05));
  for (const h of [rh, rh * 0.5]) {
    g.add(box(0.06, 0.07, S.landingLength, mats.beam, X(lx1 - 0.05), floorY + h, S.landingZ));
    g.add(box(S.landingDepth, 0.07, 0.06, mats.beam, X((lx0 + lx1) / 2), floorY + h, lz0 + 0.05));
  }

  // Tangga: lebar terletak di dalam lebar bordes
  const cx = (lx0 + lx1) / 2;
  const half = S.width / 2;
  const zTop = lz1;
  const zBottom = zTop + risers * run;

  // Ibu tangga: garis melalui sudut depan-atas tiap anak tangga
  const strW = 0.07;
  const strH = 0.24;
  for (const e of [-1, 1]) {
    const x = X(cx + e * (half + strW / 2));
    const b = beamBetween([x, -0.05 - 0.08, zBottom + 0.05], [x, floorY - 0.08, zTop], strW, strH, mats.stair);
    g.add(b);
  }

  // Anak tangga papan terbuka
  for (let i = 1; i <= S.treads; i++) {
    const y = i * rise;
    const zf = zTop + (risers - i) * run; // tepi depan (sisi bawah tangga)
    g.add(box(S.width, 0.045, run + 0.03, mats.stair, X(cx), y - 0.0225, zf - run / 2));
  }

  // Pagar tangga: tiang pegangan (bawah, tengah, atas) + dua palang miring sejajar
  const zAt = (y) => zTop + (1 - y / floorY) * (zBottom - zTop); // garis kemiringan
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
    // alas batu pipih di kaki ibu tangga
    g.add(stone(0.36, 0.14, mats.stone, x, zBottom - 0.05, seed++));
  }

  g.userData.door = { side, z: S.landingZ };
  return g;
}

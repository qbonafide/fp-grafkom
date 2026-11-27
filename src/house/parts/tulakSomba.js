import * as THREE from 'three';
import { box, column, stone } from '../util.js';
import { createHornStack } from './horns.js';

/**
 * Tulak somba: tiang tinggi penyangga haluan, berdiri di atas umpak batu besar.
 * Tiang depan menjulang sampai sisi bawah haluan, dengan palang melintang di
 * bagian atas dan tumpukan tanduk kerbau di mukanya.
 */
export function createTulakSomba(P, mats, underside) {
  const g = new THREE.Group();
  g.name = 'tulakSomba';
  const T = P.tulakSomba;
  const { halfLength: hl, wallTop } = P.derived;

  const spots = [
    { z: hl + T.frontGap, name: 'front', size: T.size, stoneW: T.stoneWidth, stoneH: T.stoneHeight },
    { z: -hl - T.backGap, name: 'back', size: T.size * 0.85, stoneW: T.stoneWidth * 0.75, stoneH: T.stoneHeight * 0.7 },
  ];

  for (const s of spots) {
    const top = underside(0, s.z, 1);
    if (top == null) continue;
    g.add(stone(s.stoneW, s.stoneH, mats.stone, 0, s.z, P.seed * 13 + (s.name === 'front' ? 1 : 2)));
    const post = column(s.size, s.stoneH - 0.03, top + 0.03, mats.post, 0, s.z);
    post.name = `tulakSomba_${s.name}`;
    g.add(post);
    g.userData[s.name] = { z: s.z, top, baseY: s.stoneH };

    if (s.name !== 'front') continue;

    // Palang melintang: menembus tiang, sepanjang mungkin tanpa menembus atap
    const y0 = wallTop + 1.4;
    const y1 = top - 0.7;
    const n = T.crossbars;
    for (let i = 0; i < n; i++) {
      const y = n === 1 ? y0 : y0 + ((y1 - y0) * i) / (n - 1);
      let half = 2.2;
      const clearance = 0.18;
      while (half > 0.3) {
        const uL = underside(-half, s.z, y - 1);
        const uR = underside(half, s.z, y - 1);
        if (uL != null && uR != null && uL > y + clearance && uR > y + clearance) break;
        half -= 0.05;
      }
      g.add(box(half * 2, 0.16, 0.14, mats.beam, 0, y, s.z));
    }

    g.add(createHornStack(P, { x: 0, z: s.z, size: s.size }));
  }
  return g;
}

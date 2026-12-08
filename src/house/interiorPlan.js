/**
 * Interior layout (data only), shared by the geometry (parts/interior.js) and
 * the colliders (village/layout.js) so both always match.
 *
 * Local house space, meters. Bedroom at the front (+z), main room behind it,
 * where the side door opens. `x` values assume the door is on -x and are
 * mirrored when the stair is on the other side.
 *
 * Each house picks one bedroom and one main-room arrangement
 * (P.interior = [bedroom, mainRoom]), so the houses are not furnished alike.
 * The arrangements keep the door, the windows and the partition opening free.
 */
export const FLOOR_BOARD = 0.02; // floor boards on top of the floor slab
export const CLADDING = 0.06; // wall boards + beams on the inner wall face

/**
 * Bedroom arrangements. Sides are +1 (+x, the wall opposite the door) or -1.
 *  bedX: bed center; wardrobe: side (always near the partition, clear of the
 *  side windows); chest: [side, z]; mat: [x, z]; curtain: side of the opening;
 *  plants on the front shelf: [x, size, leaves, seed]; tray: x of the metal tray.
 * The clothes rack hangs on the wall opposite the wardrobe.
 */
const BEDROOMS = [
  { bedX: 0, wardrobe: 1, chest: [-1, 1.4], mat: [-0.85, 1.35], curtain: 1, plants: [[2.25, 1.1, 9, 41], [-2.25, 1.3, 13, 42], [0, 0.6, 7, 43]], tray: -0.5 },
  { bedX: 0.75, wardrobe: -1, chest: [1, 1.4], mat: [0.85, 1.35], curtain: -1, plants: [[-2.3, 1.25, 13, 44], [-0.9, 0.7, 7, 45], [2.3, 0.9, 9, 46]], tray: 0.6 },
  { bedX: -0.75, wardrobe: 1, chest: [1, 3.45], mat: [-1.25, 1.3], curtain: -1, plants: [[0.9, 1.2, 11, 47], [-2.2, 1.0, 9, 49], [2.35, 0.55, 7, 48]], tray: -1.4 },
  { bedX: 0, wardrobe: -1, chest: [1, 3.45], mat: [1.0, 1.35], curtain: 1, plants: [[-2.25, 0.9, 9, 50], [2.25, 1.35, 13, 51], [0.7, 0.6, 7, 52]], tray: -0.9 },
];

/**
 * Main-room arrangements, as functions of the usable half size (ix, iz) and
 * the partition z (pz). bench.face: +1 back against +z (the partition),
 * -1 back against -z (the rear wall). mat: [x, z, rotation].
 */
const MAIN_ROOMS = [
  (ix, iz, pz) => ({
    bench: [-1.75, pz - 0.36, 1],
    stand: [ix - 0.28, 0.22],
    table: [ix - 0.42, -1.4],
    stool: [ix - 1.1, -1.4],
    jarA: [ix - 0.32, -iz + 0.34],
    jarB: [ix - 0.88, -iz + 0.28],
    basket: [-(ix - 0.36), -iz + 0.38],
    mat: [-0.1, -2.95, -0.04],
  }),
  // bench under the rear window, table free in the room with a stool on each side, mat under the lamp
  (ix, iz, pz) => ({
    bench: [-0.95, -iz + 0.27, -1],
    stand: [ix - 0.28, 0.22],
    table: [1.25, -2.55],
    stool: [0.55, -2.55],
    stool2: [1.95, -2.55],
    jarA: [ix - 0.32, -iz + 0.34],
    jarB: [ix - 0.88, -iz + 0.28],
    basket: [-(ix - 0.36), pz - 0.42],
    mat: [-0.75, -1.45, 0.05],
  }),
  // dining corner at the back by the door side, jars in a row along the far wall
  (ix, iz, pz) => ({
    bench: [-1.75, pz - 0.36, 1],
    stand: [ix - 0.28, 0.22],
    table: [-(ix - 0.42), -3.1],
    stool: [-(ix - 1.1), -3.1],
    jarA: [ix - 0.32, -2.85],
    jarB: [ix - 0.26, -3.42],
    basket: [ix - 0.36, -iz + 0.38],
    mat: [0.6, -1.4, -0.06],
  }),
  // bench on the far side of the partition, stand by the door, jars at the back
  (ix, iz, pz) => ({
    bench: [1.6, pz - 0.36, 1],
    stand: [-(ix - 0.28), 0.22],
    table: [ix - 0.42, -2.75],
    stool: [ix - 1.1, -2.75],
    jarA: [-(ix - 0.32), -iz + 0.34],
    jarB: [-(ix - 0.88), -iz + 0.28],
    basket: [ix - 0.36, -iz + 0.38],
    mat: [-0.4, -1.9, 0.04],
  }),
];

export const INTERIOR_VARIANTS = [BEDROOMS.length, MAIN_ROOMS.length];

export function interiorLayout(P) {
  const { halfLength: hl, halfWidth: hw } = P.derived;
  const t = P.body.wallThickness;
  const m = -P.stair.side; // +1 when the door is on -x
  const ix = hw - t - CLADDING; // usable half size of the room
  const iz = hl - t - CLADDING;
  const floor = P.body.floorY + FLOOR_BOARD;
  const pz = 0.7; // partition between bedroom and main room
  const [bi, ri] = P.interior ?? [0, 0];
  const BR = BEDROOMS[bi % BEDROOMS.length];
  const R = MAIN_ROOMS[ri % MAIN_ROOMS.length](ix, iz, pz);

  // Furniture footprint: center, half size, height. Tops can be stood on,
  // except tall pieces (cam: true), which block the camera instead.
  const F = (x, z, hx, hz, h, o = {}) => ({ x: x * m, z, hx, hz, h, ...o });
  const at = ([x, z], hx, hz, h, o) => F(x, z, hx, hz, h, o);
  const shelfD = 0.36;
  const bedL = 1.95;
  const furniture = {
    shelf: F(0, iz - shelfD / 2, ix, shelfD / 2, 0.8),
    bed: F(BR.bedX, iz - shelfD - 0.03 - bedL / 2, 0.85, bedL / 2, 0.24),
    wardrobe: F(BR.wardrobe * (ix - 0.28), 1.4, 0.27, 0.55, 1.8, { cam: true }),
    chest: F(BR.chest[0] * (ix - 0.25), BR.chest[1], 0.24, 0.5, 0.8),
    bench: F(R.bench[0], R.bench[1], 0.65, 0.27, 0.5, { face: R.bench[2] }),
    stand: at(R.stand, 0.25, 0.27, 1.15),
    table: at(R.table, 0.4, 0.75, 0.72),
    stool: at(R.stool, 0.18, 0.18, 0.42),
    ...(R.stool2 && { stool2: at(R.stool2, 0.18, 0.18, 0.42) }),
    jarA: at(R.jarA, 0.24, 0.24, 0.62),
    jarB: at(R.jarB, 0.18, 0.18, 0.44),
    basket: at(R.basket, 0.28, 0.28, 0.5),
  };

  // low board wall with a walk-through opening in the middle
  const partition = { z: pz, halfOpening: 0.6, height: 0.62, thickness: 0.07 };

  // floor coverings and small things (house space, already mirrored)
  const rugD = 2.5;
  const decor = {
    rug: { x: BR.bedX * 0.8 * m, z: iz - shelfD - 0.02 - rugD / 2, w: 3.1, d: rugD },
    bedMat: { x: BR.mat[0] * m, z: BR.mat[1], w: 1.75, d: 1.0 },
    mainMat: { x: R.mat[0] * m, z: R.mat[1], rot: R.mat[2] * m, w: 2.3, d: 1.6 },
    curtainX: BR.curtain * (partition.halfOpening + 0.45) * m,
    rack: { x: -BR.wardrobe * (ix - 0.01) * m, z: 3.55 },
    plants: BR.plants,
    shelfTray: BR.tray * m,
  };

  return { m, ix, iz, floor, partition, furniture, decor };
}

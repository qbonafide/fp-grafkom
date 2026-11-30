/**
 * Interior layout (data only), shared by the geometry (parts/interior.js) and
 * the colliders (village/layout.js) so both always match.
 *
 * Local house space, meters. Bedroom at the front (+z), main room behind it,
 * where the side door opens. `x` values assume the door is on -x and are
 * mirrored when the stair is on the other side.
 */
export const FLOOR_BOARD = 0.02; // floor boards on top of the floor slab
export const CLADDING = 0.06; // wall boards + beams on the inner wall face

export function interiorLayout(P) {
  const { halfLength: hl, halfWidth: hw } = P.derived;
  const t = P.body.wallThickness;
  const m = -P.stair.side; // +1 when the door is on -x
  const ix = hw - t - CLADDING; // usable half size of the room
  const iz = hl - t - CLADDING;
  const floor = P.body.floorY + FLOOR_BOARD;
  const pz = 0.7; // partition between bedroom and main room

  // Furniture footprint: center, half size, height. Tops can be stood on,
  // except tall pieces (cam: true), which block the camera instead.
  const F = (x, z, hx, hz, h, o = {}) => ({ x: x * m, z, hx, hz, h, ...o });
  const shelfD = 0.36;
  const bedL = 1.95;
  const furniture = {
    shelf: F(0, iz - shelfD / 2, ix, shelfD / 2, 0.8),
    bed: F(0, iz - shelfD - 0.03 - bedL / 2, 0.85, bedL / 2, 0.24),
    wardrobe: F(ix - 0.28, 1.4, 0.27, 0.55, 1.8, { cam: true }),
    chest: F(-(ix - 0.25), 1.4, 0.24, 0.5, 0.8),
    bench: F(-1.75, pz - 0.36, 0.65, 0.27, 0.5),
    stand: F(ix - 0.28, 0.22, 0.25, 0.27, 1.15),
    table: F(ix - 0.42, -1.4, 0.4, 0.75, 0.72),
    stool: F(ix - 1.1, -1.4, 0.18, 0.18, 0.42),
    jarA: F(ix - 0.32, -iz + 0.34, 0.24, 0.24, 0.62),
    jarB: F(ix - 0.88, -iz + 0.28, 0.18, 0.18, 0.44),
    basket: F(-(ix - 0.36), -iz + 0.38, 0.28, 0.28, 0.5),
  };

  // low board wall with a walk-through opening in the middle
  const partition = { z: pz, halfOpening: 0.6, height: 0.62, thickness: 0.07 };

  return { m, ix, iz, floor, partition, furniture };
}

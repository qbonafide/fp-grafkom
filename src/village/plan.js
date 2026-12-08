/**
 * Village plan (data only): two rows of identical houses facing each other
 * across a paved street along X. South row: 3 houses facing +Z, main house at
 * the origin. North row: 2 houses facing -Z.
 */
export const HOUSE_SCALE = 1.12;
export const ROW_SPACING = 11;
export const ROW_GAP = 30; // row center to row center

export const STREET = { z: ROW_GAP / 2, width: 6, x0: -40, x1: 40 };

export const HOUSES = [
  { x: -ROW_SPACING, z: 0, rotY: 0, params: { seed: 11, variant: 1, interior: [1, 2], roofAge: 0.7, horns: { pairs: 7 } } },
  { x: 0, z: 0, rotY: 0, main: true, params: { seed: 1, interior: [0, 0] } },
  { x: ROW_SPACING, z: 0, rotY: 0, params: { seed: 25, variant: 2, interior: [2, 3], roofAge: 0.35, horns: { pairs: 9 } } },
  { x: -ROW_SPACING / 2, z: ROW_GAP, rotY: Math.PI, params: { seed: 39, variant: 3, interior: [3, 1], roofAge: 0.55, horns: { pairs: 5 } } },
  { x: ROW_SPACING / 2, z: ROW_GAP, rotY: Math.PI, params: { seed: 53, variant: 0, interior: [1, 3], roofAge: 0.85, horns: { pairs: 12 } } },
].map((h) => ({ kind: 'house', ...h, params: { scale: HOUSE_SCALE, ...h.params } }));

/** Local house point (lx, lz) -> world (x, z). */
export function toWorld(h, lx, lz) {
  const c = Math.cos(h.rotY);
  const s = Math.sin(h.rotY);
  return [h.x + lx * c + lz * s, h.z - lx * s + lz * c];
}

/** 1 under houses and terraces (packed dirt), fading to 0 (grass). */
export function dirtAmount(x, z) {
  let best = 0;
  for (const h of HOUSES) {
    const dx = x - h.x;
    const dz = z - h.z;
    const c = Math.cos(h.rotY);
    const s = Math.sin(h.rotY);
    const lx = dx * c - dz * s;
    const lz = dx * s + dz * c;
    const ex = Math.max(Math.abs(lx) - 4.4, 0);
    const ez = Math.max(lz - 9.0, -lz - 6.5, 0);
    const d = Math.hypot(ex, ez);
    best = Math.max(best, 1 - Math.min(1, d / 1.6));
  }
  return best;
}

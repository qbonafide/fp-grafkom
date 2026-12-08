/**
 * Parameters for one Tongkonan house. Units: meters.
 * Axes: +Y up, +Z = front of the house, -X = left side seen from the front.
 */
export const DEFAULT_HOUSE = {
  seed: 1,
  scale: 1.12, // uniform scale of the whole house
  variant: 0, // carving layout (0..3)
  interior: [0, 0], // furniture arrangement: [bedroom, main room] (see interiorPlan.js)
  roofAge: 0.5, // 0 = new roof, 1 = old and mossy
  low: false, // low-detail version for LOD

  body: {
    length: 9.0,
    width: 5.9,
    floorY: 2.85, // floor surface above ground
    floorThickness: 0.32,
    floorOverhang: 0.18,
    wallHeight: 2.65, // floor -> top of wall
    wallThickness: 0.12,
  },

  roof: {
    // Boat roof: both prows identical, gentle in the middle, steep at the ends

    ridgeMinY: 8.6,
    ridgeMinZ: 0,

    frontOverhang: 5.0,
    backOverhang: 5.0,
    frontTipY: 15.0,
    backTipY: 15.0,
    frontPower: 2.3, // >2: flat middle, steep ends
    backPower: 2.3,

    // Eave (lower roof edge)
    eaveY: 5.6,
    sideOverhang: 0.56,
    eavePowerFront: 2.0,
    eavePowerBack: 2.0,

    // Cut-off prow tips
    frontTipDepth: 1.5,
    backTipDepth: 1.5,
    frontTipLean: -0.6, // negative: ridge tip overhangs the eave corner
    backTipLean: -0.6,
    tipHalfWidthRatio: 0.42,

    crossPower: 1.58, // >1 = rounded cross-section
    thickness: 0.55,

    segU: 110,
    segV: 32,
  },

  openings: {
    // Side door opens onto the stair landing (sized so the player fits through)
    door: { width: 0.95, height: 1.72, sill: 0.16 },
    window: { width: 0.72, height: 0.74, sill: 0.95 },
    front: [-1.4, 1.4], // window centers (x) on the front wall
    back: [0],
    left: [2.6], // the side door is added from stair.landingZ
    right: [2.6, -1.4],
    framing: 1.15, // max spacing of wall frame posts
  },

  floorBeams: {
    sill: { width: 0.3, height: 0.38, projection: 0.55 },
    cross: { width: 0.24, height: 0.3, projection: 0.35 },
  },

  stilts: {
    rows: 4,
    cols: 5,
    size: 0.28,
    inset: 0.2,
    stoneHeight: 0.4,
    stoneWidth: 0.62,
    tieLevels: [1.0, 2.0], // two levels of tie beams through the posts
    tieWidth: 0.11,
    tieHeight: 0.18,
    tieProjection: 0.25,
  },

  terrace: {
    depth: 2.6,
    height: 0.55,
    fenceHeight: 0.85,
    // small entrance in the side fence, on the stair side
    gateSide: -1,
    gateZ: 5.35, // local z of the opening
    gateWidth: 0.9,
    stepDepth: 0.4,
  },

  stair: {
    side: -1, // -1 = left side
    treads: 12,
    width: 0.9,
    run: 0.35,
    landingDepth: 1.1,
    landingLength: 1.3,
    landingZ: -1.2, // landing (and side door) center
    railHeight: 0.9,
  },

  tulakSomba: {
    frontGap: 3.0,
    backGap: 3.0,
    size: 0.3,
    stoneHeight: 0.7,
    stoneWidth: 0.95,
    crossbars: 3,
  },

  horns: {
    pairs: 11, // buffalo horn pairs stacked on the front post
    pitch: 0.32,
    topOffset: -0.1,
    length: 1.15,
    baseRadius: 0.14,
  },
};

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);

function deepMerge(base, over) {
  const out = Array.isArray(base) ? base.slice() : { ...base };
  if (!over) return out;
  for (const [k, v] of Object.entries(over)) {
    out[k] = isObj(v) && isObj(base[k]) ? deepMerge(base[k], v) : v;
  }
  return out;
}

/** Merge overrides with the defaults and compute derived values. */
export function makeHouseParams(overrides = {}) {
  const P = deepMerge(DEFAULT_HOUSE, overrides);
  const b = P.body;
  P.derived = {
    halfLength: b.length / 2,
    halfWidth: b.width / 2,
    wallTop: b.floorY + b.wallHeight,
    floorBottom: b.floorY - b.floorThickness,
    floorHalfWidth: b.width / 2 + b.floorOverhang,
    floorHalfLength: b.length / 2 + b.floorOverhang,
  };
  return P;
}

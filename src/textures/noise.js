/** PRNG cepat & deterministik (mulberry32). */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function random() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const smooth = (t) => t * t * (3 - 2 * t);

/**
 * Value noise 2D pada lattice `size x size`.
 * Nilai acak di tiap titik lattice, diinterpolasi halus (smoothstep) di antaranya.
 */
export function makeValueNoise(seed, size = 256) {
  const rand = mulberry32(seed);
  const grid = new Float32Array(size * size);
  for (let i = 0; i < grid.length; i++) grid[i] = rand();

  return function noise2D(x, y) {
    // wrap ke lattice -> noise periodik, aman untuk tekstur yang di-tile
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;

    const x0 = ((xi % size) + size) % size;
    const y0 = ((yi % size) + size) % size;
    const x1 = (x0 + 1) % size;
    const y1 = (y0 + 1) % size;

    const v00 = grid[y0 * size + x0];
    const v10 = grid[y0 * size + x1];
    const v01 = grid[y1 * size + x0];
    const v11 = grid[y1 * size + x1];

    const u = smooth(xf);
    const v = smooth(yf);

    const a = v00 + (v10 - v00) * u;
    const b = v01 + (v11 - v01) * u;
    return a + (b - a) * v;
  };
}

/** fBm: jumlah beberapa oktaf noise. Hasil 0..1. */
export function makeFbm(seed, { octaves = 4, lacunarity = 2, gain = 0.5, size = 256 } = {}) {
  const layers = [];
  for (let o = 0; o < octaves; o++) {
    layers.push({ noise: makeValueNoise(seed + o * 7919, size), freq: Math.pow(lacunarity, o), amp: Math.pow(gain, o) });
  }
  const norm = layers.reduce((s, l) => s + l.amp, 0);

  return function fbm(x, y) {
    let sum = 0;
    for (const l of layers) sum += l.noise(x * l.freq, y * l.freq) * l.amp;
    return sum / norm;
  };
}

/** Utilitas: clamp 0..1. */
export const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

/** Utilitas: interpolasi linear. */
export const lerp = (a, b, t) => a + (b - a) * t;

/**
 * Tekstur PBR alami (semua dapat di-tile, skala dalam meter):
 *   kayu lapuk      512²  = 1 m x 1 m, serat searah U (panjang balok)
 *   sirap bambu     1024² = 2 m x 2 m, baris sirap searah V (menuruni atap)
 *   bilah plafon    512²  = 1 m x 1 m, bilah bambu sisi bawah atap
 *   tepi atap       512x128 = 1 m x tebal atap, lapisan bambu bertumpuk
 *   batu            512²  = 0,6 m, batu kali gelap berlichen
 *
 * Loop per piksel ditulis tanpa alokasi objek (penting untuk kecepatan);
 * penurunan normal/AO/roughness dikerjakan di GPU oleh finalizeSurface().
 */
import { createSurface, finalizeSurface, fbmField, sampleField } from './pbr.js';
import { mulberry32 } from './noise.js';

const hex = (h) => {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

/**
 * Isi albedo & height per piksel. fn(o, u, v, x, y) menulis ke o[0..3]
 * (r, g, b 0..255, height 0..1) — satu array dipakai ulang untuk semua piksel.
 */
function writePixels(s, fn) {
  const { w, h } = s;
  const A = s.A.createImageData(w, h);
  const H = s.H.createImageData(w, h);
  const ad = A.data;
  const hd = H.data;
  const o = new Float32Array(4);
  for (let y = 0; y < h; y++) {
    const v = y / h;
    for (let x = 0; x < w; x++) {
      fn(o, x / w, v, x, y);
      const i = (y * w + x) * 4;
      ad[i] = o[0];
      ad[i + 1] = o[1];
      ad[i + 2] = o[2];
      ad[i + 3] = 255;
      const hv = clamp01(o[3]) * 255;
      hd[i] = hv;
      hd[i + 1] = hv;
      hd[i + 2] = hv;
      hd[i + 3] = 255;
    }
  }
  s.A.putImageData(A, 0, 0);
  s.H.putImageData(H, 0, 0);
}

/** Kayu lapuk: serat memanjang, lingkar tahun terpotong, retak sepanjang serat. */
export function buildWood({ seed = 1, light = '#8b7259', mid = '#5f4a38', dark = '#382a1f', greyAmount = 0.45 } = {}) {
  const N = 512;
  const s = createSurface(N, N);
  const warp = fbmField(256, seed, 3, 4, 0.5, 0.34);
  const fibers = fbmField(512, seed + 1, 64, 3, 0.55, 0.05);
  const blotch = fbmField(128, seed + 2, 3, 4, 0.55);
  const [Lr, Lg, Lb] = hex(light);
  const [Mr, Mg, Mb] = hex(mid);
  const [Dr, Dg, Db] = hex(dark);
  const [Gr, Gg, Gb] = hex('#8a8379');
  const TAU = Math.PI * 2;
  writePixels(s, (o, u, v) => {
    const wv = sampleField(warp, 256, u, v);
    const ring = Math.pow(0.5 + 0.5 * Math.sin((v * 18 + wv * 4) * TAU), 4);
    const f = sampleField(fibers, 512, u, v);
    const b = sampleField(blotch, 128, u, v);
    const t1 = clamp01(0.4 + (f - 0.5) * 0.9);
    let r = Lr + (Mr - Lr) * t1;
    let g = Lg + (Mg - Lg) * t1;
    let bl = Lb + (Mb - Lb) * t1;
    const t2 = ring * 0.3;
    r += (Dr - r) * t2;
    g += (Dg - g) * t2;
    bl += (Db - bl) * t2;
    const t3 = greyAmount * clamp01(b * 1.4 - 0.2); // lapuk keabu-abuan
    o[0] = r + (Gr - r) * t3;
    o[1] = g + (Gg - g) * t3;
    o[2] = bl + (Gb - bl) * t3;
    o[3] = 0.62 - ring * 0.22 + (f - 0.5) * 0.35;
  });
  // retak memanjang searah serat
  const rnd = mulberry32(seed * 31 + 5);
  for (let k = 0; k < 7; k++) {
    const y0 = rnd() * N;
    const x0 = rnd() * N;
    const len = 80 + rnd() * 220;
    const lw = 0.8 + rnd() * 0.8;
    for (const [c, col, w] of [[s.A, 'rgba(30,20,14,0.85)', lw], [s.H, 'rgb(20,20,20)', 1.4]]) {
      c.strokeStyle = col;
      c.lineWidth = w;
      c.beginPath();
      for (let i = 0; i <= 16; i++) {
        const x = x0 + (len * i) / 16;
        const y = y0 + Math.sin(i * 0.9 + k) * 1.3;
        if (i === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      c.stroke();
    }
  }
  return finalizeSurface(s, {
    normalStrength: 3,
    bevel: 1,
    aoRadius: 3,
    aoStrength: 1.6,
    roughBase: 0.74,
    roughGroove: 0.2,
    wrap: true,
    grooveDarken: 0.2,
  });
}

/**
 * Sirap bambu atap: lapisan belahan bambu bertumpuk, menebal ke tepi bawah
 * tiap baris, ujung terpotong kasar, warna abu-cokelat lapuk, lumut & lichen.
 */
export function buildRoofShingles({ seed = 7 } = {}) {
  const N = 1024;
  const rows = 16; // 2 m / 16 = 12,5 cm per baris (lapisan bambu tipis)
  const rowH = N / rows;
  const rnd = mulberry32(seed);
  // per baris: peta x -> bilah (awal, lebar, nada)
  const start = new Float32Array(rows * N);
  const width = new Float32Array(rows * N);
  const tone = new Float32Array(rows * N);
  for (let r = 0; r < rows; r++) {
    let x = -rnd() * 40;
    while (x < N) {
      const w = 14 + rnd() * 30;
      const tn = rnd();
      for (let xi = Math.max(0, Math.floor(x)); xi < Math.min(N, Math.ceil(x + w)); xi++) {
        start[r * N + xi] = x;
        width[r * N + xi] = w;
        tone[r * N + xi] = tn;
      }
      x += w;
    }
  }
  const moss = fbmField(256, seed + 3, 4, 5, 0.55);
  const grain = fbmField(512, seed + 4, 3, 3, 0.5, 8); // serat bambu searah V
  const lichen = fbmField(256, seed + 5, 24, 2, 0.5);
  const [C1r, C1g, C1b] = hex('#5a5349');
  const [C2r, C2g, C2b] = hex('#7b6f5d');
  const [C3r, C3g, C3b] = hex('#8f8676');
  const [M1r, M1g, M1b] = hex('#5b6640');
  const [M2r, M2g, M2b] = hex('#76804f');
  const [Lr, Lg, Lb] = hex('#a39f86');

  const s = createSurface(N, N);
  writePixels(s, (o, u, v, x, y) => {
    const r = ((y / rowH) | 0) % rows;
    const k = r * N + x;
    const tn = tone[k];
    const ragged = (tn - 0.5) * 0.35; // ujung bambu terpotong tidak rata
    const t = Math.min(1, ((y % rowH) / rowH) * (1 + ragged));
    const a = clamp01((x - start[k]) / width[k]);
    const cyl = Math.sqrt(Math.max(0, 1 - (2 * a - 1) * (2 * a - 1)));
    const gr = sampleField(grain, 512, u, v);
    const t1 = clamp01(tn * 0.8 + (gr - 0.5) * 0.6);
    let cr = C1r + (C2r - C1r) * t1;
    let cg = C1g + (C2g - C1g) * t1;
    let cb = C1b + (C2b - C1b) * t1;
    const t2 = cyl * 0.25;
    cr += (C3r - cr) * t2;
    cg += (C3g - cg) * t2;
    cb += (C3b - cb) * t2;
    const gap = clamp01(Math.min(a, 1 - a) * 9);
    const node = Math.abs(t - (0.35 + tn * 0.3)) < 0.012 ? 0.7 : 1;
    const dk = (0.45 + 0.55 * gap) * node;
    cr *= dk;
    cg *= dk;
    cb *= dk;
    const mm = clamp01((sampleField(moss, 256, u, v) - 0.55) * 5) * 0.85;
    cr += (M1r + (M2r - M1r) * gr - cr) * mm;
    cg += (M1g + (M2g - M1g) * gr - cg) * mm;
    cb += (M1b + (M2b - M1b) * gr - cb) * mm;
    const lm = clamp01((sampleField(lichen, 256, u, v) - 0.72) * 6) * 0.6;
    o[0] = cr + (Lr - cr) * lm;
    o[1] = cg + (Lg - cg) * lm;
    o[2] = cb + (Lb - cb) * lm;
    o[3] = (0.25 + 0.55 * t + cyl * 0.2) * (0.5 + 0.5 * gap) * node + mm * 0.14 + (gr - 0.5) * 0.06;
  });
  return finalizeSurface(s, {
    normalStrength: 3.5,
    bevel: 1,
    aoRadius: 6,
    aoStrength: 2,
    roughBase: 0.86,
    roughGroove: 0.1,
    wrap: true,
    grooveDarken: 0.3,
  });
}

/** Bilah bambu sisi bawah atap (plafon haluan). */
export function buildRoofUnderside({ seed = 17 } = {}) {
  const N = 512;
  const slat = 17; // ±3,3 cm
  const rnd = mulberry32(seed);
  const tones = Float32Array.from({ length: Math.ceil(N / slat) + 1 }, () => rnd());
  const grain = fbmField(256, seed, 3, 3, 0.5, 0.08);
  const [C1r, C1g, C1b] = hex('#7a5e3e');
  const [C2r, C2g, C2b] = hex('#a58658');
  const s = createSurface(N, N);
  writePixels(s, (o, u, v, x, y) => {
    const k = (y / slat) | 0;
    const a = (y % slat) / slat;
    const cyl = Math.sqrt(Math.max(0, 1 - (2 * a - 1) * (2 * a - 1)));
    const g = sampleField(grain, 256, u, v);
    const t = clamp01(tones[k] * 0.7 + (g - 0.5));
    const gap = clamp01(Math.min(a, 1 - a) * 10);
    const node = (x + tones[k] * 200) % 150 < 2 ? 0.65 : 1;
    const m = (0.35 + 0.65 * gap) * (0.85 + 0.15 * cyl) * node;
    o[0] = (C1r + (C2r - C1r) * t) * m;
    o[1] = (C1g + (C2g - C1g) * t) * m;
    o[2] = (C1b + (C2b - C1b) * t) * m;
    o[3] = (0.4 + 0.5 * cyl) * gap * node;
  });
  return finalizeSurface(s, { normalStrength: 2.5, bevel: 1, aoRadius: 3, roughBase: 0.8, roughGroove: 0.15, wrap: true });
}

/** Tepi tebal atap: lapisan bambu bertumpuk, ujung-ujung bilah terlihat. */
export function buildRoofRim({ seed = 23 } = {}) {
  const W = 512;
  const H = 128;
  const layers = 6;
  const rnd = mulberry32(seed);
  // per lapis: peta x -> bilah
  const st = new Float32Array(layers * W).fill(-1);
  const wd = new Float32Array(layers * W);
  const tn = new Float32Array(layers * W);
  for (let L = 0; L < layers; L++) {
    let x = -rnd() * 15;
    while (x < W) {
      const w = 9 + rnd() * 10;
      const t = rnd();
      for (let xi = Math.max(0, Math.floor(x)); xi < Math.min(W, Math.floor(x + w)); xi++) {
        st[L * W + xi] = x;
        wd[L * W + xi] = w;
        tn[L * W + xi] = t;
      }
      x += w + 1;
    }
  }
  const [C1r, C1g, C1b] = hex('#4e463c');
  const [C2r, C2g, C2b] = hex('#7c705e');
  const s = createSurface(W, H);
  const lh = H / layers;
  writePixels(s, (o, u, v, x, y) => {
    const L = Math.min(layers - 1, (y / lh) | 0);
    const k = L * W + x;
    if (st[k] < -0.5 && wd[k] === 0) {
      o[0] = 40;
      o[1] = 34;
      o[2] = 28;
      o[3] = 0.15;
      return;
    }
    const t = (y % lh) / lh;
    const a = (x - st[k]) / wd[k];
    const bump = Math.sqrt(Math.max(0, 1 - (2 * a - 1) ** 2)) * Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2));
    const mixT = tn[k] * 0.7 + bump * 0.3;
    const edge = clamp01(Math.min(t, 1 - t) * 8);
    const m = 0.5 + 0.5 * edge;
    o[0] = (C1r + (C2r - C1r) * mixT) * m;
    o[1] = (C1g + (C2g - C1g) * mixT) * m;
    o[2] = (C1b + (C2b - C1b) * mixT) * m;
    o[3] = 0.3 + 0.6 * bump * edge;
  });
  return finalizeSurface(s, { normalStrength: 2.5, bevel: 1, aoRadius: 3, roughBase: 0.88, roughGroove: 0.1, wrap: true });
}

/** Batu kali gelap dengan bintik, ceruk, dan lichen pucat. */
export function buildStone({ seed = 41 } = {}) {
  const N = 512;
  const big = fbmField(128, seed, 3, 5, 0.55);
  const fine = fbmField(512, seed + 1, 32, 3, 0.6);
  const lich = fbmField(256, seed + 2, 12, 3, 0.5);
  const [C1r, C1g, C1b] = hex('#3f3d39');
  const [C2r, C2g, C2b] = hex('#67645d');
  const [L1r, L1g, L1b] = hex('#9c977c');
  const s = createSurface(N, N);
  writePixels(s, (o, u, v) => {
    const b = sampleField(big, 128, u, v);
    const f = sampleField(fine, 512, u, v);
    const t = clamp01(b * 1.2 - 0.1 + (f - 0.5) * 0.5);
    const lm = clamp01((sampleField(lich, 256, u, v) - 0.66) * 7) * 0.7;
    const r = C1r + (C2r - C1r) * t;
    const g = C1g + (C2g - C1g) * t;
    const bl = C1b + (C2b - C1b) * t;
    o[0] = r + (L1r - r) * lm;
    o[1] = g + (L1g - g) * lm;
    o[2] = bl + (L1b - bl) * lm;
    o[3] = b * 0.6 + f * 0.4 + lm * 0.05;
  });
  return finalizeSurface(s, { normalStrength: 6, bevel: 1, aoRadius: 6, aoStrength: 2.5, roughBase: 0.82, roughGroove: 0.15, wrap: true, grooveDarken: 0.3 });
}

/**
 * Tanah halaman padat: tanah liat cokelat-abu, kerikil tersebar, retak halus,
 * bercak rumput kering. 1024² = 4 m x 4 m.
 */
export function buildGround({ seed = 61 } = {}) {
  const N = 1024;
  const big = fbmField(256, seed, 4, 5, 0.55);
  const fine = fbmField(512, seed + 1, 48, 3, 0.6);
  const dry = fbmField(256, seed + 2, 6, 4, 0.55);
  const [C1r, C1g, C1b] = hex('#6c5a47');
  const [C2r, C2g, C2b] = hex('#8a7660');
  const [Dr, Dg, Db] = hex('#8c8558');
  const s = createSurface(N, N);
  writePixels(s, (o, u, v) => {
    const b = sampleField(big, 256, u, v);
    const f = sampleField(fine, 512, u, v);
    const t = clamp01(b * 1.3 - 0.15 + (f - 0.5) * 0.4);
    let r = C1r + (C2r - C1r) * t;
    let g = C1g + (C2g - C1g) * t;
    let bl = C1b + (C2b - C1b) * t;
    const d = clamp01((sampleField(dry, 256, u, v) - 0.6) * 4) * 0.55; // rumput kering tipis
    r += (Dr - r) * d;
    g += (Dg - g) * d;
    bl += (Db - bl) * d;
    o[0] = r;
    o[1] = g;
    o[2] = bl;
    o[3] = 0.35 + b * 0.25 + f * 0.15;
  });
  // kerikil: bentuk membulat abu-abu dengan bayangan kontak
  const rnd = mulberry32(seed * 3 + 1);
  for (let k = 0; k < 900; k++) {
    const x = rnd() * N;
    const y = rnd() * N;
    const r = 1 + rnd() ** 4 * 8; // kebanyakan butir kecil
    const g = 62 + rnd() * 48; // abu-cokelat gelap, bukan putih
    const warm = 0.9 + rnd() * 0.12;
    const rot = rnd() * Math.PI;
    for (const [ox, oy] of [[0, 0], [N, 0], [-N, 0], [0, N], [0, -N]]) {
      if (x + ox < -12 || x + ox > N + 12 || y + oy < -12 || y + oy > N + 12) continue;
      s.A.fillStyle = 'rgba(40,32,24,0.3)';
      s.A.beginPath();
      s.A.ellipse(x + ox + r * 0.25, y + oy + r * 0.25, r * 1.15, r * 0.9, rot, 0, Math.PI * 2);
      s.A.fill();
      s.A.fillStyle = `rgba(${g * warm},${g * 0.95},${g * 0.86},0.85)`; // sebagian tertutup debu
      s.A.beginPath();
      s.A.ellipse(x + ox, y + oy, r, r * 0.78, rot, 0, Math.PI * 2);
      s.A.fill();
      const grd = s.H.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
      grd.addColorStop(0, 'rgb(200,200,200)');
      grd.addColorStop(1, 'rgb(130,130,130)');
      s.H.fillStyle = grd;
      s.H.beginPath();
      s.H.ellipse(x + ox, y + oy, r, r * 0.78, rot, 0, Math.PI * 2);
      s.H.fill();
    }
  }
  return finalizeSurface(s, { normalStrength: 3, bevel: 1, aoRadius: 5, aoStrength: 2.5, roughBase: 0.9, roughGroove: 0.08, wrap: true, grooveDarken: 0.25 });
}

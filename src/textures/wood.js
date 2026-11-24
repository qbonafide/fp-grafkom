import * as THREE from 'three';
import { createCanvas, toTexture, hexToRgb, mixHex } from './canvas.js';
import { makeFbm, clamp01 } from './noise.js';
import { COLORS } from '../params.js';

/**
 * Tekstur kayu dengan serat memanjang.
 * @param {object} opts
 * @param {string} opts.base    warna dasar
 * @param {string} opts.dark    warna serat gelap
 * @param {string} opts.light   warna serat terang
 * @param {number} opts.size    resolusi canvas
 * @param {number} opts.seed    seed noise
 * @param {'vertical'|'horizontal'} opts.grain arah serat
 */
export function makeWoodTexture({
  base = COLORS.woodMid,
  dark = COLORS.woodDark,
  light = COLORS.woodLight,
  size = 512,
  seed = 1337,
  grain = 'horizontal',
  grainScale = 26, // makin besar = serat makin rapat
  contrast = 0.55,
} = {}) {
  const { canvas, ctx } = createCanvas(size, size);
  const fbm = makeFbm(seed, { octaves: 4, size: 256 });

  const img = ctx.createImageData(size, size);
  const data = img.data;

  const [br, bg, bb] = hexToRgb(base);
  const [dr, dg, db] = hexToRgb(dark);
  const [lr, lg, lb] = hexToRgb(light);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // arah serat: kalau horizontal, x jadi sumbu "panjang" (frekuensi rendah)
      const gx = grain === 'horizontal' ? x : y;
      const gy = grain === 'horizontal' ? y : x;

      const n = fbm((gx / size) * 3.0, (gy / size) * grainScale);

      // sin() pada noise -> garis serat yang memanjang dan berombak
      const rings = Math.sin((n * 2.2 + gx / size * 1.4) * Math.PI * 2) * 0.5 + 0.5;

      // gabung: dasar noise halus + garis serat
      const v = clamp01(rings * 0.62 + n * 0.38);

      // petakan v ke gradasi dark -> base -> light
      let r;
      let g;
      let b;
      if (v < 0.5) {
        const t = (0.5 - v) * 2 * contrast;
        r = br + (dr - br) * t;
        g = bg + (dg - bg) * t;
        b = bb + (db - bb) * t;
      } else {
        const t = (v - 0.5) * 2 * contrast;
        r = br + (lr - br) * t;
        g = bg + (lg - bg) * t;
        b = bb + (lb - bb) * t;
      }

      const i = (y * size + x) * 4;
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Mata kayu (knot) — beberapa lingkaran gelap dengan cincin konsentris
  const knots = 3;
  for (let k = 0; k < knots; k++) {
    const kx = ((k * 0.37 + 0.11) % 1) * size;
    const ky = ((k * 0.61 + 0.29) % 1) * size;
    const radius = size * (0.02 + (k % 3) * 0.008);
    const grd = ctx.createRadialGradient(kx, ky, 0, kx, ky, radius * 3.2);
    grd.addColorStop(0, 'rgba(30,20,12,0.75)');
    grd.addColorStop(0.35, 'rgba(60,40,25,0.4)');
    grd.addColorStop(1, 'rgba(60,40,25,0)');
    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.ellipse(kx, ky, radius * 3.2, radius * 2.1, 0.4, 0, Math.PI * 2);
    ctx.fill();
  }

  return canvas;
}

/** Tekstur kayu siap pakai sebagai THREE.Texture. */
export function woodTexture(opts = {}) {
  const canvas = makeWoodTexture(opts);
  return toTexture(canvas, { repeat: opts.repeat || [1, 1], anisotropy: opts.anisotropy ?? 8 });
}

/**
 * Tekstur papan lantai: papan-papan sejajar dengan sambungan gelap.
 * Dipetakan dengan repeat besar sepanjang Z supaya papan terlihat menyambung.
 */
export function plankTexture({ size = 512, seed = 42, boards = 6 } = {}) {
  const { canvas, ctx } = createCanvas(size, size);
  const fbm = makeFbm(seed, { octaves: 4 });

  ctx.fillStyle = COLORS.woodDark;
  ctx.fillRect(0, 0, size, size);

  const boardH = size / boards;
  for (let i = 0; i < boards; i++) {
    const tone = 0.35 + ((i * 37) % 100) / 100 * 0.4;
    ctx.fillStyle = mixHex(COLORS.woodDark, COLORS.woodLight, tone);
    ctx.fillRect(0, i * boardH + 1, size, boardH - 2);

    // serat halus per papan
    for (let g = 0; g < 26; g++) {
      const gy = i * boardH + 2 + ((g * 13.7) % (boardH - 4));
      const a = 0.04 + fbm(g * 0.7, i * 1.3) * 0.1;
      ctx.strokeStyle = `rgba(30,20,12,${a.toFixed(3)})`;
      ctx.lineWidth = 0.6 + fbm(g * 1.1, i) * 1.4;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      for (let x = 0; x <= size; x += 32) {
        const wob = Math.sin(x * 0.02 + g) * 1.6 + (fbm(x * 0.01, g * 0.5) - 0.5) * 3;
        ctx.lineTo(x, gy + wob);
      }
      ctx.stroke();
    }

    // sambungan gelap antar papan
    ctx.fillStyle = 'rgba(12,8,5,0.85)';
    ctx.fillRect(0, i * boardH, size, 1.6);
  }

  return toTexture(canvas, { repeat: [1, 1] });
}

/** Tekstur bambu (untuk tiang tanduk / anak tangga). */
export function bambooTexture({ size = 256, seed = 909 } = {}) {
  const { canvas, ctx } = createCanvas(size, size);
  const fbm = makeFbm(seed, { octaves: 3 });
  const grad = ctx.createLinearGradient(0, 0, size, 0);
  grad.addColorStop(0, '#5d4a2c');
  grad.addColorStop(0.35, '#8a7044');
  grad.addColorStop(0.55, '#9c8150');
  grad.addColorStop(1, '#5a4728');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // buku bambu (ruas)
  const nodes = 4;
  for (let i = 0; i < nodes; i++) {
    const y = ((i + 0.5) / nodes) * size;
    ctx.fillStyle = 'rgba(40,28,15,0.5)';
    ctx.fillRect(0, y - 2, size, 4);
    ctx.fillStyle = 'rgba(190,170,120,0.25)';
    ctx.fillRect(0, y + 2, size, 2);
  }

  for (let i = 0; i < 140; i++) {
    const x = fbm(i * 3.1, 0.5) * size;
    const y = fbm(i * 1.7, 4.2) * size;
    ctx.fillStyle = `rgba(40,28,15,${(0.03 + fbm(i, i) * 0.08).toFixed(3)})`;
    ctx.fillRect(x, y, 1, 6 + fbm(i, 2) * 14);
  }

  return toTexture(canvas, { repeat: [1, 1] });
}

/** Kembalikan semua tekstur kayu yang dipakai scene (dibuat sekali). */
export function createWoodSet() {
  return {
    post: woodTexture({ base: COLORS.woodMid, seed: 11, grain: 'vertical', grainScale: 40, repeat: [1, 3] }),
    beam: woodTexture({ base: COLORS.woodDark, seed: 22, grain: 'horizontal', grainScale: 22, repeat: [3, 1] }),
    frame: woodTexture({ base: COLORS.woodDark, seed: 33, grain: 'vertical', grainScale: 34 }),
    plank: plankTexture({ seed: 42 }),
    bamboo: bambooTexture({ seed: 909 }),
  };
}

export { THREE };

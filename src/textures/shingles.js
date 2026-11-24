import { createCanvas, toTexture, mixHex, hexToRgb } from './canvas.js';
import { mulberry32, makeFbm } from './noise.js';
import { COLORS } from '../params.js';

/**
 * @param {object} opts
 * @param {number} opts.size     resolusi canvas
 * @param {number} opts.rows     jumlah baris sisik
 * @param {number} opts.perRow   jumlah sisik per baris
 * @param {number} opts.seed
 * @param {boolean} opts.weathered  tambahkan efek kelabu/lumut
 */
export function makeShingleTexture({
  size = 512,
  rows = 12,
  perRow = 10,
  seed = 77,
  weathered = true,
} = {}) {
  const { canvas, ctx } = createCanvas(size, size);
  const rand = mulberry32(seed);
  const fbm = makeFbm(seed + 5, { octaves: 4 });

  // dasar gelap (celah antar sisik)
  ctx.fillStyle = '#2b2114';
  ctx.fillRect(0, 0, size, size);

  const rowH = size / rows;
  const shardW = size / perRow;

  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    const offset = (r % 2) * (shardW * 0.5);

    // gambar satu sisik lebih (di luar batas) supaya tile menyambung
    for (let c = -1; c <= perRow; c++) {
      const x = c * shardW + offset;

      // warna per sisik: coklat keemasan -> kelabu kalau weathered
      let tone = rand();
      let color = mixHex(COLORS.bambooDark, COLORS.bambooLight, 0.25 + tone * 0.75);

      if (weathered) {
        const w = rand();
        if (w > 0.72) {
          color = mixHex(color, COLORS.bambooGrey, 0.35 + rand() * 0.35);
        } else if (w > 0.62) {
          // sedikit lumut
          color = mixHex(color, '#4f5c35', 0.22);
        }
      }

      // badan sisik (ujung bawah sedikit membulat)
      const inset = 1.2;
      const w = shardW - inset * 2;
      const h = rowH * 1.55; // tumpang tindih dengan baris di bawah
      ctx.fillStyle = color;
      ctx.beginPath();
      const rx = x + inset;
      const ry = y + inset;
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx + w, ry);
      ctx.lineTo(rx + w, ry + h - 3);
      ctx.quadraticCurveTo(rx + w * 0.5, ry + h + 2, rx, ry + h - 3);
      ctx.closePath();
      ctx.fill();

      // bayangan di bawah tiap sisik -> kesan tumpang tindih 3D
      const shade = ctx.createLinearGradient(0, ry + h - rowH * 0.55, 0, ry + h);
      shade.addColorStop(0, 'rgba(0,0,0,0)');
      shade.addColorStop(1, 'rgba(0,0,0,0.45)');
      ctx.fillStyle = shade;
      ctx.fill();

      // garis serat bambu vertikal pada tiap sisik
      for (let s = 0; s < 3; s++) {
        const sx = rx + (w * (s + 1)) / 4 + (rand() - 0.5) * 3;
        ctx.strokeStyle = `rgba(40,28,14,${(0.06 + rand() * 0.09).toFixed(3)})`;
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(sx, ry + 1);
        ctx.lineTo(sx + (rand() - 0.5) * 2, ry + h - 3);
        ctx.stroke();
      }
    }
  }

  // lapisan noise halus untuk kotoran / penuaan
  const img = ctx.getImageData(0, 0, size, size);
  const d = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = (fbm((x / size) * 12, (y / size) * 12) - 0.5) * 0.16;
      const i = (y * size + x) * 4;
      d[i] = Math.max(0, Math.min(255, d[i] * (1 + n)));
      d[i + 1] = Math.max(0, Math.min(255, d[i + 1] * (1 + n)));
      d[i + 2] = Math.max(0, Math.min(255, d[i + 2] * (1 + n)));
    }
  }
  ctx.putImageData(img, 0, 0);

  return canvas;
}

/** Tekstur atap siap pakai (repeat diatur pemanggil sesuai ukuran atap). */
export function shingleTexture(opts = {}) {
  const canvas = makeShingleTexture(opts);
  return toTexture(canvas, { repeat: opts.repeat || [1, 1], anisotropy: opts.anisotropy ?? 8 });
}

/**
 * Tekstur anyaman bambu vertikal untuk muka atap (gable).
 * Bambu disusun tegak, diikat beberapa balok horisontal.
 */
export function gableBoardTexture({ size = 512, seed = 314 } = {}) {
  const { canvas, ctx } = createCanvas(size, size);
  const rand = mulberry32(seed);

  ctx.fillStyle = '#3b2c1a';
  ctx.fillRect(0, 0, size, size);

  const strips = 16;
  const sw = size / strips;
  for (let i = 0; i < strips; i++) {
    ctx.fillStyle = mixHex('#4a3720', '#9a7d4e', 0.2 + rand() * 0.6);
    ctx.fillRect(i * sw + 0.8, 0, sw - 1.6, size);

    ctx.strokeStyle = `rgba(30,20,10,${(0.2 + rand() * 0.25).toFixed(3)})`;
    ctx.lineWidth = 1;
    for (let k = 0; k < 3; k++) {
      const x = i * sw + sw * (0.25 + k * 0.25);
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + (rand() - 0.5) * 2, size);
      ctx.stroke();
    }
  }

  const bands = 5;
  for (let b = 0; b < bands; b++) {
    const y = ((b + 0.5) / bands) * size;
    ctx.fillStyle = 'rgba(35,24,12,0.55)';
    ctx.fillRect(0, y - 3, size, 6);
    ctx.fillStyle = 'rgba(190,165,115,0.18)';
    ctx.fillRect(0, y + 3, size, 1.5);
  }

  return toTexture(canvas, { repeat: [1, 1] });
}

/**
 * Tekstur papan tepi atap (fascia) — papan berderet dengan ukiran garis.
 * Dipakai di sepanjang eave, memberi kesan "lapisan" bambu yang tebal.
 */
export function fasciaTexture({ size = 512, seed = 12 } = {}) {
  const { canvas, ctx } = createCanvas(size, size);
  const rand = mulberry32(seed);
  const [r, g, b] = hexToRgb(COLORS.woodDark);
  ctx.fillStyle = `rgb(${r},${g},${b})`;
  ctx.fillRect(0, 0, size, size);

  // 4 papan horisontal
  const boards = 4;
  const bh = size / boards;
  for (let i = 0; i < boards; i++) {
    ctx.fillStyle = mixHex(COLORS.woodDark, COLORS.bambooMid, 0.3 + rand() * 0.4);
    ctx.fillRect(0, i * bh + 1, size, bh - 2);
    ctx.fillStyle = 'rgba(10,7,4,0.7)';
    ctx.fillRect(0, i * bh, size, 1.5);
  }

  // motif garis merah-kuning tipis khas Toraja
  ctx.fillStyle = 'rgba(163,43,34,0.55)';
  for (let i = 0; i < boards; i++) {
    ctx.fillRect(0, i * bh + bh * 0.5 - 2, size, 3);
  }
  ctx.fillStyle = 'rgba(217,164,65,0.35)';
  for (let i = 0; i < boards; i++) {
    ctx.fillRect(0, i * bh + bh * 0.5 + 2, size, 1.5);
  }

  return toTexture(canvas, { repeat: [1, 1] });
}

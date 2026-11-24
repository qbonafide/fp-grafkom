import { createCanvas, toTexture, hexToRgb, mixHex } from './canvas.js';
import { makeFbm, mulberry32 } from './noise.js';
import { COLORS } from '../params.js';

/** Batu umpak: abu-abu berbintik dengan sedikit lumut. */
export function stoneTexture({ size = 256, seed = 404 } = {}) {
  const { canvas, ctx } = createCanvas(size, size);
  const fbm = makeFbm(seed, { octaves: 5 });
  const rand = mulberry32(seed);

  const img = ctx.createImageData(size, size);
  const d = img.data;
  const [br, bg, bb] = hexToRgb(COLORS.stone);
  const [dr, dg, db] = hexToRgb(COLORS.stoneDark);
  const mossR = 0x5c;
  const mossG = 0x6b;
  const mossB = 0x3a;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = fbm((x / size) * 8, (y / size) * 8);
      const fine = fbm((x / size) * 42, (y / size) * 42);

      let r = br + (dr - br) * (1 - n) * 0.7;
      let g = bg + (dg - bg) * (1 - n) * 0.7;
      let b = bb + (db - bb) * (1 - n) * 0.7;

      // butiran
      const grit = (fine - 0.5) * 34;
      r += grit;
      g += grit;
      b += grit;

      // lumut di area noise rendah
      if (n < 0.34) {
        const t = (0.34 - n) / 0.34 * 0.5;
        r += (mossR - r) * t;
        g += (mossG - g) * t;
        b += (mossB - b) * t;
      }

      const i = (y * size + x) * 4;
      d[i] = Math.max(0, Math.min(255, r));
      d[i + 1] = Math.max(0, Math.min(255, g));
      d[i + 2] = Math.max(0, Math.min(255, b));
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // retakan
  ctx.strokeStyle = 'rgba(30,30,26,0.35)';
  for (let i = 0; i < 5; i++) {
    ctx.lineWidth = 0.6 + rand() * 1.2;
    ctx.beginPath();
    let x = rand() * size;
    let y = rand() * size;
    ctx.moveTo(x, y);
    for (let s = 0; s < 6; s++) {
      x += (rand() - 0.5) * size * 0.3;
      y += (rand() - 0.5) * size * 0.3;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  return toTexture(canvas, { repeat: [1, 1] });
}

/** Tanah berumput: hijau dengan bercak tanah kering. */
export function groundTexture({ size = 512, seed = 808 } = {}) {
  const { canvas, ctx } = createCanvas(size, size);
  const fbm = makeFbm(seed, { octaves: 5 });
  const rand = mulberry32(seed);

  const img = ctx.createImageData(size, size);
  const d = img.data;
  const [gr, gg, gb] = hexToRgb(COLORS.grass);
  const [dr, dg, db] = hexToRgb(COLORS.grassDry);
  const [sr, sg, sb] = hexToRgb(COLORS.soil);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = fbm((x / size) * 6, (y / size) * 6);
      const n2 = fbm((x / size) * 20 + 11, (y / size) * 20 + 7);
      const fine = fbm((x / size) * 90, (y / size) * 90);

      // campur 3 warna berdasarkan dua lapis noise
      let t = n * 0.65 + n2 * 0.35;
      let r;
      let g;
      let b;
      if (t < 0.45) {
        const k = t / 0.45;
        r = sr + (gr - sr) * k;
        g = sg + (gg - sg) * k;
        b = sb + (gb - sb) * k;
      } else {
        const k = (t - 0.45) / 0.55;
        r = gr + (dr - gr) * k;
        g = gg + (dg - gg) * k;
        b = gb + (db - gb) * k;
      }

      // butiran rumput
      const blade = (fine - 0.5) * 26;
      r += blade;
      g += blade * 1.3;
      b += blade * 0.7;

      const i = (y * size + x) * 4;
      d[i] = Math.max(0, Math.min(255, r));
      d[i + 1] = Math.max(0, Math.min(255, g));
      d[i + 2] = Math.max(0, Math.min(255, b));
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // helai rumput pendek
  for (let i = 0; i < 2200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    ctx.strokeStyle = `rgba(${40 + rand() * 40 | 0},${70 + rand() * 60 | 0},${25 + rand() * 30 | 0},0.5)`;
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rand() - 0.5) * 3, y - 2 - rand() * 5);
    ctx.stroke();
  }

  return toTexture(canvas, { repeat: [1, 1] });
}

/** Tekstur anyaman bambu (untuk dinding teras / pagar). */
export function wovenBambooTexture({ size = 256, seed = 61 } = {}) {
  const { canvas, ctx } = createCanvas(size, size);
  const rand = mulberry32(seed);
  ctx.fillStyle = '#6b5330';
  ctx.fillRect(0, 0, size, size);

  const n = 10;
  const w = size / n;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const horizontal = (x + y) % 2 === 0;
      const tone = 0.3 + rand() * 0.5;
      ctx.fillStyle = mixHex('#4a3720', '#a1854e', tone);
      ctx.fillRect(x * w + 1, y * w + 1, w - 2, w - 2);

      ctx.strokeStyle = 'rgba(30,20,10,0.5)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      if (horizontal) {
        ctx.moveTo(x * w, y * w + w * 0.5);
        ctx.lineTo((x + 1) * w, y * w + w * 0.5);
      } else {
        ctx.moveTo(x * w + w * 0.5, y * w);
        ctx.lineTo(x * w + w * 0.5, (y + 1) * w);
      }
      ctx.stroke();
    }
  }
  return toTexture(canvas, { repeat: [1, 1] });
}

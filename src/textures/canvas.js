import * as THREE from 'three';

/** Buat canvas 2D dengan konteks siap pakai. */
export function createCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context tidak tersedia di browser ini.');
  return { canvas, ctx };
}

/**
 * Bungkus canvas menjadi THREE.CanvasTexture.
 * @param {HTMLCanvasElement} canvas
 * @param {object} opts
 */
export function toTexture(canvas, { repeat = [1, 1], anisotropy = 8, srgb = true, wrap = THREE.RepeatWrapping } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = wrap;
  tex.wrapT = wrap;
  tex.repeat.set(repeat[0], repeat[1]);
  tex.anisotropy = anisotropy;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Isi seluruh canvas dengan satu warna. */
export function fill(ctx, color) {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
}

/** Ubah '#rrggbb' menjadi [r,g,b] 0..255. */
export function hexToRgb(hex) {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Campur dua warna hex, t dalam 0..1. */
export function mixHex(a, b, t) {
  const A = hexToRgb(a);
  const B = hexToRgb(b);
  const r = Math.round(A[0] + (B[0] - A[0]) * t);
  const g = Math.round(A[1] + (B[1] - A[1]) * t);
  const bl = Math.round(A[2] + (B[2] - A[2]) * t);
  return `rgb(${r},${g},${bl})`;
}

/** Gambar titik-titik noise ke canvas (dipakai untuk butiran halus). */
export function scatterNoise(ctx, fbm, { scale = 64, alpha = 0.12, dark = '#000000', light = '#ffffff', size = 512, step = 2 } = {}) {
  const img = ctx.getImageData(0, 0, size, size);
  const data = img.data;
  const [dr, dg, db] = hexToRgb(dark);
  const [lr, lg, lb] = hexToRgb(light);

  for (let y = 0; y < size; y += step) {
    for (let x = 0; x < size; x += step) {
      const n = fbm((x / size) * scale, (y / size) * scale); // 0..1
      const t = (n - 0.5) * 2 * alpha; // -alpha..alpha
      const toDark = t < 0;
      const amt = Math.abs(t);
      for (let sy = 0; sy < step; sy++) {
        for (let sx = 0; sx < step; sx++) {
          const i = ((y + sy) * size + (x + sx)) * 4;
          if (toDark) {
            data[i] += (dr - data[i]) * amt;
            data[i + 1] += (dg - data[i + 1]) * amt;
            data[i + 2] += (db - data[i + 2]) * amt;
          } else {
            data[i] += (lr - data[i]) * amt;
            data[i + 1] += (lg - data[i + 1]) * amt;
            data[i + 2] += (lb - data[i + 2]) * amt;
          }
        }
      }
    }
  }
  ctx.putImageData(img, 0, 0);
}

/** Gambar ulang pola secara bergeser agar tile-nya menyambung (seamless). */
export function drawSeamless(ctx, size, drawFn) {
  // gambar 1x di tengah, lalu salin tepi yang terpotong ke sisi seberang
  drawFn(ctx);
  const half = size / 2;
  const snap = (dx, dy) => {
    ctx.save();
    ctx.translate(dx, dy);
    drawFn(ctx);
    ctx.restore();
  };
  // salinan untuk menutup jahitan horizontal & vertikal
  snap(-size, 0);
  snap(size, 0);
  snap(0, -size);
  snap(0, size);
  void half;
}

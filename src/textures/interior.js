/** Procedural interior textures: woven bamboo/mat, oriental rug, striped cloth. */
import { createSurface, finalizeSurface } from './pbr.js';
import { mulberry32 } from './noise.js';

/** Tileable 2/2 twill weave (bamboo wall "gedek" or pandan mat). */
export function buildWeave({ seed = 1, colors = ['#b98d54', '#a67a45', '#c79c62', '#946a3a'], cells = 32 } = {}) {
  const N = 512;
  const s = createSurface(N, N);
  const rnd = mulberry32(seed);
  const c = N / cells;
  const rowCol = Array.from({ length: cells }, () => colors[(rnd() * colors.length) | 0]);
  const colCol = Array.from({ length: cells }, () => colors[(rnd() * colors.length) | 0]);
  s.A.fillStyle = '#2c1e10';
  s.A.fillRect(0, 0, N, N);
  s.H.fillStyle = '#000';
  s.H.fillRect(0, 0, N, N);
  for (let j = 0; j < cells; j++) {
    for (let i = 0; i < cells; i++) {
      const horizontal = (i + j) % 4 < 2;
      const x = i * c;
      const y = j * c;
      const [rx, ry, rw, rh] = horizontal ? [x, y + 1, c, c - 2] : [x + 1, y, c - 2, c];
      s.A.fillStyle = horizontal ? rowCol[j] : colCol[i];
      s.A.fillRect(rx, ry, rw, rh);
      s.A.fillStyle = `rgba(40,24,10,${0.05 + rnd() * 0.16})`;
      s.A.fillRect(rx, ry, rw, rh);
      // each strip is rounded: brightest along its center
      const g = horizontal ? s.H.createLinearGradient(0, y, 0, y + c) : s.H.createLinearGradient(x, 0, x + c, 0);
      g.addColorStop(0, '#303030');
      g.addColorStop(0.5, horizontal ? '#e8e8e8' : '#c4c4c4');
      g.addColorStop(1, '#303030');
      s.H.fillStyle = g;
      s.H.fillRect(rx, ry, rw, rh);
    }
  }
  return finalizeSurface(s, { normalStrength: 1.6, aoRadius: 5, aoStrength: 1.2, roughBase: 0.72, wrap: true, grooveDarken: 0.4 });
}

/** Oriental rug: navy field, medallion, floral lattice, layered red borders. */
export function buildRug({ seed = 5 } = {}) {
  const W = 1024;
  const H = 832;
  const s = createSurface(W, H);
  const { A } = s;
  const rnd = mulberry32(seed);
  const RED = '#6e1a1e';
  const NAVY = '#171d33';
  const CREAM = '#b9a684';
  const GOLD = '#94703a';
  const TEAL = '#39555a';

  const rect = (inset, col) => {
    A.fillStyle = col;
    A.fillRect(inset, inset, W - inset * 2, H - inset * 2);
  };
  const flower = (x, y, r, petal, core) => {
    A.fillStyle = petal;
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      A.beginPath();
      A.ellipse(x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6, r * 0.42, r * 0.22, a, 0, Math.PI * 2);
      A.fill();
    }
    A.fillStyle = core;
    A.beginPath();
    A.arc(x, y, r * 0.3, 0, Math.PI * 2);
    A.fill();
  };
  const diamond = (x, y, rx, ry, col) => {
    A.fillStyle = col;
    A.beginPath();
    A.moveTo(x, y - ry);
    A.lineTo(x + rx, y);
    A.lineTo(x, y + ry);
    A.lineTo(x - rx, y);
    A.closePath();
    A.fill();
  };
  /** Evenly spaced motifs along a rectangular border. */
  const border = (inset, step, fn) => {
    const w = W - inset * 2;
    const h = H - inset * 2;
    const nx = Math.round(w / step);
    const ny = Math.round(h / step);
    for (let i = 0; i <= nx; i++) for (const y of [inset, H - inset]) fn(inset + (w * i) / nx, y, i);
    for (let i = 1; i < ny; i++) for (const x of [inset, W - inset]) fn(x, inset + (h * i) / ny, i);
  };

  rect(0, RED);
  rect(16, CREAM);
  rect(20, NAVY);
  border(34, 26, (x, y, k) => diamond(x, y, 9, 9, k % 2 ? GOLD : CREAM));
  rect(48, CREAM);
  rect(52, RED);
  border(92, 62, (x, y, k) => flower(x, y, 27, k % 2 ? CREAM : GOLD, k % 2 ? NAVY : TEAL));
  rect(132, CREAM);
  rect(136, NAVY);
  border(150, 24, (x, y) => diamond(x, y, 7, 7, GOLD));
  rect(164, RED);
  rect(168, NAVY);

  A.save();
  A.beginPath();
  A.rect(168, 168, W - 336, H - 336);
  A.clip();
  for (let j = 0; j < 14; j++) {
    for (let i = 0; i < 18; i++) {
      const x = 168 + i * 42 + (j % 2) * 21;
      const y = 168 + j * 40;
      flower(x, y, 14, [RED, TEAL, GOLD, CREAM][(i * 3 + j * 5) % 4], CREAM);
    }
  }
  const cx = W / 2;
  const cy = H / 2;
  const medallion = [[230, 190, CREAM], [222, 183, RED], [176, 144, GOLD], [170, 138, NAVY], [104, 84, CREAM], [98, 78, RED]];
  for (const [a, b, col] of medallion) diamond(cx, cy, a, b, col);
  flower(cx, cy, 58, CREAM, GOLD);
  for (const [dx, dy] of [[130, 0], [-130, 0], [0, 106], [0, -106]]) flower(cx + dx, cy + dy, 20, GOLD, CREAM);
  A.restore();

  // knotted pile: fine rows with slight color noise
  s.H.fillStyle = '#909090';
  s.H.fillRect(0, 0, W, H);
  for (let y = 0; y < H; y += 3) {
    A.fillStyle = `rgba(0,0,0,${0.05 + rnd() * 0.16})`;
    A.fillRect(0, y, W, 1);
    s.H.fillStyle = '#606060';
    s.H.fillRect(0, y, W, 1);
  }
  return finalizeSurface(s, { normalStrength: 0.8, aoStrength: 0.6, roughBase: 0.9, roughGroove: 0.1, grooveDarken: 0.1 });
}

/** Blue mattress cloth: tileable stripes and zigzags. */
export function buildStripedCloth() {
  const N = 256;
  const s = createSurface(N, N);
  s.A.fillStyle = '#1d2f78';
  s.A.fillRect(0, 0, N, N);
  for (let k = 0; k < 4; k++) {
    const y = k * 64;
    s.A.fillStyle = '#31499c';
    s.A.fillRect(0, y, N, 10);
    s.A.strokeStyle = '#6d83c4';
    s.A.lineWidth = 3;
    s.A.beginPath();
    for (let i = 0; i <= 16; i++) s.A.lineTo(i * 16, y + (i % 2 ? 28 : 46));
    s.A.stroke();
  }
  s.H.fillStyle = '#808080';
  s.H.fillRect(0, 0, N, N);
  s.H.fillStyle = '#989898';
  for (let i = 0; i < N; i += 4) s.H.fillRect(i, 0, 2, N);
  return finalizeSurface(s, { normalStrength: 0.5, aoStrength: 0.5, roughBase: 0.85, roughGroove: 0.1, wrap: true, grooveDarken: 0.1 });
}

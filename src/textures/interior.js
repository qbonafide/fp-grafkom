/** Procedural interior textures: woven bamboo/mat, Toraja pandan mat, striped cloth. */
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

/**
 * Toraja pandan mat (reference/karpet_toraja.png): pale sage strips plaited on
 * the diagonal; the twill direction flips in large squares, which reads as a
 * lattice of diamonds. A denser straw band crosses near one fringed end.
 */
export function buildRug({ seed = 5 } = {}) {
  const W = 1024;
  const H = 832;
  const s = createSurface(W, H);
  const { A } = s;
  const rnd = mulberry32(seed);
  const STRAW = ['#c3c6a2', '#bec29c', '#c8c9a7', '#babd97']; // sun-bleached pandan
  const BAND = ['#d6c27e', '#cdb671', '#dccb8d']; // fresher, yellower strips
  const c = 9; // strip width in pixels (~2.7 cm)
  const P = 11; // strips per diamond side
  const bandU = [0.17, 0.25]; // band across the mat, parallel to the fringed ends

  A.fillStyle = '#b2b28f';
  A.fillRect(0, 0, W, H);
  s.H.fillStyle = '#5c5c5c'; // shallow gaps: the weave is tight
  s.H.fillRect(0, 0, W, H);

  // per-strip colour: each strip keeps its shade along its whole length
  const n = Math.ceil((W + H) / c) + 4;
  const shadeA = Array.from({ length: n * 2 }, () => (rnd() * STRAW.length) | 0);
  const shadeB = Array.from({ length: n * 2 }, () => (rnd() * STRAW.length) | 0);

  // strips run at 45 degrees: cell (i, j) in the rotated grid
  const k = Math.SQRT1_2;
  for (let j = -n; j < n; j++) {
    for (let i = -n; i < n; i++) {
      // cell centre in image space
      const cx = W / 2 + (i + 0.5) * c * k - (j + 0.5) * c * k;
      const cy = H / 2 + (i + 0.5) * c * k + (j + 0.5) * c * k;
      if (cx < -c || cy < -c || cx > W + c || cy > H + c) continue;
      const flip = (Math.floor(i / P) + Math.floor(j / P)) & 1;
      // 3/1 twill in one square, 1/3 in the next: one strip direction dominates per square
      const alongA = ((i + j) & 3) < (flip ? 3 : 1);
      const u = cx / W;
      const inBand = u > bandU[0] && u < bandU[1];
      const pal = inBand ? BAND : STRAW;
      const col = pal[(alongA ? shadeA[j + n] : shadeB[i + n]) % pal.length];
      A.save();
      A.translate(cx, cy);
      A.rotate(Math.PI / 4);
      const [rw, rh] = alongA ? [c + 0.4, c - 0.6] : [c - 0.6, c + 0.4];
      A.fillStyle = col;
      A.fillRect(-rw / 2, -rh / 2, rw, rh);
      // strips facing one way catch more light: this makes the diamonds
      A.fillStyle = alongA ? "rgba(255,252,232,0.2)" : "rgba(78,74,44,0.2)";
      A.fillRect(-rw / 2, -rh / 2, rw, rh);
      A.fillStyle = `rgba(60,50,25,${rnd() * 0.06})`;
      A.fillRect(-rw / 2, -rh / 2, rw, rh);
      // rounded strip: lighter along its centre line
      s.H.save();
      s.H.translate(cx, cy);
      s.H.rotate(Math.PI / 4);
      s.H.fillStyle = '#787878';
      s.H.fillRect(-rw / 2, -rh / 2, rw, rh);
      s.H.fillStyle = alongA ? '#e0e0e0' : '#c8c8c8';
      if (alongA) s.H.fillRect(-rw / 2, -rh / 4, rw, rh / 2);
      else s.H.fillRect(-rw / 4, -rh / 2, rw / 2, rh);
      s.H.restore();
      A.restore();
    }
  }

  // band edges: a single strip laid across on each side
  for (const u of bandU) {
    A.fillStyle = 'rgba(70,58,28,0.35)';
    A.fillRect(u * W - 1.5, 0, 3, H);
  }
  // folded hem along the long sides, slightly darker and worn
  for (const y of [0, H - 10]) {
    A.fillStyle = 'rgba(80,70,40,0.28)';
    A.fillRect(0, y, W, 10);
  }
  // faint discoloration from use
  for (let q = 0; q < 26; q++) {
    const x = rnd() * W;
    const y = rnd() * H;
    const r = 40 + rnd() * 120;
    const g = A.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${rnd() < 0.5 ? '90,80,40' : '230,225,190'},0.08)`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    A.fillStyle = g;
    A.fillRect(x - r, y - r, r * 2, r * 2);
  }
  return finalizeSurface(s, { normalStrength: 0.6, aoRadius: 3, aoStrength: 0.3, roughBase: 0.82, grooveDarken: 0.05 });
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

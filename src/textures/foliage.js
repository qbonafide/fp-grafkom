/** Procedural leaf textures with alpha, used with alphaTest. */
import * as THREE from 'three';
import { mulberry32 } from './noise.js';

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function toTex(c) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

const hsl = (h, s, l) => `hsl(${h},${s}%,${l}%)`;

/** Lance-shaped leaf with a midrib. */
function lanceLeaf(ctx, x, y, len, wid, ang, color, rib) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(len * 0.35, -wid, len, 0);
  ctx.quadraticCurveTo(len * 0.35, wid, 0, 0);
  ctx.fill();
  ctx.strokeStyle = rib;
  ctx.lineWidth = Math.max(1, wid * 0.12);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(len * 0.95, 0);
  ctx.stroke();
  ctx.restore();
}

/** Bamboo leaf cluster. */
export function bambooLeafTexture(seed = 3) {
  const [c, ctx] = canvas(512, 512);
  const rnd = mulberry32(seed);
  for (let b = 0; b < 5; b++) {
    const x0 = 256 + (rnd() - 0.5) * 120;
    const y0 = 40 + rnd() * 60;
    const ang0 = Math.PI / 2 + (rnd() - 0.5) * 1.2;
    ctx.strokeStyle = '#5c5a2e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    const len = 300 + rnd() * 120;
    const x1 = x0 + Math.cos(ang0) * len;
    const y1 = y0 + Math.sin(ang0) * len;
    ctx.lineTo(x1, y1);
    ctx.stroke();
    for (let k = 0; k < 12; k++) {
      const t = 0.15 + (k / 12) * 0.85;
      const px = x0 + (x1 - x0) * t;
      const py = y0 + (y1 - y0) * t;
      const side = k % 2 ? 1 : -1;
      const a = ang0 + side * (0.5 + rnd() * 0.5) + 0.3;
      const L = 9 + rnd() * 6;
      const l = 22 + rnd() * 14;
      lanceLeaf(ctx, px, py, 110 + rnd() * 50, 13 + rnd() * 5, a, hsl(70 + rnd() * 18, 32 + rnd() * 18, L + l), hsl(75, 30, L + l - 10));
    }
  }
  return toTex(c);
}

/** Palm frond. */
export function palmFrondTexture(seed = 5) {
  const [c, ctx] = canvas(1024, 256);
  const rnd = mulberry32(seed);
  ctx.strokeStyle = '#6b6236';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(0, 128);
  ctx.lineTo(1024, 128);
  ctx.stroke();
  for (let x = 30; x < 1000; x += 13) {
    const t = x / 1024;
    const len = 120 * Math.sin(Math.PI * Math.min(1, t * 1.15)) + 10;
    for (const side of [-1, 1]) {
      const a = side * (0.95 + rnd() * 0.25) + 0.25;
      const dry = rnd() < 0.08;
      const col = dry ? hsl(38, 35, 38 + rnd() * 10) : hsl(72 + rnd() * 14, 30 + rnd() * 15, 24 + rnd() * 12);
      lanceLeaf(ctx, x, 128, len * (0.8 + rnd() * 0.3), 7 + rnd() * 3, a - Math.PI * 0.08 * side, col, hsl(70, 25, 20));
    }
  }
  return toTex(c);
}

/** Banana leaf with veins, tears and dry edges. */
export function bananaLeafTexture(seed = 7) {
  const [c, ctx] = canvas(1024, 384);
  const rnd = mulberry32(seed);
  const cy = 192;
  const half = (t) => 175 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.05)), 0.55);
  ctx.beginPath();
  ctx.moveTo(0, cy);
  for (let x = 0; x <= 1024; x += 8) ctx.lineTo(x, cy - half(x / 1024));
  for (let x = 1024; x >= 0; x -= 8) ctx.lineTo(x, cy + half(x / 1024));
  ctx.closePath();
  const g = ctx.createLinearGradient(0, 0, 1024, 0);
  g.addColorStop(0, '#40592a');
  g.addColorStop(0.5, '#527033');
  g.addColorStop(1, '#5f7a3a');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = 'rgba(30,45,18,0.35)';
  ctx.lineWidth = 1.5;
  for (let x = 10; x < 1024; x += 9) {
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(x, cy);
      ctx.lineTo(x + 70, cy + s * half(x / 1024));
      ctx.stroke();
    }
  }
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(120,96,52,0.7)';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    for (let x = 0; x <= 1024; x += 8) ctx.lineTo(x, cy + s * (half(x / 1024) - 3));
    ctx.stroke();
  }
  // tears along the veins
  ctx.globalCompositeOperation = 'destination-out';
  for (let k = 0; k < 16; k++) {
    const x = 120 + rnd() * 860;
    const s = rnd() < 0.5 ? -1 : 1;
    ctx.lineWidth = 2 + rnd() * 4;
    ctx.beginPath();
    ctx.moveTo(x + 70, cy + s * (half(x / 1024) + 4));
    ctx.lineTo(x + 70 * (0.1 + rnd() * 0.4), cy + s * half(x / 1024) * (0.1 + rnd() * 0.4));
    ctx.stroke();
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.strokeStyle = '#a7a868';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(0, cy);
  ctx.lineTo(1024, cy);
  ctx.stroke();
  return toTex(c);
}

/** Shrub leaf cluster. */
export function shrubLeafTexture(seed = 11) {
  const [c, ctx] = canvas(256, 256);
  const rnd = mulberry32(seed);
  for (let k = 0; k < 70; k++) {
    const r = Math.sqrt(rnd()) * 110;
    const a = rnd() * Math.PI * 2;
    const x = 128 + Math.cos(a) * r;
    const y = 128 + Math.sin(a) * r;
    const L = 18 + rnd() * 22;
    lanceLeaf(ctx, x, y, 34 + rnd() * 14, 13 + rnd() * 5, rnd() * Math.PI * 2, hsl(80 + rnd() * 30, 28 + rnd() * 20, L), hsl(85, 25, L - 8));
  }
  return toTex(c);
}

/** Broadleaf tree leaf cluster. */
export function treeLeafTexture(seed = 23) {
  const [c, ctx] = canvas(256, 256);
  const rnd = mulberry32(seed);
  for (let k = 0; k < 120; k++) {
    const r = Math.pow(rnd(), 0.7) * 118;
    const a = rnd() * Math.PI * 2;
    const x = 128 + Math.cos(a) * r;
    const y = 128 + Math.sin(a) * r;
    const yellow = rnd() < 0.08;
    const L = 14 + rnd() * 20 + (1 - r / 118) * 6;
    const col = yellow ? hsl(60 + rnd() * 10, 35, 30 + rnd() * 10) : hsl(88 + rnd() * 30, 30 + rnd() * 22, L);
    lanceLeaf(ctx, x, y, 26 + rnd() * 14, 11 + rnd() * 5, rnd() * Math.PI * 2, col, hsl(95, 25, L - 6));
  }
  return toTex(c);
}

/** Woven mat (unused). */
export function matTexture() {
  const [c, ctx] = canvas(256, 256);
  const rnd = mulberry32(19);
  const n = 16;
  const s = 256 / n;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const over = (i + j) % 2 === 0;
      const l = 52 + rnd() * 14 - (over ? 0 : 8);
      ctx.fillStyle = hsl(40 + rnd() * 6, 30, l);
      ctx.fillRect(i * s, j * s, s, s);
      ctx.fillStyle = 'rgba(60,40,20,0.25)';
      if (over) ctx.fillRect(i * s, j * s, 1.5, s);
      else ctx.fillRect(i * s, j * s, s, 1.5);
    }
  }
  ctx.fillStyle = 'rgba(120,40,30,0.55)';
  ctx.fillRect(0, 0, 256, 10);
  ctx.fillRect(0, 246, 256, 10);
  const t = toTex(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

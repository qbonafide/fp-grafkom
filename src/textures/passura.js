/**
 * Pa'ssura' (Toraja carvings) drawn as vector paths in four colors: black,
 * red, yellow, white. Each motif is drawn to albedo and height at once, so the
 * derived normal map and AO give the carving depth.
 */
import { createSurface, finalizeSurface } from './pbr.js';

export const PAL = {
  black: '#26201b',
  red: '#9b3b27',
  yellow: '#c19645',
  white: '#dcd2bc',
};
const LV = { field: 0.5, motif: 0.82, line: 0.96, groove: 0.16 };

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function darken(hex, f) {
  const [r, g, b] = hexToRgb(hex);
  return `rgb(${Math.round(r * f)},${Math.round(g * f)},${Math.round(b * f)})`;
}
const gray = (v) => {
  const c = Math.round(v * 255);
  return `rgb(${c},${c},${c})`;
};

/** Draws to albedo and height at the same time. */
class Painter {
  constructor(s) {
    this.s = s;
  }
  both(fn) {
    fn(this.s.A, true);
    fn(this.s.H, false);
  }
  save() {
    this.both((c) => c.save());
  }
  restore() {
    this.both((c) => c.restore());
  }
  clipRect(x, y, w, h) {
    this.both((c) => {
      c.beginPath();
      c.rect(x, y, w, h);
      c.clip();
    });
  }
  rect(x, y, w, h, color, lv = LV.field) {
    this.both((c, isA) => {
      c.fillStyle = isA ? color : gray(lv);
      c.fillRect(x, y, w, h);
    });
  }
  /** Colored raised shape with a carved groove around it. */
  fill(shape, color, lv = LV.motif, groove = 4) {
    this.both((c, isA) => {
      c.beginPath();
      shape(c);
      c.fillStyle = isA ? color : gray(lv);
      c.fill();
      if (groove > 0) {
        c.lineJoin = 'round';
        c.lineWidth = isA ? Math.max(1.2, groove * 0.55) : groove;
        c.strokeStyle = isA ? darken(color, 0.42) : gray(LV.groove);
        c.stroke();
      }
    });
  }
  /** Raised line flanked by dark grooves. */
  line(shape, color, width, lv = LV.line, groove = 3) {
    this.both((c, isA) => {
      c.beginPath();
      shape(c);
      c.lineCap = 'round';
      c.lineJoin = 'round';
      if (groove > 0) {
        c.lineWidth = width + groove * 2;
        c.strokeStyle = isA ? darken(color, 0.38) : gray(LV.groove);
        c.stroke();
      }
      c.lineWidth = width;
      c.strokeStyle = isA ? color : gray(lv);
      c.stroke();
    });
  }
}

// --- Basic shapes ---
const circle = (cx, cy, r) => (c) => c.arc(cx, cy, r, 0, Math.PI * 2);
const ellipse = (cx, cy, rx, ry, rot = 0) => (c) => c.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2);
const rectP = (x, y, w, h) => (c) => c.rect(x, y, w, h);
const poly = (pts) => (c) => {
  c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
  c.closePath();
};
const lozenge = (cx, cy, rw, rh) => poly([[cx, cy - rh], [cx + rw, cy], [cx, cy + rh], [cx - rw, cy]]);

/** Archimedean spiral from the center out; returns the outer end point. */
function spiralPath(c, cx, cy, r, turns, dir = 1, start = 0) {
  const steps = Math.ceil(70 * turns);
  let end = null;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = start + dir * t * turns * Math.PI * 2;
    const rr = r * (0.1 + 0.9 * t);
    const px = cx + Math.cos(a) * rr;
    const py = cy + Math.sin(a) * rr;
    if (i === 0) c.moveTo(px, py);
    else c.lineTo(px, py);
    end = [px, py];
  }
  return end;
}

/** S-shaped double spiral. */
function sSpiral(p, cx, cy, d, r, color, width) {
  p.line((c) => {
    const e1 = spiralPath(c, cx - d, cy, r, 1.6, 1, 0);
    const steps = 112;
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const a = Math.PI + t * 1.6 * Math.PI * 2;
      const rr = r * (0.1 + 0.9 * t);
      pts.push([cx + d + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
    }
    const e2 = pts[pts.length - 1];
    c.bezierCurveTo(e1[0] + r * 0.5, e1[1] - r * 0.6, e2[0] - r * 0.5, e2[1] + r * 0.6, e2[0], e2[1]);
    for (let i = pts.length - 1; i >= 0; i--) c.lineTo(pts[i][0], pts[i][1]);
  }, color, width);
  p.fill(circle(cx - d, cy, width * 0.9), PAL.yellow, LV.line, 2);
  p.fill(circle(cx + d, cy, width * 0.9), PAL.yellow, LV.line, 2);
}

/** Sun rosette (pa'barre allo). */
function sun(p, cx, cy, r, rays = 16) {
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * Math.PI * 2;
    const a1 = a - Math.PI / rays * 0.55;
    const a2 = a + Math.PI / rays * 0.55;
    p.fill(
      poly([
        [cx + Math.cos(a1) * r * 0.72, cy + Math.sin(a1) * r * 0.72],
        [cx + Math.cos(a) * r, cy + Math.sin(a) * r],
        [cx + Math.cos(a2) * r * 0.72, cy + Math.sin(a2) * r * 0.72],
      ]),
      PAL.white,
      LV.motif,
      2,
    );
  }
  const petals = Math.max(8, Math.round(rays * 0.75));
  for (let i = 0; i < petals; i++) {
    const a = (i / petals) * Math.PI * 2;
    p.fill(
      ellipse(cx + Math.cos(a) * r * 0.55, cy + Math.sin(a) * r * 0.55, r * 0.15, r * 0.075, a),
      i % 2 ? PAL.yellow : PAL.red,
      LV.motif,
      2,
    );
  }
  p.line(circle(cx, cy, r * 0.4), PAL.white, Math.max(2, r * 0.05));
  p.fill(circle(cx, cy, r * 0.32), PAL.yellow);
  p.fill(circle(cx, cy, r * 0.2), PAL.red);
  p.fill(circle(cx, cy, r * 0.07), PAL.white, LV.line, 2);
}

/** Rooster (pa'manuk londong) in box (x, y, s). */
function rooster(p, x, y, s) {
  const P = (u, v) => [x + u * s, y + v * s];
  const W = s * 0.035;
  for (const [k, col] of [[0, PAL.white], [1, PAL.red], [2, PAL.yellow]]) {
    p.line((c) => {
      c.moveTo(...P(0.3, 0.58));
      c.quadraticCurveTo(...P(0.02 + k * 0.05, 0.5 - k * 0.04), ...P(0.12 + k * 0.08, 0.12 + k * 0.08));
    }, col, W * 1.4);
  }
  p.fill(ellipse(...P(0.47, 0.6), s * 0.22, s * 0.15, -0.15), PAL.white);
  p.fill(ellipse(...P(0.45, 0.6), s * 0.13, s * 0.08, -0.25), PAL.red);
  p.line((c) => {
    c.moveTo(...P(0.6, 0.55));
    c.quadraticCurveTo(...P(0.66, 0.38), ...P(0.72, 0.26));
  }, PAL.white, W * 2.2);
  p.fill(circle(...P(0.73, 0.23), s * 0.06), PAL.white);
  p.fill(poly([P(0.66, 0.2), P(0.67, 0.1), P(0.7, 0.16), P(0.73, 0.07), P(0.76, 0.15), P(0.8, 0.09), P(0.79, 0.2)]), PAL.red);
  p.fill(poly([P(0.78, 0.21), P(0.88, 0.245), P(0.78, 0.265)]), PAL.yellow);
  p.fill(ellipse(...P(0.77, 0.31), s * 0.02, s * 0.04), PAL.red);
  p.fill(circle(...P(0.74, 0.215), s * 0.012), PAL.black, LV.field, 1);
  for (const u of [0.42, 0.52]) {
    p.line((c) => {
      c.moveTo(...P(u, 0.72));
      c.lineTo(...P(u - 0.01, 0.9));
      c.lineTo(...P(u + 0.05, 0.93));
    }, PAL.yellow, W);
  }
}

// --- Framed panels (atlas cells) ---

/** Fine chisel stippling on the background. */
function stipple(p, x, y, w, h, color, step) {
  const dark = darken(color, 0.72);
  p.both((c, isA) => {
    c.fillStyle = isA ? dark : gray(LV.field - 0.12);
    for (let j = 0, yy = y + step / 2; yy < y + h; yy += step, j++) {
      for (let xx = x + (j % 2 ? step / 2 : 0) + step / 4; xx < x + w; xx += step) {
        c.beginPath();
        c.arc(xx, yy, step * 0.13, 0, Math.PI * 2);
        c.fill();
      }
    }
  });
}

function frameCell(p, x, y, w, h, field) {
  p.rect(x, y, w, h, PAL.black, 0.7);
  const b = h * 0.05;
  p.fill(rectP(x + b, y + b, w - 2 * b, h - 2 * b), field, LV.field, 6);
  stipple(p, x + b, y + b, w - 2 * b, h - 2 * b, field, h * 0.035);
  const l = b + h * 0.025;
  p.line(rectP(x + l, y + l, w - 2 * l, h - 2 * l), PAL.white, Math.max(3, h * 0.012), LV.line, 2);
  const l2 = l + h * 0.025;
  p.line(rectP(x + l2, y + l2, w - 2 * l2, h - 2 * l2), PAL.yellow, Math.max(2, h * 0.007), LV.line, 1.5);
  return { x: x + l2, y: y + l2, w: w - 2 * l2, h: h - 2 * l2 };
}

function motifTedong(p, x, y, w, h) {
  const r = frameCell(p, x, y, w, h, PAL.red);
  p.save();
  p.clipRect(r.x, r.y, r.w, r.h);
  const s = r.h * 0.78;
  const cx = r.x + r.w / 2;
  const cy = r.y + r.h * 0.52;
  for (const [fx, fy, d] of [[0.1, 0.25, 1], [0.9, 0.25, -1], [0.1, 0.75, -1], [0.9, 0.75, 1]]) {
    p.line((c) => spiralPath(c, r.x + r.w * fx, r.y + r.h * fy, r.h * 0.17, 1.8, d), PAL.white, r.h * 0.022);
  }
  for (const fx of [0.27, 0.73]) sun(p, r.x + r.w * fx, r.y + r.h * 0.82, r.h * 0.12, 12);
  p.fill((c) => {
    c.moveTo(cx - s * 0.58, cy - s * 0.36);
    c.quadraticCurveTo(cx - s * 0.48, cy + s * 0.04, cx, cy - s * 0.04);
    c.quadraticCurveTo(cx + s * 0.48, cy + s * 0.04, cx + s * 0.58, cy - s * 0.36);
    c.quadraticCurveTo(cx + s * 0.32, cy - s * 0.12, cx, cy - s * 0.17);
    c.quadraticCurveTo(cx - s * 0.32, cy - s * 0.12, cx - s * 0.58, cy - s * 0.36);
    c.closePath();
  }, PAL.white);
  for (const sx of [-1, 1]) p.fill(ellipse(cx + sx * s * 0.17, cy - s * 0.02, s * 0.06, s * 0.025, sx * 0.4), PAL.yellow);
  p.fill((c) => {
    c.moveTo(cx - s * 0.13, cy - s * 0.1);
    c.lineTo(cx + s * 0.13, cy - s * 0.1);
    c.quadraticCurveTo(cx + s * 0.12, cy + s * 0.18, cx + s * 0.065, cy + s * 0.3);
    c.quadraticCurveTo(cx, cy + s * 0.36, cx - s * 0.065, cy + s * 0.3);
    c.quadraticCurveTo(cx - s * 0.12, cy + s * 0.18, cx - s * 0.13, cy - s * 0.1);
    c.closePath();
  }, PAL.black);
  p.fill(lozenge(cx, cy + s * 0.02, s * 0.04, s * 0.07), PAL.yellow);
  for (const sx of [-1, 1]) {
    p.fill(circle(cx + sx * s * 0.075, cy + s * 0.02, s * 0.022), PAL.white, LV.line, 2);
    p.fill(ellipse(cx + sx * s * 0.03, cy + s * 0.27, s * 0.014, s * 0.024), PAL.white, LV.line, 2);
  }
  p.restore();
}

function motifSpirals(p, x, y, w, h) {
  const r = frameCell(p, x, y, w, h, PAL.red);
  p.save();
  p.clipRect(r.x, r.y, r.w, r.h);
  const cols = 3;
  const rows = 2;
  const cw = r.w / cols;
  const ch = r.h / rows;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const cx = r.x + cw * (i + 0.5);
      const cy = r.y + ch * (j + 0.5);
      const rad = Math.min(cw, ch) * 0.34;
      // mirror alternate rows so the spirals interlock
      sSpiral(p, cx, cy, rad * (j % 2 ? -0.98 : 0.98), rad, PAL.white, rad * 0.17);
    }
  }
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= cols; i++) {
      p.fill(lozenge(r.x + cw * i, r.y + ch * j, ch * 0.07, ch * 0.12), PAL.yellow, LV.motif, 3);
      p.fill(circle(r.x + cw * i, r.y + ch * j, ch * 0.025), PAL.white, LV.line, 1.5);
    }
  }
  p.restore();
}

function motifLattice(p, x, y, w, h) {
  const r = frameCell(p, x, y, w, h, PAL.black);
  p.save();
  p.clipRect(r.x, r.y, r.w, r.h);
  const sp = r.h / 2.6;
  const lw = Math.max(3, sp * 0.04);
  for (let k = -6; k < 12; k++) {
    p.line((c) => {
      c.moveTo(r.x + k * sp, r.y);
      c.lineTo(r.x + k * sp + r.h, r.y + r.h);
    }, PAL.white, lw, LV.motif, 2);
    p.line((c) => {
      c.moveTo(r.x + k * sp, r.y + r.h);
      c.lineTo(r.x + k * sp + r.h, r.y);
    }, PAL.white, lw, LV.motif, 2);
  }
  for (let j = -1; j <= 6; j++) {
    for (let i = -1; i <= 12; i++) {
      const cx = r.x + i * sp + (j % 2 ? sp / 2 : 0);
      const cy = r.y + j * (sp / 2);
      if ((i + j) % 1 === 0) {
        p.fill(circle(cx, cy, sp * 0.26), PAL.red);
        p.line(circle(cx, cy, sp * 0.2), PAL.white, lw * 0.9, LV.line, 1.5);
        p.fill(circle(cx, cy, sp * 0.07), PAL.white, LV.line, 2);
      }
      p.fill(lozenge(cx + sp / 2, cy, sp * 0.06, sp * 0.1), PAL.yellow, LV.motif, 2);
    }
  }
  p.restore();
}

function motifSun(p, x, y, w, h) {
  const r = frameCell(p, x, y, w, h, PAL.black);
  p.save();
  p.clipRect(r.x, r.y, r.w, r.h);
  sun(p, r.x + r.w / 2, r.y + r.h / 2, r.h * 0.46, 24);
  for (const [cx, cy] of [[r.x, r.y], [r.x + r.w, r.y], [r.x, r.y + r.h], [r.x + r.w, r.y + r.h]]) {
    sun(p, cx, cy, r.h * 0.3, 16);
  }
  p.restore();
}

function motifGeometric(p, x, y, w, h) {
  const r = frameCell(p, x, y, w, h, PAL.black);
  p.save();
  p.clipRect(r.x, r.y, r.w, r.h);
  const rows = 3;
  const dh = r.h / rows;
  const dw = dh * 0.8;
  const cols = Math.ceil(r.w / dw) + 1;
  const colors = [PAL.red, PAL.white, PAL.yellow];
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const cx = r.x + dw * (i + (j % 2 ? 0 : 0.5));
      const cy = r.y + dh * (j + 0.5);
      p.fill(lozenge(cx, cy, dw * 0.48, dh * 0.48), colors[(i + j) % 3], LV.motif, 3);
      p.fill(lozenge(cx, cy, dw * 0.32, dh * 0.32), PAL.black, LV.field, 2);
      p.line(lozenge(cx, cy, dw * 0.2, dh * 0.2), colors[(i + j + 1) % 3], Math.max(2, dh * 0.03), LV.line, 1.5);
      p.fill(circle(cx, cy, dh * 0.04), PAL.white, LV.line, 1.5);
    }
  }
  p.restore();
}

/** Diamond chain, used rotated for narrow panels. */
function motifChain(p, x, y, w, h) {
  const r = frameCell(p, x, y, w, h, PAL.red);
  p.save();
  p.clipRect(r.x, r.y, r.w, r.h);
  const cy = r.y + r.h / 2;
  const step = r.h * 0.9;
  p.line((c) => {
    c.moveTo(r.x, cy - r.h * 0.28);
    c.lineTo(r.x + r.w, cy - r.h * 0.28);
    c.moveTo(r.x, cy + r.h * 0.28);
    c.lineTo(r.x + r.w, cy + r.h * 0.28);
  }, PAL.yellow, r.h * 0.03);
  for (let cx = r.x + step / 2; cx < r.x + r.w; cx += step) {
    p.fill(lozenge(cx, cy, step * 0.42, r.h * 0.4), PAL.black);
    p.line(lozenge(cx, cy, step * 0.32, r.h * 0.3), PAL.white, r.h * 0.025);
    p.fill(circle(cx, cy, r.h * 0.09), PAL.yellow);
    p.fill(circle(cx, cy, r.h * 0.04), PAL.red);
  }
  p.restore();
}

// --- Horizontal bands (tileable) ---

/** Band type k in (x, y, w, h); element period is a multiple of h/2 so it tiles. */
function drawBand(p, k, x, y, w, h) {
  const bw = h * 0.07;
  const inner = { y: y + bw, h: h - 2 * bw };
  const cy = y + h / 2;
  const base = [PAL.black, PAL.red, PAL.black, PAL.black, PAL.black, PAL.black, PAL.black, PAL.red][k];
  p.rect(x, y, w, h, base, LV.field);
  p.save();
  p.clipRect(x, y, w, h);
  const each = (period, fn) => {
    for (let px = x - period; px < x + w + period; px += period) fn(px);
  };

  switch (k) {
    case 0: // roset matahari berderet
      each(h, (px) => sun(p, px + h / 2, cy, inner.h * 0.46, 14));
      break;
    case 1: // lengkung pa'daun bolu
      each(h / 2, (px) => {
        const aw = h / 2;
        p.fill((c) => {
          c.moveTo(px + aw * 0.06, inner.y + inner.h);
          c.bezierCurveTo(px + aw * 0.06, inner.y - inner.h * 0.05, px + aw * 0.94, inner.y - inner.h * 0.05, px + aw * 0.94, inner.y + inner.h);
          c.closePath();
        }, PAL.yellow);
        const hx = px + aw / 2;
        const hy = inner.y + inner.h * 0.55;
        const hs = aw * 0.2;
        p.fill((c) => {
          c.moveTo(hx, hy + hs);
          c.bezierCurveTo(hx - hs * 1.6, hy - hs * 0.2, hx - hs * 0.6, hy - hs * 1.4, hx, hy - hs * 0.5);
          c.bezierCurveTo(hx + hs * 0.6, hy - hs * 1.4, hx + hs * 1.6, hy - hs * 0.2, hx, hy + hs);
          c.closePath();
        }, PAL.red);
      });
      break;
    case 2: // titik
      each(h / 2, (px) => {
        p.fill(circle(px + h / 4, cy, inner.h * 0.3), PAL.white);
        p.fill(circle(px + h / 4, cy, inner.h * 0.13), PAL.red);
        p.fill(circle(px, cy, inner.h * 0.07), PAL.yellow, LV.motif, 2);
      });
      break;
    case 3: // pa'sussu' — alur sejajar
      for (const [fv, col] of [[0.3, PAL.red], [0.5, PAL.white], [0.7, PAL.red]]) {
        p.line((c) => {
          c.moveTo(x - 10, y + h * fv);
          c.lineTo(x + w + 10, y + h * fv);
        }, col, h * 0.07, LV.line, 3);
      }
      each(h / 4, (px) => {
        p.line((c) => {
          c.moveTo(px, y + h * 0.36);
          c.lineTo(px, y + h * 0.44);
          c.moveTo(px + h / 8, y + h * 0.56);
          c.lineTo(px + h / 8, y + h * 0.64);
        }, PAL.yellow, h * 0.035, LV.motif, 1.5);
      });
      break;
    case 4: // segitiga pa'bombo uai
      each(h / 2, (px) => {
        const tw = h / 2;
        p.fill(poly([[px, inner.y + inner.h], [px + tw / 2, inner.y], [px + tw, inner.y + inner.h]]), PAL.red);
        p.line(poly([[px + tw * 0.2, inner.y + inner.h * 0.9], [px + tw / 2, inner.y + inner.h * 0.25], [px + tw * 0.8, inner.y + inner.h * 0.9]]), PAL.yellow, h * 0.03, LV.line, 2);
      });
      break;
    case 5: // belah ketupat
      each(h / 2, (px) => {
        p.fill(lozenge(px + h / 4, cy, h * 0.2, inner.h * 0.46), PAL.yellow);
        p.fill(lozenge(px + h / 4, cy, h * 0.1, inner.h * 0.24), PAL.red);
        p.fill(circle(px, cy, inner.h * 0.06), PAL.white, LV.motif, 2);
      });
      break;
    case 6: // chevron
      each(h / 2, (px) => {
        const cols = [PAL.white, PAL.red, PAL.yellow];
        for (let i = 0; i < 3; i++) {
          const o = i * h * 0.1;
          p.line((c) => {
            c.moveTo(px + o, inner.y + inner.h * 0.1);
            c.lineTo(px + h * 0.25 + o, cy);
            c.lineTo(px + o, inner.y + inner.h * 0.9);
          }, cols[i], h * 0.05, LV.line, 2);
        }
      });
      break;
    default: // merah polos bergaris
      p.line((c) => {
        c.moveTo(x - 10, cy);
        c.lineTo(x + w + 10, cy);
      }, PAL.yellow, h * 0.05);
  }
  p.restore();
  for (const yy of [y, y + h - bw]) {
    p.rect(x, yy, w, bw, PAL.black, 0.7);
    p.line((c) => {
      c.moveTo(x - 10, yy + bw / 2);
      c.lineTo(x + w + 10, yy + bw / 2);
    }, PAL.white, bw * 0.35, LV.line, 1.5);
  }
}

// --- Atlases ---

export const PANEL_ATLAS = { size: 2048, cols: 2, rows: 3 };
export const PANEL = { tedong: 0, spirals: 1, lattice: 2, sun: 3, geometric: 4, chain: 5 };
export const BAND = { rosette: 0, scallop: 1, dots: 2, sussu: 3, triangles: 4, lozenge: 5, chevron: 6, plain: 7 };
export const BAND_COUNT = 8;

/** 2048² panel atlas: 2 x 3 carved cells. */
export function buildPanelAtlas() {
  const N = PANEL_ATLAS.size;
  const s = createSurface(N, N);
  const p = new Painter(s);
  p.rect(0, 0, N, N, PAL.black, 0.6);
  const cw = N / PANEL_ATLAS.cols;
  const ch = Math.floor(N / PANEL_ATLAS.rows);
  const fns = [motifTedong, motifSpirals, motifLattice, motifSun, motifGeometric, motifChain];
  fns.forEach((fn, i) => {
    const c = i % PANEL_ATLAS.cols;
    const r = Math.floor(i / PANEL_ATLAS.cols);
    fn(p, c * cw, r * ch, cw, ch);
  });
  return finalizeSurface(s, {
    normalStrength: 5.5,
    bevel: 2,
    aoRadius: 9,
    aoStrength: 2.8,
    roughBase: 0.74,
    roughGroove: 0.22,
    grooveDarken: 0.45,
    wear: { seed: 5, amount: 0.24, fade: 0.24 },
  });
}

/** 2048² band atlas: 8 tileable 256 px bands. */
export function buildBandAtlas() {
  const N = 2048;
  const s = createSurface(N, N);
  const p = new Painter(s);
  const bh = N / BAND_COUNT;
  for (let k = 0; k < BAND_COUNT; k++) drawBand(p, k, 0, k * bh, N, bh);
  return finalizeSurface(s, {
    normalStrength: 5,
    bevel: 2,
    aoRadius: 7,
    aoStrength: 2.6,
    roughBase: 0.74,
    roughGroove: 0.2,
    grooveDarken: 0.45,
    wrap: true,
    wear: { seed: 9, amount: 0.24, fade: 0.24 },
  });
}

/** Fully carved gable board (2048²) in tiers, sun and rooster at the top. */
export function buildGableTexture(outline) {
  const N = 2048;
  const s = createSurface(N, N);
  const p = new Painter(s);
  const Y = (v) => (1 - v) * N;
  p.rect(0, 0, N, N, PAL.black, 0.6);

  drawBand(p, BAND.scallop, 0, Y(0.075), N, Y(0) - Y(0.075));
  drawBand(p, BAND.rosette, 0, Y(0.15), N, Y(0.075) - Y(0.15));

  // main field: spiral panels split by a white cross
  const y0 = Y(0.56);
  const y1 = Y(0.15);
  p.rect(0, y0, N, y1 - y0, PAL.red, LV.field);
  const midY = (y0 + y1) / 2;
  const ph = y1 - y0;
  stipple(p, 0, y0, N, ph, PAL.red, 34);
  for (let j = 0; j < 4; j++) {
    for (let i = 0; i < 8; i++) {
      const cx = (N * (i + 0.5)) / 8;
      const cy = y0 + (ph * (j + 0.5)) / 4;
      const rad = ph * 0.085;
      sSpiral(p, cx, cy, rad * (j % 2 ? -0.95 : 0.95), rad, PAL.white, rad * 0.13);
    }
  }
  p.line((c) => {
    c.moveTo(N / 2, y0);
    c.lineTo(N / 2, y1);
    c.moveTo(0, midY);
    c.lineTo(N, midY);
  }, PAL.white, ph * 0.025);
  for (let i = 0; i < 9; i++) p.fill(lozenge((N * (i + 0.5)) / 9, midY, ph * 0.03, ph * 0.05), PAL.yellow);

  drawBand(p, BAND.lozenge, 0, Y(0.61), N, Y(0.56) - Y(0.61));

  // top: sun with the rooster above it
  sun(p, N / 2, Y(0.71), N * 0.085, 24);
  rooster(p, N / 2 - N * 0.075, Y(0.93), N * 0.15);
  for (const sx of [-1, 1]) {
    for (let k = 0; k < 4; k++) {
      const cx = N / 2 + sx * N * (0.16 + k * 0.08);
      p.fill(lozenge(cx, Y(0.66), N * 0.025, N * 0.035), k % 2 ? PAL.red : PAL.yellow);
    }
  }

  // frame following the roof outline
  if (outline?.length) {
    const path = (c) => {
      outline.forEach(([u, v], i) => (i ? c.lineTo(u * N, Y(v)) : c.moveTo(u * N, Y(v))));
    };
    p.line(path, PAL.black, 120, 0.7, 0);
    const inset = (c) => {
      outline.forEach(([u, v], i) => {
        const x = (u - 0.5) * 0.965 + 0.5;
        const vv = v * 0.975;
        if (i) c.lineTo(x * N, Y(vv));
        else c.moveTo(x * N, Y(vv));
      });
    };
    p.line(inset, PAL.yellow, 14, LV.line, 3);
  }

  return finalizeSurface(s, {
    normalStrength: 5,
    bevel: 2,
    aoRadius: 9,
    aoStrength: 2.6,
    roughBase: 0.74,
    roughGroove: 0.2,
    grooveDarken: 0.45,
    wear: { seed: 13, amount: 0.26, fade: 0.26 },
  });
}

import { createCanvas, toTexture, mixHex } from './canvas.js';
import { mulberry32 } from './noise.js';
import { COLORS, TEX } from '../params.js';

// ---------------------------------------------------------------------------
// Motif — semuanya menggambar di dalam kotak (x, y, w, h)
// ---------------------------------------------------------------------------

/** Pa'barre allo — matahari dengan sinar. */
function motifSunburst(ctx, x, y, w, h, fg, accent) {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const R = Math.min(w, h) * 0.34;
  const rays = 16;

  // sinar
  ctx.fillStyle = fg;
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * Math.PI * 2;
    const a2 = a + (Math.PI * 2) / rays / 2;
    const inner = R * 1.05;
    const outer = R * 1.75;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
    ctx.lineTo(cx + Math.cos(a2) * outer, cy + Math.sin(a2) * outer);
    ctx.lineTo(cx + Math.cos(a) * outer * 0.98, cy + Math.sin(a) * outer * 0.98);
    ctx.closePath();
    ctx.fill();
  }

  // cincin luar
  ctx.strokeStyle = fg;
  ctx.lineWidth = Math.max(2, w * 0.014);
  ctx.beginPath();
  ctx.arc(cx, cy, R * 1.05, 0, Math.PI * 2);
  ctx.stroke();

  // piringan
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(cx, cy, R * 0.86, 0, Math.PI * 2);
  ctx.fill();

  // cincin dalam
  ctx.strokeStyle = fg;
  ctx.lineWidth = Math.max(1.5, w * 0.01);
  ctx.beginPath();
  ctx.arc(cx, cy, R * 0.58, 0, Math.PI * 2);
  ctx.stroke();

  // pusat
  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.arc(cx, cy, R * 0.3, 0, Math.PI * 2);
  ctx.fill();

  // titik-titik di antara cincin
  ctx.fillStyle = fg;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * R * 0.72, cy + Math.sin(a) * R * 0.72, R * 0.06, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Pa'tedong — kepala kerbau distilisasi. */
function motifBuffalo(ctx, x, y, w, h, fg, accent) {
  const cx = x + w / 2;
  const cy = y + h * 0.56;
  const s = Math.min(w, h);

  // tanduk: dua kurva keluar lalu naik
  ctx.strokeStyle = fg;
  ctx.lineCap = 'round';
  ctx.lineWidth = s * 0.075;
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx + dir * s * 0.1, cy - s * 0.12);
    ctx.bezierCurveTo(
      cx + dir * s * 0.34, cy - s * 0.22,
      cx + dir * s * 0.44, cy - s * 0.42,
      cx + dir * s * 0.3, cy - s * 0.5,
    );
    ctx.stroke();
  }

  // kepala
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.15, cy - s * 0.14);
  ctx.lineTo(cx + s * 0.15, cy - s * 0.14);
  ctx.lineTo(cx + s * 0.2, cy + s * 0.1);
  ctx.quadraticCurveTo(cx, cy + s * 0.34, cx - s * 0.2, cy + s * 0.1);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = fg;
  ctx.lineWidth = s * 0.018;
  ctx.stroke();

  // mata
  ctx.fillStyle = fg;
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(cx + dir * s * 0.075, cy - s * 0.03, s * 0.03, s * 0.022, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // lubang hidung
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(cx + dir * s * 0.04, cy + s * 0.13, s * 0.014, s * 0.02, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // telinga
  ctx.fillStyle = fg;
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(cx + dir * s * 0.22, cy + s * 0.03, s * 0.06, s * 0.035, dir * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Pa'sussu — sulur / zig-zag berulang. */
function motifZigzag(ctx, x, y, w, h, fg, accent) {
  const rows = 5;
  const amp = h / rows / 2.4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let r = 0; r < rows; r++) {
    const cy = y + (r + 0.5) * (h / rows);
    const color = r % 2 === 0 ? fg : accent;
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(2, h * 0.022);

    ctx.beginPath();
    const segs = 7;
    for (let i = 0; i <= segs; i++) {
      const px = x + (i / segs) * w;
      const py = cy + (i % 2 === 0 ? -amp : amp);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // titik di tiap puncak
    ctx.fillStyle = color;
    for (let i = 0; i <= segs; i++) {
      const px = x + (i / segs) * w;
      const py = cy + (i % 2 === 0 ? -amp : amp);
      ctx.beginPath();
      ctx.arc(px, py, Math.max(1.4, h * 0.008), 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** Pa'kapu' baka — anyaman belah ketupat. */
function motifLattice(ctx, x, y, w, h, fg, accent) {
  const cols = 5;
  const rows = 5;
  const cw = w / cols;
  const ch = h / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cx = x + (c + 0.5) * cw;
      const cy = y + (r + 0.5) * ch;
      const rw = cw * 0.44;
      const rh = ch * 0.44;

      ctx.fillStyle = (r + c) % 2 === 0 ? accent : fg;
      ctx.beginPath();
      ctx.moveTo(cx, cy - rh);
      ctx.lineTo(cx + rw, cy);
      ctx.lineTo(cx, cy + rh);
      ctx.lineTo(cx - rw, cy);
      ctx.closePath();
      ctx.fill();

      // inti kecil
      ctx.fillStyle = (r + c) % 2 === 0 ? fg : accent;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.min(rw, rh) * 0.26, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** Pa'manuk — ayam distilisasi. */
function motifRooster(ctx, x, y, w, h, fg, accent) {
  const s = Math.min(w, h);
  const cx = x + w * 0.5;
  const cy = y + h * 0.55;

  // badan
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.ellipse(cx, cy, s * 0.22, s * 0.15, -0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = fg;
  ctx.lineWidth = s * 0.016;
  ctx.stroke();

  // leher + kepala
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.moveTo(cx + s * 0.1, cy - s * 0.05);
  ctx.quadraticCurveTo(cx + s * 0.2, cy - s * 0.24, cx + s * 0.16, cy - s * 0.3);
  ctx.quadraticCurveTo(cx + s * 0.04, cy - s * 0.22, cx + s * 0.02, cy - s * 0.06);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx + s * 0.17, cy - s * 0.31, s * 0.055, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // jengger
  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.moveTo(cx + s * 0.13, cy - s * 0.35);
  ctx.quadraticCurveTo(cx + s * 0.16, cy - s * 0.45, cx + s * 0.2, cy - s * 0.36);
  ctx.quadraticCurveTo(cx + s * 0.22, cy - s * 0.43, cx + s * 0.24, cy - s * 0.33);
  ctx.closePath();
  ctx.fill();

  // paruh
  ctx.beginPath();
  ctx.moveTo(cx + s * 0.22, cy - s * 0.31);
  ctx.lineTo(cx + s * 0.3, cy - s * 0.29);
  ctx.lineTo(cx + s * 0.22, cy - s * 0.27);
  ctx.closePath();
  ctx.fill();

  // ekor (3 bulu melengkung)
  ctx.strokeStyle = fg;
  ctx.lineWidth = s * 0.03;
  ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.2, cy - s * 0.02);
    ctx.quadraticCurveTo(
      cx - s * (0.36 + i * 0.05), cy - s * (0.1 + i * 0.05),
      cx - s * (0.34 + i * 0.04), cy - s * (0.26 + i * 0.06),
    );
    ctx.stroke();
  }

  // kaki
  ctx.lineWidth = s * 0.022;
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx + dir * s * 0.06, cy + s * 0.13);
    ctx.lineTo(cx + dir * s * 0.08, cy + s * 0.26);
    ctx.stroke();
  }
}

const MOTIFS = {
  sunburst: motifSunburst,
  buffalo: motifBuffalo,
  zigzag: motifZigzag,
  lattice: motifLattice,
  rooster: motifRooster,
};

// ---------------------------------------------------------------------------
// Generator panel
// ---------------------------------------------------------------------------

/**
 * Satu panel ukir: latar + bingkai ganda + motif.
 * @param {object} opts
 * @param {keyof typeof MOTIFS} opts.motif
 * @param {string} opts.bg      warna latar panel
 * @param {string} opts.fg      warna garis/motif utama
 * @param {string} opts.accent  warna aksen (isi motif)
 * @param {number} opts.size
 * @param {number} opts.seed
 */
export function makeCarvingPanel({
  motif = 'sunburst',
  bg = COLORS.red,
  fg = COLORS.white,
  accent = COLORS.yellow,
  size = TEX.carving.size,
  seed = 3,
  border = true,
} = {}) {
  const { canvas, ctx } = createCanvas(size, size);
  const rand = mulberry32(seed);

  // latar dengan sedikit variasi (kesan kayu dicat, bukan plastik)
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 900; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const a = 0.015 + rand() * 0.035;
    ctx.fillStyle = rand() > 0.5 ? `rgba(0,0,0,${a})` : `rgba(255,240,210,${a})`;
    ctx.fillRect(x, y, 1 + rand() * 3, 1 + rand() * 3);
  }

  // bingkai ganda
  if (border) {
    const pad = size * 0.055;
    const bw = size * 0.022;
    ctx.strokeStyle = fg;
    ctx.lineWidth = bw;
    ctx.strokeRect(pad, pad, size - pad * 2, size - pad * 2);

    ctx.strokeStyle = accent;
    ctx.lineWidth = bw * 0.55;
    const pad2 = pad + bw * 1.9;
    ctx.strokeRect(pad2, pad2, size - pad2 * 2, size - pad2 * 2);
  }

  // motif di area dalam
  const m = size * 0.17;
  const draw = MOTIFS[motif] || MOTIFS.sunburst;
  draw(ctx, m, m, size - m * 2, size - m * 2, fg, accent);

  // vignette halus supaya panel tidak flat
  const vig = ctx.createRadialGradient(size / 2, size / 2, size * 0.2, size / 2, size / 2, size * 0.72);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.28)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, size, size);

  return canvas;
}

/**
 * Set tekstur ukiran yang dipakai dinding.
 * Sengaja dibuat bervariasi (motif + palet) supaya deretan panel tidak monoton.
 */
export function createCarvingSet({ size = TEX.carving.size } = {}) {
  const panels = [
    // Panel utama muka depan: palet merah-putih-kuning (paling "berteriak")
    { key: 'sunburstRed', motif: 'sunburst', bg: COLORS.red, fg: COLORS.white, accent: COLORS.yellow },
    { key: 'buffaloRed', motif: 'buffalo', bg: COLORS.red, fg: COLORS.white, accent: COLORS.black },
    { key: 'roosterRed', motif: 'rooster', bg: COLORS.red, fg: COLORS.yellow, accent: COLORS.white },

    // Panel hitam: kontras kuat, sering dipakai berselang-seling
    { key: 'latticeBlack', motif: 'lattice', bg: COLORS.black, fg: COLORS.red, accent: COLORS.yellow },
    { key: 'sunburstBlack', motif: 'sunburst', bg: COLORS.black, fg: COLORS.yellow, accent: COLORS.red },
    { key: 'zigzagBlack', motif: 'zigzag', bg: COLORS.black, fg: COLORS.red, accent: COLORS.white },

    // Panel putih: memberi ritme terang
    { key: 'zigzagWhite', motif: 'zigzag', bg: COLORS.white, fg: COLORS.red, accent: COLORS.black },
    { key: 'latticeWhite', motif: 'lattice', bg: COLORS.white, fg: COLORS.black, accent: COLORS.red },

    // Panel samping: lebih tenang (dominan kayu + aksen)
    { key: 'latticeWood', motif: 'lattice', bg: COLORS.woodMid, fg: COLORS.black, accent: COLORS.yellow },
    { key: 'zigzagWood', motif: 'zigzag', bg: COLORS.woodMid, fg: COLORS.black, accent: COLORS.white },
    { key: 'sunburstYellow', motif: 'sunburst', bg: COLORS.yellow, fg: COLORS.black, accent: COLORS.red },
  ];

  const out = {};
  panels.forEach((p, i) => {
    const canvas = makeCarvingPanel({ ...p, size, seed: 101 + i * 17 });
    out[p.key] = toTexture(canvas, { repeat: [1, 1], anisotropy: TEX.anisotropy });
  });
  return out;
}

export { mixHex };

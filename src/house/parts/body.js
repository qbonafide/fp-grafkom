import * as THREE from 'three';
import { box, shadowed } from '../util.js';
import { PANEL, PANEL_ATLAS, BAND } from '../../textures/passura.js';

/**
 * Badan rumah: lantai + balok induk, dinding berlubang (pintu & jendela),
 * rangka dinding, kusen, daun pintu/jendela, gable, dan ruang dalam gelap.
 *
 * Tiap dinding dibangun di "ruang dinding" lokal:
 *   x = sepanjang dinding, y = tinggi dunia, z = arah keluar (0 = muka luar)
 * lalu grupnya diputar ke posisinya. Dengan begitu kusen, rangka, dan daun
 * jendela cukup ditulis sekali untuk keempat dinding.
 */

const WALLS = {
  // pos grup, rotasi Y, tanda pemetaan koordinat dinding a -> x lokal
  front: { rotY: 0, sgn: 1 },
  back: { rotY: Math.PI, sgn: -1 },
  right: { rotY: Math.PI / 2, sgn: -1 },
  left: { rotY: -Math.PI / 2, sgn: 1 },
};

function wallGroup(name, P) {
  const { halfLength: hl, halfWidth: hw } = P.derived;
  const g = new THREE.Group();
  g.name = `wall_${name}`;
  g.rotation.y = WALLS[name].rotY;
  if (name === 'front') g.position.set(0, 0, hl);
  if (name === 'back') g.position.set(0, 0, -hl);
  if (name === 'right') g.position.set(hw, 0, 0);
  if (name === 'left') g.position.set(-hw, 0, 0);
  return g;
}

/** Daftar bukaan per dinding dalam koordinat x lokal. */
function openingsFor(name, P) {
  const O = P.openings;
  const { floorY } = P.body;
  const sgn = WALLS[name].sgn;
  const list = [];
  const win = (a) => ({
    kind: 'window',
    x: a * sgn,
    w: O.window.width,
    y0: floorY + O.window.sill,
    y1: floorY + O.window.sill + O.window.height,
  });
  for (const a of O[name] ?? []) list.push(win(a));
  const stairSide = P.stair.side < 0 ? 'left' : 'right';
  if (name === stairSide) {
    list.push({
      kind: 'door',
      x: P.stair.landingZ * sgn,
      w: O.door.width,
      y0: floorY + O.door.sill,
      y1: floorY + O.door.sill + O.door.height,
    });
  }
  return list;
}

function rectHole(o) {
  const h = new THREE.Path();
  h.moveTo(o.x - o.w / 2, o.y0);
  h.lineTo(o.x + o.w / 2, o.y0);
  h.lineTo(o.x + o.w / 2, o.y1);
  h.lineTo(o.x - o.w / 2, o.y1);
  h.closePath();
  return h;
}

/** Baluster bubut kayu di tengah jendela (LatheGeometry dari profil). */
function balusterGeometry(height) {
  const prof = [
    [0.0, 0], [0.034, 0], [0.034, 0.05], [0.022, 0.08], [0.03, 0.16], [0.018, 0.26],
    [0.026, 0.38], [0.018, 0.5], [0.03, 0.62], [0.022, 0.74], [0.03, 0.84],
    [0.022, 0.92], [0.034, 0.95], [0.034, 1], [0, 1],
  ].map(([r, t]) => new THREE.Vector2(r, t * height));
  return new THREE.LatheGeometry(prof, 12);
}

/** Kusen + isi bukaan (baluster & daun jendela, atau daun pintu). */
function addOpeningTrim(g, o, P, mats) {
  const t = P.body.wallThickness;
  const fw = o.kind === 'door' ? 0.11 : 0.09; // lebar kusen
  const fd = t + 0.09; // kusen menonjol keluar & ke dalam
  const zc = -t / 2;
  const w = o.w;
  const h = o.y1 - o.y0;
  const yc = (o.y0 + o.y1) / 2;

  // kusen: atas & bawah lebih panjang (menumpang tiang kusen)
  const S = BAND.chevron;
  g.add(box(w + fw * 2 + 0.06, fw, fd, mats.frame, o.x, o.y1 + fw / 2, zc, S));
  g.add(box(w + fw * 2 + 0.06, fw, fd, mats.frame, o.x, o.y0 - fw / 2, zc, S));
  g.add(box(fw, h, fd, mats.frame, o.x - w / 2 - fw / 2, yc, zc, S));
  g.add(box(fw, h, fd, mats.frame, o.x + w / 2 + fw / 2, yc, zc, S));

  if (o.kind === 'window') {
    const bal = shadowed(new THREE.Mesh(balusterGeometry(h), mats.wood));
    bal.position.set(o.x, o.y0, zc);
    g.add(bal);

    // daun jendela papan, berengsel di sisi kanan, terbuka hampir rata ke dinding
    const pivot = new THREE.Group();
    pivot.position.set(o.x + w / 2 + fw, yc, 0.05);
    pivot.rotation.y = THREE.MathUtils.degToRad(166);
    const leaf = box(w, h + 0.04, 0.035, mats.door, -w / 2, 0, 0.02);
    pivot.add(leaf);
    g.add(pivot);
  } else {
    // daun pintu tebal, berengsel di muka dalam, terbuka ke dalam ±60°
    const pivot = new THREE.Group();
    pivot.position.set(o.x - w / 2, yc, -t);
    pivot.rotation.y = 1.05;
    pivot.add(box(w - 0.02, h - 0.02, 0.06, mats.door, w / 2, 0, -0.03));
    g.add(pivot);
  }
}

/** Interval x pada ketinggian y yang tertutup bukaan (untuk memotong palang). */
function blockedAt(openings, y, pad) {
  return openings.filter((o) => y > o.y0 - pad && y < o.y1 + pad).map((o) => [o.x - o.w / 2 - pad, o.x + o.w / 2 + pad]);
}

/** Balok horizontal sepanjang [a,b] dipotong di bukaan. */
function railSegments(a, b, blocked) {
  let segs = [[a, b]];
  for (const [c, d] of blocked) {
    segs = segs.flatMap(([s, e]) => {
      if (d <= s || c >= e) return [[s, e]];
      const out = [];
      if (c > s) out.push([s, c]);
      if (d < e) out.push([d, e]);
      return out;
    });
  }
  return segs.filter(([s, e]) => e - s > 0.12);
}

const EDGE = 0.17; // tiang sudut menutupi 17 cm ujung tiap dinding

/**
 * Rangka dinding di muka luar: ambang, kepala, palang, tiang antara.
 * Tiap jenis balok memakai pita ukir berbeda (hierarki seperti foto).
 * @returns {{cols:number[], rows:Array<[number,number]>}} grid sel panel
 */
function addFraming(g, len, openings, P, mats) {
  const { floorY } = P.body;
  const { wallTop } = P.derived;
  const O = P.openings;
  const depth = 0.08;
  const zc = 0.015; // menonjol ±5 cm dari muka luar
  const half = len / 2;

  // ambang bawah (pita titik) & kepala dinding (pita roset), menerus
  g.add(box(len, 0.16, depth, mats.frame, 0, floorY + 0.08, zc, BAND.dots));
  g.add(box(len + 0.02, 0.2, depth + 0.04, mats.frame, 0, wallTop - 0.04, zc + 0.02, BAND.rosette));

  // palang di bawah & di atas jendela (pita pa'sussu'), dipotong di bukaan
  const yLow = floorY + O.window.sill - 0.05;
  const yHigh = floorY + O.window.sill + O.window.height + 0.05;
  for (const y of [yLow, yHigh]) {
    for (const [s, e] of railSegments(-half + 0.1, half - 0.1, blockedAt(openings, y, 0.06))) {
      g.add(box(e - s, 0.1, depth, mats.frame, (s + e) / 2, y, zc, BAND.sussu));
    }
  }

  // tiang antara (pita belah ketupat): dibagi rata, dilewati bila dekat bukaan
  const n = Math.ceil(len / O.framing);
  const cols = [-half + EDGE];
  for (let i = 1; i < n; i++) {
    const x = -half + (len * i) / n;
    const near = openings.some((o) => Math.abs(x - o.x) < o.w / 2 + 0.2);
    if (near) continue;
    g.add(box(0.1, wallTop - floorY - 0.2, depth, mats.frame, x, (floorY + wallTop) / 2 - 0.02, zc, BAND.lozenge));
    cols.push(x);
  }
  cols.push(half - EDGE);
  const rows = [
    [floorY + 0.16, yLow - 0.05],
    [yLow + 0.05, yHigh - 0.05],
    [yHigh + 0.05, wallTop - 0.14],
  ];
  return { cols, rows };
}

// Motif per baris dinding (bawah, tengah, atas): satu keluarga motif per baris,
// berselang-seling antar kolom -> tersusun, bukan acak.
const ROW_MOTIFS = {
  front: [[PANEL.lattice, PANEL.geometric], [PANEL.spirals], [PANEL.tedong, PANEL.sun]],
  back: [[PANEL.geometric], [PANEL.spirals, PANEL.lattice], [PANEL.tedong]],
  left: [[PANEL.lattice, PANEL.geometric], [PANEL.spirals], [PANEL.tedong, PANEL.sun]],
  right: [[PANEL.geometric, PANEL.lattice], [PANEL.spirals], [PANEL.sun, PANEL.tedong]],
};

/** UV satu panel ke sel atlas; panel tegak diputar 90° agar motif tidak gepeng. */
function panelGeometry(w, h, cell, rotate) {
  const geo = new THREE.PlaneGeometry(w, h);
  const N = PANEL_ATLAS.size;
  const ch = Math.floor(N / PANEL_ATLAS.rows) / N;
  const c = cell % PANEL_ATLAS.cols;
  const r = Math.floor(cell / PANEL_ATLAS.cols);
  const inset = 3 / N;
  const u0 = c / PANEL_ATLAS.cols + inset;
  const u1 = (c + 1) / PANEL_ATLAS.cols - inset;
  const vTop = 1 - r * ch - inset;
  const vBot = 1 - (r + 1) * ch + inset;
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    const a = uv.getX(i);
    const b = uv.getY(i);
    if (rotate) uv.setXY(i, u0 + b * (u1 - u0), vBot + (1 - a) * (vTop - vBot));
    else uv.setXY(i, u0 + a * (u1 - u0), vBot + b * (vTop - vBot));
  }
  return geo;
}

/** Kurangi persegi bukaan (+kusen) dari sebuah sel -> potongan sisa. */
function subtractOpenings(rect, openings) {
  let pieces = [rect];
  for (const o of openings) {
    const fw = 0.12;
    const ox0 = o.x - o.w / 2 - fw;
    const ox1 = o.x + o.w / 2 + fw;
    const oy0 = o.y0 - fw;
    const oy1 = o.y1 + fw;
    pieces = pieces.flatMap((p) => {
      if (ox1 <= p.x0 || ox0 >= p.x1 || oy1 <= p.y0 || oy0 >= p.y1) return [p];
      const out = [];
      if (ox0 > p.x0) out.push({ x0: p.x0, x1: ox0, y0: p.y0, y1: p.y1 });
      if (ox1 < p.x1) out.push({ x0: ox1, x1: p.x1, y0: p.y0, y1: p.y1 });
      const mx0 = Math.max(p.x0, ox0);
      const mx1 = Math.min(p.x1, ox1);
      if (oy0 > p.y0) out.push({ x0: mx0, x1: mx1, y0: p.y0, y1: oy0 });
      if (oy1 < p.y1) out.push({ x0: mx0, x1: mx1, y0: oy1, y1: p.y1 });
      return out;
    });
  }
  return pieces.filter((p) => p.x1 - p.x0 > 0.14 && p.y1 - p.y0 > 0.14);
}

/** Panel ukir di setiap sel rangka (sedikit di depan muka dinding). */
function addPanels(g, name, grid, openings, mats) {
  const motifs = ROW_MOTIFS[name];
  grid.rows.forEach(([y0, y1], ri) => {
    for (let ci = 0; ci < grid.cols.length - 1; ci++) {
      const cell = { x0: grid.cols[ci] + (ci === 0 ? 0 : 0.05), x1: grid.cols[ci + 1] - (ci === grid.cols.length - 2 ? 0 : 0.05), y0, y1 };
      for (const p of subtractOpenings(cell, openings)) {
        const w = p.x1 - p.x0;
        const h = p.y1 - p.y0;
        const aspect = w / h;
        let motif = motifs[ri][ci % motifs[ri].length];
        let rotate = false;
        if (aspect < 0.8) {
          motif = PANEL.chain;
          rotate = true;
        } else if (aspect < 1.1 && motif !== PANEL.sun) {
          motif = PANEL.geometric;
        }
        const m = new THREE.Mesh(panelGeometry(w, h, motif, rotate), mats.panel);
        m.position.set((p.x0 + p.x1) / 2, (p.y0 + p.y1) / 2, 0.004);
        m.receiveShadow = true;
        g.add(m);
      }
    }
  });
}

/**
 * Pita frieze di dinding samping, dari atas kepala dinding sampai sisi bawah
 * atap. U dihitung kumulatif terhadap tinggi lokal sehingga roset tidak gepeng
 * meskipun tinggi pita berubah sepanjang rumah.
 */
function addFrieze(g, name, len, P, mats, underside) {
  const { halfWidth: hw, wallTop } = P.derived;
  const t = P.body.wallThickness;
  const sgn = WALLS[name].sgn;
  const xw = (name === 'left' ? -1 : 1) * (hw - t / 2);
  const half = len / 2 - EDGE;
  const yb = wallTop + 0.065;
  const segs = 80;
  const pos = [];
  const uv1 = [];
  const idx = [];
  let acc = 0;
  let prevX = -half;
  for (let i = 0; i <= segs; i++) {
    const lx = -half + (2 * half * i) / segs;
    const top = (underside(xw, lx * sgn, P.body.floorY) ?? wallTop) - 0.02;
    const yt = Math.max(top, yb + 0.02);
    const hh = yt - yb;
    acc += (lx - prevX) / (8 * Math.max(hh, 0.08));
    prevX = lx;
    pos.push(lx, yb, 0.004, lx, yt, 0.004);
    const k = BAND.rosette;
    const vb = 1 - (k + 1) / 8 + 0.05 / 8;
    const vt = 1 - (k + 1) / 8 + 0.95 / 8;
    uv1.push(acc, vb, acc, vt);
    if (i > 0) {
      const a = (i - 1) * 2;
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv1, 2));
  geo.setAttribute('uv1', new THREE.Float32BufferAttribute(uv1, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mats.frame);
  m.receiveShadow = true;
  g.add(m);
}

export function createBody(P, mats, underside) {
  const g = new THREE.Group();
  g.name = 'body';
  const { halfLength: hl, halfWidth: hw, wallTop, floorBottom, floorHalfWidth, floorHalfLength } = P.derived;
  const { floorY, wallThickness: t } = P.body;
  const overlap = 0.03; // tanam sedikit ke atap

  // ---------------- Lantai + balok induk ----------------
  g.add(box(floorHalfWidth * 2, floorY - floorBottom, floorHalfLength * 2, mats.floor, 0, (floorY + floorBottom) / 2, 0));
  const SB = P.floorBeams.sill;
  for (const sx of [-1, 1]) {
    g.add(
      box(SB.width, SB.height, (floorHalfLength + SB.projection) * 2, mats.beam,
        sx * (floorHalfWidth - SB.width / 2 + 0.05), floorBottom + SB.height / 2 - 0.06, 0),
    );
  }
  const CB = P.floorBeams.cross;
  for (const sz of [-1, 1]) {
    g.add(
      box((floorHalfWidth + CB.projection) * 2, CB.height, CB.width, mats.beam,
        0, floorBottom + CB.height / 2 - 0.1, sz * (floorHalfLength - CB.width / 2)),
    );
  }

  // ---------------- Dinding ----------------
  for (const name of ['left', 'right', 'front', 'back']) {
    const wg = wallGroup(name, P);
    const openings = openingsFor(name, P);
    const isSide = name === 'left' || name === 'right';
    const len = isSide ? hl * 2 : (hw - t) * 2;
    const half = len / 2;

    const shape = new THREE.Shape();
    if (isSide) {
      // atas mengikuti sisi bawah atap
      const sgn = WALLS[name].sgn;
      const xw = (name === 'left' ? -1 : 1) * (hw - t / 2);
      shape.moveTo(-half, floorY);
      shape.lineTo(half, floorY);
      const samples = 60;
      for (let i = samples; i >= 0; i--) {
        const lx = -half + (len * i) / samples;
        const y = underside(xw, lx * sgn, floorY) ?? wallTop;
        shape.lineTo(lx, y + overlap);
      }
    } else {
      shape.moveTo(-half, floorY);
      shape.lineTo(half, floorY);
      shape.lineTo(half, wallTop);
      shape.lineTo(-half, wallTop);
    }
    shape.closePath();
    for (const o of openings) shape.holes.push(rectHole(o));

    const geo = new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false });
    geo.translate(0, 0, -t); // muka luar di z = 0
    const wall = shadowed(new THREE.Mesh(geo, mats.wall));
    wall.name = `wall_${name}`;
    wg.add(wall);

    for (const o of openings) addOpeningTrim(wg, o, P, mats);
    const grid = addFraming(wg, isSide ? len : len + t * 2, openings, P, mats);
    addPanels(wg, name, grid, openings, mats);
    if (isSide) addFrieze(wg, name, len, P, mats, underside);
    g.add(wg);
  }

  // Tiang sudut menutup pertemuan dinding
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      g.add(box(0.22, wallTop - floorY + 0.12, 0.22, mats.frame, sx * (hw - 0.06), (floorY + wallTop) / 2 + 0.04, sz * (hl - 0.06), BAND.triangles));
    }
  }

  // ---------------- Gable ----------------
  for (const sign of [-1, 1]) {
    const zFace = sign > 0 ? hl - t : -hl;
    const zProbe = sign * (hl - t / 2);
    const inner = hw - t;
    const shape = new THREE.Shape();
    shape.moveTo(-inner, wallTop);
    const n = 48;
    const top = [];
    for (let i = 0; i <= n; i++) {
      const x = -inner + (2 * inner * i) / n;
      const y = Math.max((underside(x, zProbe, floorY) ?? wallTop) + overlap, wallTop);
      shape.lineTo(x, y);
      top.push([x, y]);
    }
    shape.lineTo(inner, wallTop);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false });
    // UV ternormalisasi ke kotak gable -> satu tekstur papan ukir utuh
    const gh = Math.max(...top.map((p) => p[1])) - wallTop;
    const uvA = geo.attributes.uv;
    const pA = geo.attributes.position;
    for (let i = 0; i < uvA.count; i++) uvA.setXY(i, (pA.getX(i) + inner) / (2 * inner), (pA.getY(i) - wallTop) / gh);
    const outline = top.map(([x, y]) => [(x + inner) / (2 * inner), (y - wallTop) / gh]);
    const gable = shadowed(new THREE.Mesh(geo, mats.gableFor(outline)));
    gable.position.z = zFace;
    gable.name = sign > 0 ? 'gableFront' : 'gableBack';
    g.add(gable);
  }

  // ---------------- Ruang dalam gelap ----------------
  const ih = wallTop - floorY - 0.02;
  const inner = new THREE.Mesh(new THREE.BoxGeometry((hw - t) * 2 - 0.02, ih, (hl - t) * 2 - 0.02), mats.interior);
  inner.position.set(0, floorY + ih / 2 + 0.005, 0);
  inner.name = 'interior';
  g.add(inner);

  return g;
}

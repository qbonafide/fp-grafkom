import * as THREE from 'three';
import { box, shadowed } from '../util.js';
import { PANEL, PANEL_ATLAS, BAND } from '../../textures/passura.js';

/**
 * House body: floor, walls with openings, wall framing, carved panels, gables,
 * dark interior. Each wall is built in local wall space (x along the wall,
 * z outward) and then rotated into place.
 */

export const WALLS = {
  front: { rotY: 0, sgn: 1 },
  back: { rotY: Math.PI, sgn: -1 },
  right: { rotY: Math.PI / 2, sgn: -1 },
  left: { rotY: -Math.PI / 2, sgn: 1 },
};

export function wallGroup(name, P) {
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

/** Openings per wall in local x. */
export function openingsFor(name, P) {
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
  if (P.stair.enabled !== false && name === stairSide) {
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

/** Turned wooden baluster in the window. */
function balusterGeometry(height) {
  const prof = [
    [0.0, 0], [0.034, 0], [0.034, 0.05], [0.022, 0.08], [0.03, 0.16], [0.018, 0.26],
    [0.026, 0.38], [0.018, 0.5], [0.03, 0.62], [0.022, 0.74], [0.03, 0.84],
    [0.022, 0.92], [0.034, 0.95], [0.034, 1], [0, 1],
  ].map(([r, t]) => new THREE.Vector2(r, t * height));
  return new THREE.LatheGeometry(prof, 12);
}

/** Frame plus baluster/shutter (window) or door leaf. */
function addOpeningTrim(g, o, P, mats) {
  const t = P.body.wallThickness;
  const fw = o.kind === 'door' ? 0.11 : 0.09;
  const fd = t + 0.09;
  const zc = -t / 2;
  const w = o.w;
  const h = o.y1 - o.y0;
  const yc = (o.y0 + o.y1) / 2;

  const S = BAND.chevron;
  g.add(box(w + fw * 2 + 0.06, fw, fd, mats.frame, o.x, o.y1 + fw / 2, zc, S));
  g.add(box(w + fw * 2 + 0.06, fw, fd, mats.frame, o.x, o.y0 - fw / 2, zc, S));
  g.add(box(fw, h, fd, mats.frame, o.x - w / 2 - fw / 2, yc, zc, S));
  g.add(box(fw, h, fd, mats.frame, o.x + w / 2 + fw / 2, yc, zc, S));

  if (o.kind === 'window') {
    const bal = shadowed(new THREE.Mesh(balusterGeometry(h), mats.wood));
    bal.position.set(o.x, o.y0, zc);
    g.add(bal);

    // shutter hinged on the right, opened flat against the wall
    const pivot = new THREE.Group();
    pivot.position.set(o.x + w / 2 + fw, yc, 0.05);
    pivot.rotation.y = THREE.MathUtils.degToRad(166);
    const leaf = box(w, h + 0.04, 0.035, mats.door, -w / 2, 0, 0.02);
    pivot.add(leaf);
    g.add(pivot);
  } else {
    // door opens inward; kept out of the merge so it can swing (village/interiors.js)
    const pivot = new THREE.Group();
    pivot.name = 'doorPivot';
    pivot.position.set(o.x - w / 2, yc, -t);
    pivot.add(box(w - 0.02, h - 0.02, 0.06, mats.door, w / 2, 0, -0.03));
    for (const z of [0.008, -0.068]) {
      for (const k of [-0.36, 0, 0.36]) pivot.add(box(w - 0.1, 0.09, 0.02, mats.door, w / 2, k * h, z));
      pivot.add(box(0.035, 0.16, 0.04, mats.door, w - 0.11, -0.14, z * 1.3 + 0.008));
    }
    if (!P.low) for (const part of pivot.children) part.userData.noMerge = true;
    g.add(pivot);
  }
}

/** x ranges blocked by openings at height y. */
function blockedAt(openings, y, pad) {
  return openings.filter((o) => y > o.y0 - pad && y < o.y1 + pad).map((o) => [o.x - o.w / 2 - pad, o.x + o.w / 2 + pad]);
}

/** Horizontal beam [a, b] cut at the openings. */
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

const EDGE = 0.17; // corner posts cover the wall ends

/** Outer wall framing; each beam type uses its own carved band. Returns the panel grid. */
function addFraming(g, len, openings, P, mats) {
  const { floorY } = P.body;
  const { wallTop } = P.derived;
  const O = P.openings;
  const depth = 0.08;
  const zc = 0.015;
  const half = len / 2;

  g.add(box(len, 0.16, depth, mats.frame, 0, floorY + 0.08, zc, BAND.dots));
  g.add(box(len + 0.02, 0.2, depth + 0.04, mats.frame, 0, wallTop - 0.04, zc + 0.02, BAND.rosette));

  const yLow = floorY + O.window.sill - 0.05;
  const yHigh = floorY + O.window.sill + O.window.height + 0.05;
  for (const y of [yLow, yHigh]) {
    for (const [s, e] of railSegments(-half + 0.1, half - 0.1, blockedAt(openings, y, 0.06))) {
      g.add(box(e - s, 0.1, depth, mats.frame, (s + e) / 2, y, zc, BAND.sussu));
    }
  }

  // studs, skipped near openings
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

// Motif family per wall row (bottom, middle, top)
const ROW_MOTIFS = {
  front: [[PANEL.lattice, PANEL.geometric], [PANEL.spirals], [PANEL.tedong, PANEL.sun]],
  back: [[PANEL.geometric], [PANEL.spirals, PANEL.lattice], [PANEL.tedong]],
  left: [[PANEL.lattice, PANEL.geometric], [PANEL.spirals], [PANEL.tedong, PANEL.sun]],
  right: [[PANEL.geometric, PANEL.lattice], [PANEL.spirals], [PANEL.sun, PANEL.tedong]],
};

/** Map a panel to an atlas cell; tall panels are rotated 90°. */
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

/** Subtract openings (+frames) from a cell. */
export function subtractOpenings(rect, openings) {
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

// Other houses reuse another wall's motif rows (variant)
const WALL_ORDER = ['front', 'left', 'back', 'right'];

function addPanels(g, name, grid, openings, mats, P) {
  const shift = ((P.variant ?? 0) % 4 + 4) % 4;
  const motifs = ROW_MOTIFS[WALL_ORDER[(WALL_ORDER.indexOf(name) + shift) % 4]];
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

/** Carved frieze band between wall top and roof underside. */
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
  const overlap = 0.03; // sink slightly into the roof

  // --- Floor + main beams ---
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

  // --- Walls ---
  for (const name of ['left', 'right', 'front', 'back']) {
    const wg = wallGroup(name, P);
    const openings = openingsFor(name, P);
    const isSide = name === 'left' || name === 'right';
    const len = isSide ? hl * 2 : (hw - t) * 2;
    const half = len / 2;

    const shape = new THREE.Shape();
    if (isSide) {
      // top follows the roof underside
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
    geo.translate(0, 0, -t); // outer face at z = 0
    const wall = shadowed(new THREE.Mesh(geo, mats.wall));
    wall.name = `wall_${name}`;
    wg.add(wall);

    for (const o of openings) addOpeningTrim(wg, o, P, mats);
    const grid = addFraming(wg, isSide ? len : len + t * 2, openings, P, mats);
    addPanels(wg, name, grid, openings, mats, P);
    if (isSide) addFrieze(wg, name, len, P, mats, underside);
    g.add(wg);
  }

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      g.add(box(0.22, wallTop - floorY + 0.12, 0.22, mats.frame, sx * (hw - 0.06), (floorY + wallTop) / 2 + 0.04, sz * (hl - 0.06), BAND.triangles));
    }
  }

  // --- Gables ---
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
    // normalized UVs: one carved board texture per gable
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

  // --- Dark interior ---
  const ih = wallTop - floorY - 0.02;
  const inner = new THREE.Mesh(new THREE.BoxGeometry((hw - t) * 2 - 0.02, ih, (hl - t) * 2 - 0.02), mats.interior);
  inner.position.set(0, floorY + ih / 2 + 0.005, 0);
  inner.name = 'interior';
  inner.userData.noMerge = !P.low; // swapped for the furnished interior up close
  g.add(inner);

  return g;
}

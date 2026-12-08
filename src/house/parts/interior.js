import * as THREE from 'three';
import { box, column, beamBetween, shadowed, linspace } from '../util.js';
import { WALLS, wallGroup, openingsFor, subtractOpenings } from './body.js';
import { interiorLayout, FLOOR_BOARD } from '../interiorPlan.js';
import { getInteriorMaterials } from '../interiorMaterials.js';
import { mergeStaticMeshes } from '../../geometry/merge.js';
import { mulberry32 } from '../../textures/noise.js';

/**
 * House interior: boarded walls, open roof frame with a woven bamboo lining,
 * a bedroom (red quilt, rug, plant shelf) and a main room (bench, table, ...).
 */

const mesh = (geo, mat, x = 0, y = 0, z = 0) => {
  const m = shadowed(new THREE.Mesh(geo, mat));
  m.position.set(x, y, z);
  return m;
};

/** Grid surface from fn(u, v) -> [x, y, z], with u, v in 0..1. */
function gridGeometry(nu, nv, fn, uvScale = [1, 1]) {
  const pos = [];
  const uv = [];
  const idx = [];
  for (let j = 0; j <= nv; j++) {
    for (let i = 0; i <= nu; i++) {
      const u = i / nu;
      const v = j / nv;
      pos.push(...fn(u, v));
      uv.push(u * uvScale[0], v * uvScale[1]);
      if (i < nu && j < nv) {
        const a = j * (nu + 1) + i;
        const b = a + nu + 1;
        idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Make a surface face the given direction, judged at one vertex. */
function flipToward(geo, dir, vertex = 0) {
  const n = geo.attributes.normal;
  const dot = n.getX(vertex) * dir[0] + n.getY(vertex) * dir[1] + n.getZ(vertex) * dir[2];
  if (dot >= 0) return geo;
  const ix = geo.index.array;
  for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]];
  geo.computeVertexNormals();
  return geo;
}

const lathe = (pts, seg = 20) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);

// --- Shell: floor, walls, gables, roof ---

function addFloor(g, L, P, M) {
  const { halfLength: hl, halfWidth: hw } = P.derived;
  const t = P.body.wallThickness;
  const len = (hl - t) * 2;
  const n = 20;
  const w = ((hw - t) * 2) / n;
  for (let i = 0; i < n; i++) {
    // two boards per row with staggered joints
    const joint = -len / 2 + len * (i % 2 ? 0.38 : 0.62);
    for (const [a, b] of [[-len / 2, joint], [joint, len / 2]]) {
      g.add(box(w - 0.006, FLOOR_BOARD, b - a - 0.006, M.floor, -(hw - t) + w * (i + 0.5), L.floor - FLOOR_BOARD / 2, (a + b) / 2));
    }
  }
}

function addWalls(g, P, M, underside) {
  const { halfLength: hl, halfWidth: hw, wallTop } = P.derived;
  const { floorY, wallThickness: t } = P.body;
  const O = P.openings.window;
  const yLow = floorY + O.sill - 0.16;
  const yHigh = floorY + O.sill + O.height + 0.17;
  const beams = [floorY + 0.09, yLow, yHigh, wallTop - 0.02];
  const beamH = 0.13;

  for (const name of Object.keys(WALLS)) {
    const wg = wallGroup(name, P);
    const openings = openingsFor(name, P);
    const isSide = name === 'left' || name === 'right';
    const half = (isSide ? hl : hw) - t;
    const sgn = WALLS[name].sgn;
    const xIn = (name === 'left' ? -1 : 1) * (hw - t - 0.03);

    // boards, alternating raised and recessed
    const n = Math.round((half * 2) / 0.4);
    const w = (half * 2) / n;
    for (let r = 0; r < 3; r++) {
      for (let i = 0; i < n; i++) {
        const x0 = -half + i * w;
        const raised = (i + r) % 2 === 0;
        const d = raised ? 0.04 : 0.022;
        for (const p of subtractOpenings({ x0, x1: x0 + w, y0: beams[r], y1: beams[r + 1] }, openings)) {
          wg.add(box(p.x1 - p.x0 - 0.008, p.y1 - p.y0, d, raised ? M.plank : M.floor, (p.x0 + p.x1) / 2, (p.y0 + p.y1) / 2, -t - d / 2));
        }
      }
    }

    // side walls: close the sliver between the wall plate and the roof
    if (isSide) {
      const strip = gridGeometry(40, 1, (u, v) => {
        const lx = -half + 2 * half * u;
        const top = Math.max(wallTop, underside(xIn, lx * sgn, floorY) ?? wallTop);
        return [lx, wallTop + (top - wallTop) * v, -t - 0.012];
      }, [half * 2, 0.4]);
      wg.add(mesh(flipToward(strip, [0, 0, -1], 20), M.beam));
    }

    // heavy dark beams, cut at the openings
    for (const y of beams) {
      const blocked = openings
        .filter((o) => y + beamH / 2 > o.y0 - 0.11 && y - beamH / 2 < o.y1 + 0.11)
        .map((o) => [o.x - o.w / 2 - 0.12, o.x + o.w / 2 + 0.12])
        .sort((a, b) => a[0] - b[0]);
      let a = -half;
      for (const [c, d] of [...blocked, [half, half]]) {
        if (c - a > 0.1) wg.add(box(c - a, beamH, 0.06, M.beam, (a + c) / 2, y, -t - 0.03));
        a = d;
      }
    }
    g.add(wg);
  }

  const cx = hw - t - 0.05;
  const cz = hl - t - 0.05;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(column(0.13, floorY, wallTop + 0.05, M.beam, sx * cx, sz * cz));
}

/** Vertical boards closing the triangle above the end walls. */
function addGables(g, P, M, underside) {
  const { halfLength: hl, halfWidth: hw, wallTop } = P.derived;
  const { floorY, wallThickness: t } = P.body;
  const inner = hw - t;
  const n = 14;
  const w = (inner * 2) / n;
  for (const s of [-1, 1]) {
    const z = s * (hl - t);
    const top = (x) => Math.max(wallTop + 0.01, underside(x, z - s * 0.03, floorY) ?? wallTop);
    for (let i = 0; i < n; i++) {
      const x0 = -inner + i * w;
      const x1 = x0 + w;
      const geo = gridGeometry(2, 1, (u, v) => {
        const x = x0 + (x1 - x0) * u;
        return [x, wallTop + (top(x) - wallTop) * v, z - s * 0.02];
      });
      // vertical wood grain in meters, shifted per board
      const pos = geo.attributes.position;
      const uv = geo.attributes.uv;
      for (let k = 0; k < uv.count; k++) uv.setXY(k, pos.getY(k) + i * 0.37, pos.getX(k));
      const tone = 0.82 + ((i * 7) % 5) * 0.07;
      geo.setAttribute('color', new THREE.Float32BufferAttribute(new Array(pos.count * 3).fill(tone), 3));
      g.add(mesh(flipToward(geo, [0, 0, -s], 1), i % 2 ? M.plank : M.floor));
    }
    // horizontal batten, as wide as the roof allows
    const y = wallTop + 1.15;
    let half = inner;
    while (half > 0.2 && (underside(half, z - s * 0.06, floorY) ?? 0) < y + 0.12) half -= 0.05;
    g.add(box(half * 2, 0.12, 0.07, M.beam, 0, y, z - s * 0.055));
  }
}

function addRoofFrame(g, P, M, underside) {
  const { halfLength: hl, halfWidth: hw, wallTop } = P.derived;
  const t = P.body.wallThickness;
  const ex = hw - t;
  const ez = hl - t;
  const under = (x, z) => underside(x, z, P.body.floorY) ?? wallTop;

  // woven bamboo lining following the roof underside
  const lining = gridGeometry(36, 30, (u, v) => {
    const x = -ex + 2 * ex * u;
    const z = -ez + 2 * ez * v;
    return [x, under(x, z) - 0.03, z];
  }, [ex * 2.6, ez * 2]);
  g.add(mesh(flipToward(lining, [0, -1, 0], 5), M.ceiling));

  // rafters follow the curved cross-section
  const xs = linspace(-ex + 0.04, ex - 0.04, 11);
  for (const z of linspace(-ez + 0.1, ez - 0.1, 11)) {
    for (let i = 0; i < xs.length - 1; i++) {
      g.add(beamBetween([xs[i], under(xs[i], z) - 0.09, z], [xs[i + 1], under(xs[i + 1], z) - 0.09, z], 0.06, 0.08, M.beam, 0.02));
    }
  }
  // purlins run along the house
  const zs = linspace(-ez + 0.02, ez - 0.02, 7);
  for (const ax of [0.35, 0.85, 1.35, 1.85, 2.35]) {
    for (const x of [-ax, ax]) {
      for (let i = 0; i < zs.length - 1; i++) {
        g.add(beamBetween([x, under(x, zs[i]) - 0.055, zs[i]], [x, under(x, zs[i + 1]) - 0.055, zs[i + 1]], 0.045, 0.035, M.furniture, 0.01));
      }
    }
  }

  // trusses: tie beam plus slanted struts up to the ridge
  for (const z of [-2.8, -1.05, 0.7, 2.45]) {
    g.add(box(ex * 2, 0.16, 0.13, M.beam, 0, wallTop + 0.08, z));
    const top = under(0, z) - 0.2;
    for (const s of [-1, 1]) g.add(beamBetween([s * 1.75, wallTop + 0.14, z], [s * 0.08, top, z], 0.08, 0.1, M.beam));
    g.add(box(1.7, 0.09, 0.07, M.beam, 0, wallTop + 0.14 + (top - wallTop) * 0.5, z));
  }
}

// --- Bedroom ---

function addPartition(g, L, P, M) {
  const { z, halfOpening: ho, height, thickness } = L.partition;
  const y0 = L.floor;
  const n = 6;
  const w = (L.ix - ho) / n;
  for (const s of [-1, 1]) {
    for (let i = 0; i < n; i++) {
      g.add(box(w - 0.008, height, 0.035, i % 2 ? M.plank : M.floor, s * (ho + w * (i + 0.5)), y0 + height / 2, z));
    }
    g.add(box(L.ix - ho, 0.07, thickness + 0.03, M.beam, (s * (ho + L.ix)) / 2, y0 + height, z));
    for (const x of [ho, (ho + L.ix) / 2, L.ix - 0.04]) g.add(column(0.1, y0, P.derived.wallTop, M.beam, s * x, z));
  }
}

/**
 * Quilt draped over the mattress: flat on top, hanging down on three sides.
 * Origin at the pillow end, extending toward -z.
 */
function quiltGeometry(w, l, top, hang) {
  const half = w / 2;
  return gridGeometry(90, 80, (u, v) => {
    const s = (u * 2 - 1) * (half + hang); // across
    const q = v * (l + hang); // from the pillows to the foot
    const overX = Math.max(0, Math.abs(s) - half);
    const overZ = Math.max(0, q - l);
    const over = Math.max(overX, overZ);
    const soft = Math.min(1, over / 0.08);
    const fold = Math.sin(q * 13 + s * 2) * 0.5 + Math.sin(s * 11 - q * 3) * 0.5;
    const flare = 0.03 + over * 0.45 + fold * 0.022 * soft;
    const x = overX > 0 ? Math.sign(s) * (half + Math.min(overX, flare)) : s;
    const z = overZ > 0 ? -(l + Math.min(overZ, flare)) : -q;

    const wrinkle =
      Math.pow(Math.abs(Math.sin(s * 5.1 + Math.sin(q * 3.3) * 1.6)), 6) * 0.018 +
      Math.pow(Math.abs(Math.sin(q * 6.3 + Math.sin(s * 4.1) * 1.3 + 0.8)), 8) * 0.016 +
      Math.sin(s * 17 + q * 9) * 0.003;
    // stitched arcs, as in the reference photo
    let seam = 0;
    for (const c of [-0.45, 0.45]) {
      const d = Math.abs(Math.hypot(s - c, q - 0.75) - 0.42);
      seam = Math.max(seam, Math.exp(-(d * d) / 0.0006));
    }
    const y = top + 0.035 + wrinkle - seam * 0.014 - Math.max(0, over - 0.01) * 0.85;
    return [x, Math.max(0.018, y), z];
  });
}

function addPillow(g, mat, [w, h, d], [x, y, z], rx = 0, ry = 0) {
  for (const sgn of [1, -1]) {
    const geo = gridGeometry(20, 16, (u, v) => {
      const a = u * 2 - 1;
      const b = v * 2 - 1;
      const puff = Math.pow(Math.max(0, (1 - a ** 4) * (1 - b ** 4)), 0.55);
      return [
        (a * w * (1 - 0.07 * (1 - b * b))) / 2,
        (sgn * h * puff * (1 + 0.06 * Math.sin(a * 7 + b * 4))) / 2,
        (b * d * (1 - 0.1 * (1 - a * a))) / 2,
      ];
    });
    // judged at the center: normals along the rim are steep
    const m = mesh(flipToward(geo, [0, sgn, 0], 8 * 21 + 10), mat, x, y, z);
    m.rotation.set(rx, ry, 0);
    g.add(m);
  }
}

/** Thin floor covering; uv = texture repeats across its width and depth. */
function floorSheet(w, d, mat, x, y, z, rot = 0, uv = [1, 1]) {
  const geo = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2);
  const a = geo.attributes.uv;
  for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * uv[0], a.getY(i) * uv[1]);
  const m = new THREE.Mesh(geo, mat);
  m.receiveShadow = true;
  m.position.set(x, y, z);
  m.rotation.y = rot;
  return m;
}

/** Fringe threads along both x ends of a w x d rug. */
function fringeGeometry(w, d, len, seed) {
  const rnd = mulberry32(seed);
  const pos = [];
  const nrm = [];
  const idx = [];
  for (const s of [-1, 1]) {
    for (let z = -d / 2; z < d / 2; z += 0.03) {
      const k = pos.length / 3;
      const tip = z + (rnd() - 0.5) * 0.04;
      const x0 = (s * w) / 2;
      const x1 = s * (w / 2 + len * (0.75 + rnd() * 0.4));
      pos.push(x0, 0, z, x0, 0, z + 0.02, x1, -0.004, tip + 0.012, x1, -0.004, tip);
      for (let i = 0; i < 4; i++) nrm.push(0, 1, 0);
      // counter-clockwise seen from above on both ends
      if (s > 0) idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
      else idx.push(k, k + 2, k + 1, k, k + 3, k + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setIndex(idx);
  return g;
}

/** Potted plant: arching stems with broad leaves. */
function addPlant(g, M, x, y, z, size, leaves, seed) {
  const rnd = mulberry32(seed);
  const r = 0.11 * size;
  const h = 0.2 * size;
  const pot = [
    [0, 0], [r * 1.25, 0], [r * 1.3, 0.012], [r * 0.72, 0.014], [r, h],
    [r * 1.08, h], [r * 1.08, h + 0.015], [r * 0.92, h + 0.015], [r * 0.9, h - 0.02],
  ];
  g.add(mesh(lathe(pot), M.pot, x, y, z));
  g.add(mesh(new THREE.CircleGeometry(r * 0.92, 16).rotateX(-Math.PI / 2), M.soil, x, y + h - 0.015, z));
  for (let i = 0; i < leaves; i++) {
    const a = (i / leaves) * Math.PI * 2 + rnd() * 0.6;
    const reach = size * (0.1 + rnd() * 0.17);
    const rise = size * (0.2 + rnd() * 0.28);
    const dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a) * 0.55); // flattened: stays off the wall
    const p0 = new THREE.Vector3(x, y + h - 0.02, z);
    const p1 = p0.clone().addScaledVector(dir, reach * 0.35);
    p1.y += rise * 0.8;
    const p2 = p0.clone().addScaledVector(dir, reach);
    p2.y += rise;
    g.add(mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(p0, p1, p2), 6, 0.005 * size, 5), M.leaf));
    const len = size * (0.15 + rnd() * 0.08);
    const leaf = gridGeometry(6, 8, (u, v) => {
      const s = u * 2 - 1;
      const width = len * 0.62 * Math.pow(Math.max(0, Math.sin(Math.PI * (0.1 + v * 0.9))), 0.8) * (1 - v * 0.45);
      return [s * width * 0.5, Math.abs(s) * width * 0.16 - v * v * len * 0.35, v * len];
    });
    const m = mesh(leaf, M.leaf, p2.x, p2.y, p2.z);
    m.rotation.set(-0.15 - rnd() * 0.3, Math.atan2(dir.x, dir.z), 0, 'YXZ');
    g.add(m);
  }
}

/** Curtain gathered by a tie, hanging down from its origin. */
function curtainGeometry(width, height, m) {
  const tie = 0.56; // where the cloth is tied (0 = top)
  return gridGeometry(64, 40, (u, v) => {
    const pinch = v < tie ? 1 - 0.8 * Math.pow(v / tie, 1.8) : 0.2 + 0.4 * Math.pow((v - tie) / (1 - tie), 0.7);
    const swing = 0.3 * Math.pow(Math.min(1, v / tie), 1.5);
    return [
      ((u - 0.5) * pinch + swing) * width * m,
      -v * height,
      Math.sin(u * Math.PI * 2 * 7) * 0.035 * (0.35 + 0.65 * pinch),
    ];
  });
}

/** Arched rattan rack with hooks (on the wall in the reference photo). */
function addRack(g, M, x, y, z) {
  const rack = new THREE.Group();
  for (const r of [0.2, 0.26, 0.32]) rack.add(mesh(new THREE.TorusGeometry(r, 0.009, 6, 24, Math.PI), M.rattan, 0, 0, 0.02));
  for (let k = 1; k < 8; k++) {
    const c = Math.cos((k / 8) * Math.PI);
    const s = Math.sin((k / 8) * Math.PI);
    rack.add(beamBetween([c * 0.2, s * 0.2, 0.02], [c * 0.32, s * 0.32, 0.02], 0.008, 0.008, M.rattan));
  }
  rack.add(box(0.72, 0.035, 0.025, M.beam, 0, -0.01, 0.015));
  for (let k = -2; k <= 2; k++) {
    const hook = mesh(new THREE.TorusGeometry(0.035, 0.006, 6, 12, Math.PI), M.metal, k * 0.14, -0.05, 0.05);
    hook.rotation.set(0, Math.PI / 2, Math.PI);
    rack.add(hook);
  }
  rack.position.set(x, y, z);
  rack.rotation.y = x < 0 ? Math.PI / 2 : -Math.PI / 2; // face into the room
  g.add(rack);
}

function addBed(g, L, M) {
  const { floor: y0 } = L;
  const { bed } = L.furniture;
  const { rug, bedMat: mat } = L.decor;

  // rug with fringes, and a woven mat near the door of the room
  g.add(floorSheet(rug.w, rug.d, M.rug, rug.x, y0 + 0.008, rug.z));
  g.add(mesh(fringeGeometry(rug.w, rug.d, 0.17, 4), M.fringe, rug.x, y0 + 0.008, rug.z));
  g.add(floorSheet(mat.w, mat.d, M.mat, mat.x, y0 + 0.016, mat.z, 0.03, [mat.w, mat.d]));

  const bh = bed.h - 0.05; // the quilt adds the rest
  const head = bed.z + bed.hz;
  g.add(mesh(new THREE.BoxGeometry(bed.hx * 2, bh, bed.hz * 2), M.mattress, bed.x, y0 + bh / 2, bed.z));
  g.add(mesh(quiltGeometry(bed.hx * 2 - 0.02, bed.hz * 2 - 0.55, bh, 0.24), M.red, bed.x, y0, head - 0.55));
  for (const s of [-1, 1]) addPillow(g, M.red, [0.66, 0.2, 0.42], [bed.x + s * 0.4, y0 + bh + 0.1, head - 0.26], 0.22, s * -0.07);
}

function addShelf(g, L, M) {
  const { floor: y0, ix } = L;
  const { shelf } = L.furniture;
  const top = y0 + shelf.h;
  const front = shelf.z - shelf.hz;
  g.add(box(ix * 2, 0.05, shelf.hz * 2 + 0.02, M.beam, 0, top - 0.025, shelf.z - 0.01));
  g.add(box(ix * 2, 0.13, 0.03, M.furniture, 0, top - 0.12, front + 0.015));
  const n = 14;
  const w = (ix * 2) / n;
  const h = shelf.h - 0.18;
  for (let i = 0; i < n; i++) g.add(box(w - 0.008, h, 0.025, i % 2 ? M.plank : M.furniture, -ix + w * (i + 0.5), y0 + h / 2, front + 0.03));
  for (const [x, size, leaves, seed] of L.decor.plants) addPlant(g, M, x, top, shelf.z + (size < 0.8 ? 0.03 : 0), size, leaves, seed);
  g.add(box(0.3, 0.025, 0.2, M.metal, L.decor.shelfTray, top + 0.0125, shelf.z));
}

/** Wardrobe body: open box with a shelf, folded cloth and hanging clothes. */
function addWardrobe(g, L, M) {
  const y0 = L.floor;
  const { x, z, hx, hz, h } = L.furniture.wardrobe;
  const face = x > 0 ? -1 : 1; // toward the room
  const t = 0.025;
  g.add(box(t, h - 0.1, hz * 2, M.furniture, x - face * (hx - t / 2), y0 + h / 2, z)); // back
  for (const s of [-1, 1]) g.add(box(hx * 2, h - 0.1, t, M.furniture, x, y0 + h / 2, z + s * (hz - t / 2))); // sides
  g.add(box(hx * 2, t, hz * 2, M.furniture, x, y0 + h - 0.05 - t / 2, z)); // ceiling
  g.add(box(hx * 2, t, hz * 2, M.furniture, x, y0 + 0.06, z)); // floor
  g.add(box(hx * 2 + 0.04, 0.05, hz * 2 + 0.06, M.plank, x, y0 + h - 0.025, z));
  g.add(box(hx * 2 - 0.04, 0.05, hz * 2 - 0.04, M.beam, x, y0 + 0.025, z));
  const shelfY = y0 + h * 0.64;
  g.add(box(hx * 2 - 0.04, 0.025, hz * 2 - 0.04, M.plank, x - face * 0.01, shelfY, z));

  // folded cloth on the shelf: two stacks
  const cloths = [M.red, M.linen, M.cushion, M.linen, M.red];
  const inner = x - face * 0.02;
  [[-0.22, 4], [0.24, 3]].forEach(([dz, n], k) => {
    for (let i = 0; i < n; i++) {
      g.add(box(0.34, 0.06, 0.36 - (i % 2) * 0.03, cloths[(i + k * 2) % cloths.length], inner, shelfY + 0.045 + i * 0.062, z + dz));
    }
  });
  // hanging rod with clothes below the shelf
  const rodY = shelfY - 0.09;
  g.add(mesh(new THREE.CylinderGeometry(0.012, 0.012, hz * 2 - 0.06, 10).rotateX(Math.PI / 2), M.metal, inner, rodY, z));
  [[-0.32, M.red, 0.72], [-0.12, M.linen, 0.8], [0.08, M.cushion, 0.62], [0.3, M.linen, 0.7]].forEach(([dz, mat, len]) => {
    g.add(box(0.36, len, 0.03, mat, inner, rodY - 0.02 - len / 2, z + dz));
    g.add(box(0.012, 0.05, 0.012, M.metal, inner, rodY - 0.01, z + dz));
  });
  // woven basket on the floor of the wardrobe
  g.add(mesh(new THREE.CylinderGeometry(0.17, 0.14, 0.24, 18), M.mat, inner, y0 + 0.19, z + 0.18));
}

/** Wardrobe doors, hinged at the outer edges (not merged: they open and close). */
function wardrobeDoors(L, M) {
  const y0 = L.floor;
  const { x, z, hx, hz, h } = L.furniture.wardrobe;
  const face = x > 0 ? -1 : 1;
  const fx = x + face * hx;
  const doors = [];
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.name = 'pintuLemari';
    const pz = z + s * (hz - 0.015);
    pivot.position.set(fx + face * 0.01, 0, pz);
    const dz = z + s * hz * 0.5 - pz;
    pivot.add(box(0.02, h - 0.2, hz - 0.03, M.furniture, 0, y0 + h / 2, dz));
    for (const [cy, ch] of [[0.34, 0.5], [0.76, 0.28]]) pivot.add(box(0.015, h * ch - 0.06, hz - 0.17, M.plank, face * 0.014, y0 + h * cy, dz));
    pivot.add(mesh(new THREE.SphereGeometry(0.017, 10, 8), M.metal, face * 0.03, y0 + h * 0.56, z + s * 0.045 - pz));
    pivot.userData.openAngle = -face * s * 1.75; // swings out into the room
    doors.push(pivot);
  }
  return doors;
}

function addChest(g, L, M) {
  const y0 = L.floor;
  const { x, z, hx, hz, h } = L.furniture.chest;
  const face = x > 0 ? -1 : 1;
  g.add(box(hx * 2, h - 0.03, hz * 2, M.furniture, x, y0 + (h - 0.03) / 2, z));
  g.add(box(hx * 2 + 0.02, 0.03, hz * 2 + 0.04, M.plank, x, y0 + h - 0.015, z));
  for (let k = 0; k < 3; k++) {
    const y = y0 + 0.16 + k * 0.235;
    g.add(box(0.02, 0.2, hz * 2 - 0.08, M.plank, x + face * (hx + 0.008), y, z));
    g.add(mesh(new THREE.SphereGeometry(0.016, 10, 8), M.metal, x + face * (hx + 0.03), y, z));
  }
}

function addBedroom(g, L, P, M) {
  const { m, floor: y0, partition: pt, decor } = L;
  addBed(g, L, M);
  addShelf(g, L, M);
  addWardrobe(g, L, M);
  addChest(g, L, M);
  // curtain tied beside the opening, on the bedroom side
  g.add(mesh(curtainGeometry(1, 2.1, m), M.linen, decor.curtainX, P.derived.wallTop - 0.04, pt.z + 0.13));
  addRack(g, M, decor.rack.x, y0 + 2.0, decor.rack.z);
}

// --- Main room ---

/** Four legs at +-(dx, dz) around (x, z). */
function addLegs(g, mat, size, y0, y1, x, z, dx, dz) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(column(size, y0, y1, mat, x + sx * dx, z + sz * dz));
}

/** Bench with a red cushion, its back against a wall (face: +1 back toward +z). */
function addBench(g, L, M) {
  const y0 = L.floor;
  const { x, z, hx, hz, face = 1 } = L.furniture.bench;
  const seat = 0.38;
  const zBack = z + face * (hz - 0.03);
  g.add(box(hx * 2, 0.04, hz * 2, M.furniture, x, y0 + seat, z));
  for (const s of [-1, 1]) {
    const px = x + s * (hx - 0.04);
    g.add(column(0.06, y0, y0 + 0.62, M.furniture, px, z - face * (hz - 0.04)));
    g.add(column(0.06, y0, y0 + 0.95, M.furniture, px, zBack));
    g.add(box(0.07, 0.04, hz * 2, M.furniture, px, y0 + 0.62, z));
  }
  for (const h of [0.6, 0.75, 0.9]) g.add(box(hx * 2, 0.07, 0.03, M.furniture, x, y0 + h, zBack));
  addPillow(g, M.cushion, [hx * 2 - 0.16, 0.13, hz * 2 - 0.06], [x, y0 + seat + 0.08, z - face * 0.02]);
  g.add(mesh(new THREE.CapsuleGeometry(0.1, hx * 2 - 0.42, 6, 16).rotateZ(Math.PI / 2), M.cushion, x, y0 + seat + 0.22, z + face * 0.12));
}

function addTable(g, L, M) {
  const { floor: y0, m } = L;
  const { table: T, stool, stool2 } = L.furniture;
  const top = y0 + T.h;
  g.add(box(T.hx * 2, 0.045, T.hz * 2, M.furniture, T.x, top - 0.0225, T.z));
  addLegs(g, M.plank, 0.065, y0, top - 0.04, T.x, T.z, T.hx - 0.07, T.hz - 0.08);
  for (const s of [-1, 1]) g.add(box(0.03, 0.1, T.hz * 2 - 0.16, M.plank, T.x + s * (T.hx - 0.07), top - 0.1, T.z));

  for (const S of [stool, stool2]) {
    if (!S) continue;
    g.add(box(S.hx * 2, 0.04, S.hz * 2, M.furniture, S.x, y0 + S.h - 0.02, S.z));
    addLegs(g, M.plank, 0.045, y0, y0 + S.h - 0.03, S.x, S.z, 0.13, 0.13);
  }

  const bowl = lathe([[0, 0], [0.05, 0], [0.055, 0.015], [0.1, 0.06], [0.12, 0.09], [0.112, 0.09], [0.09, 0.055], [0, 0.02]]);
  const kettle = lathe([[0, 0], [0.1, 0], [0.12, 0.06], [0.1, 0.15], [0.04, 0.18], [0.04, 0.2], [0, 0.22]]);
  g.add(mesh(bowl, M.clay, T.x - 0.12 * m, top, T.z - 0.3));
  g.add(mesh(bowl, M.pot, T.x - 0.05 * m, top, T.z + 0.4));
  g.add(mesh(kettle, M.metal, T.x, top, T.z + 0.02));
}

/** Open display stand with a small mat and a clay jar. */
function addStand(g, L, M) {
  const y0 = L.floor;
  const { x, z, hx, hz, h } = L.furniture.stand;
  addLegs(g, M.furniture, 0.045, y0, y0 + h, x, z, hx - 0.025, hz - 0.025);
  for (const y of [0.18, 0.62, h - 0.015]) g.add(box(hx * 2, 0.03, hz * 2, M.furniture, x, y0 + y, z));
  g.add(floorSheet(0.4, 0.42, M.mat, x, y0 + 0.198, z, 0, [0.4, 0.42]));
  const jar = lathe([[0, 0], [0.09, 0], [0.13, 0.08], [0.11, 0.2], [0.05, 0.27], [0.06, 0.31], [0.045, 0.31]]);
  g.add(mesh(jar, M.clay, x, y0 + 0.635, z));
}

/** Hanging lamp, in local house coordinates (below the tie beam at that z). */
export function lampPosition(P) {
  return [0, P.derived.wallTop - 0.28, -1.05];
}

function addLamp(g, P, M) {
  const [x, y, z] = lampPosition(P);
  g.add(box(0.012, P.derived.wallTop + 0.02 - (y + 0.2), 0.012, M.metal, x, (P.derived.wallTop + 0.02 + y + 0.2) / 2, z));
  g.add(mesh(lathe([[0.13, 0.12], [0.03, 0.21], [0, 0.22]]), M.metal, x, y, z));
  g.add(mesh(lathe([[0, -0.14], [0.07, -0.14], [0.075, -0.08], [0.04, -0.07]]), M.metal, x, y, z));
  const glass = mesh(new THREE.SphereGeometry(0.055, 16, 12).scale(1, 1.5, 1), M.glow, x, y + 0.02, z);
  glass.castShadow = false;
  g.add(glass);
}

function addMainRoom(g, L, P, M) {
  const { floor: y0 } = L;
  const { jarA, jarB, basket } = L.furniture;
  addBench(g, L, M);
  addStand(g, L, M);
  addTable(g, L, M);
  addLamp(g, P, M);

  // sitting mat with a small tray
  const { x: mx, z: mz, rot, w: mw, d: md } = L.decor.mainMat;
  g.add(floorSheet(mw, md, M.mat, mx, y0 + 0.008, mz, rot, [mw, md]));
  g.add(mesh(lathe([[0, 0], [0.24, 0], [0.27, 0.035], [0.255, 0.035], [0.235, 0.012], [0, 0.012]], 28), M.rattan, mx, y0 + 0.01, mz));
  const cup = lathe([[0, 0], [0.03, 0], [0.04, 0.07], [0.035, 0.07], [0.028, 0.01], [0, 0.01]], 14);
  for (const a of [0.3, 2.4, 4.4]) g.add(mesh(cup, M.pot, mx + Math.cos(a) * 0.13, y0 + 0.024, mz + Math.sin(a) * 0.13));

  // jars and a woven basket in the rear corners
  const jarProfile = [[0, 0], [0.55, 0], [0.98, 0.3], [1, 0.45], [0.7, 0.8], [0.5, 0.9], [0.6, 1], [0.46, 1], [0.44, 0.94]];
  for (const j of [jarA, jarB]) g.add(mesh(lathe(jarProfile.map(([r, h]) => [r * j.hx, h * j.h])), M.clay, j.x, y0, j.z));
  const basketProfile = [[0, 0], [0.72, 0], [0.86, 0.4], [1, 0.98], [1, 1], [0.94, 1], [0.8, 0.4], [0, 0.1]];
  const basketGeo = lathe(basketProfile.map(([r, h]) => [r * basket.hx, h * basket.h]), 28);
  const uv = basketGeo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 2);
  g.add(mesh(basketGeo, M.mat, basket.x, y0, basket.z));
}

// All houses share one set of interior geometry (identical proportions)
const built = new Map();

export function createInterior(P, underside) {
  const key = JSON.stringify([P.body, P.roof, P.openings, P.stair, P.interior]);
  if (!built.has(key)) {
    const M = getInteriorMaterials();
    const L = interiorLayout(P);
    const g = new THREE.Group();
    addFloor(g, L, P, M);
    addWalls(g, P, M, underside);
    addGables(g, P, M, underside);
    addRoofFrame(g, P, M, underside);
    addPartition(g, L, P, M);
    addBedroom(g, L, P, M);
    addMainRoom(g, L, P, M);
    mergeStaticMeshes(g);
    built.set(key, { meshes: g.children.filter((o) => o.isMesh), doors: wardrobeDoors(L, M) });
  }
  const out = new THREE.Group();
  out.name = 'isiRumah';
  const src0 = built.get(key);
  for (const src of src0.meshes) {
    const m = new THREE.Mesh(src.geometry, src.material);
    m.castShadow = src.castShadow;
    m.receiveShadow = src.receiveShadow;
    out.add(m);
  }
  // each house gets its own doors (shared geometry), animated in village/interiors.js
  const doors = src0.doors.map((d) => d.clone(true));
  out.add(...doors);
  out.userData.wardrobe = { doors, open: false, angle: 0 };
  out.visible = false; // shown for the nearest house only (village/interiors.js)
  return out;
}

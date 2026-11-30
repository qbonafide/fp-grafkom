/**
 * Tongkonan boat roof as a parametric surface P(u, v).
 *   u: along the house, 0 = back prow tip, 1 = front prow tip
 *   v: across, 0 = left eave, 0.5 = ridge, 1 = right eave
 * Each cross-section connects the ridge curve to the eave curve; at the prows
 * the tip is cut off instead of pointed.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const clamp01 = (t) => Math.min(1, Math.max(0, t));

export function makeRoofSurface(P) {
  const R = P.roof;
  const { halfLength: hl, halfWidth: hw } = P.derived;

  const zTipF = hl + R.frontOverhang;
  const zTipB = -hl - R.backOverhang;
  const roofHalfW = hw + R.sideOverhang;

  // Ridge profile per end: smooth power curve, or a 'knee' that rises steeply
  // near the wall (softplus keeps the transition smooth).
  const softplus = (x, w) => w * Math.log1p(Math.exp(x / w));
  function endProfile({ dTip, dWall, tipY, power, knee, kneeWidth = 1, sag = 0 }) {
    const kneeD = dWall + (knee ?? 0);
    const sp = (d) => softplus(d - kneeD, kneeWidth);
    return (d) => {
      const s = clamp01(d / dTip);
      if (knee == null) return R.ridgeMinY + (tipY - R.ridgeMinY) * Math.pow(s, power);
      const t = (sp(Math.min(d, dTip)) - sp(0)) / (sp(dTip) - sp(0));
      return R.ridgeMinY + sag * s * s + (tipY - R.ridgeMinY - sag) * t;
    };
  }
  const frontRidge = endProfile({
    dTip: zTipF - R.ridgeMinZ,
    dWall: hl - R.ridgeMinZ,
    tipY: R.frontTipY,
    power: R.frontPower,
    knee: R.frontKneeZ,
    kneeWidth: R.frontKneeWidth,
    sag: R.frontSag,
  });
  const backRidge = endProfile({
    dTip: R.ridgeMinZ - zTipB,
    dWall: R.ridgeMinZ + hl,
    tipY: R.backTipY,
    power: R.backPower,
    knee: R.backKneeZ,
    kneeWidth: R.backKneeWidth,
    sag: R.backSag,
  });

  /** Ridge height at z. */
  function ridgeY(z) {
    return z >= R.ridgeMinZ ? frontRidge(z - R.ridgeMinZ) : backRidge(R.ridgeMinZ - z);
  }

  // u split proportional to segment lengths
  const total = R.backOverhang + P.body.length + R.frontOverhang;
  const uA = R.backOverhang / total;
  const uB = (R.backOverhang + P.body.length) / total;

  /** Control points at u: ridge (rz, ry), eave (ez, ey), half width, f = 0..1 inside the prow. */
  function frame(u) {
    let rz;
    let ez;
    let ey = R.eaveY;
    let f = 0;
    if (u < uA) {
      f = 1 - u / uA;
      rz = -hl - R.backOverhang * f;
      ez = -hl - (R.backOverhang + R.backTipLean) * f;
      const eTip = R.backTipY - R.backTipDepth;
      ey = R.eaveY + (eTip - R.eaveY) * Math.pow(f, R.eavePowerBack ?? R.eavePower);
    } else if (u > uB) {
      f = (u - uB) / (1 - uB);
      rz = hl + R.frontOverhang * f;
      ez = hl + (R.frontOverhang + R.frontTipLean) * f;
      const eTip = R.frontTipY - R.frontTipDepth;
      ey = R.eaveY + (eTip - R.eaveY) * Math.pow(f, R.eavePowerFront ?? R.eavePower);
    } else {
      rz = -hl + P.body.length * ((u - uA) / (uB - uA));
      ez = rz;
    }
    const halfW = roofHalfW * (1 - (1 - R.tipHalfWidthRatio) * Math.pow(f, 1.6));
    return { rz, ry: ridgeY(rz), ez, ey, halfW, f };
  }

  /** Point on the top surface. */
  function point(u, v, target = new THREE.Vector3()) {
    const fr = frame(u);
    const s = v * 2 - 1;
    const t = Math.abs(s);
    const g = Math.pow(t, R.crossPower);
    return target.set(
      Math.sign(s) * fr.halfW * t,
      fr.ry + (fr.ey - fr.ry) * g,
      fr.rz + (fr.ez - fr.rz) * g,
    );
  }

  return { point, frame, ridgeY, zTipF, zTipB, roofHalfW, uA, uB };
}

// --- Thick shell ---

function gridIndices(nu, nv, flip) {
  const cols = nv + 1;
  const idx = [];
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const a = i * cols + j;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      if (flip) idx.push(a, b, c, b, d, c);
      else idx.push(a, c, b, b, c, d);
    }
  }
  return idx;
}

function stripGeometry(pairs, uScale) {
  const pos = [];
  const uv = [];
  const idx = [];
  let acc = 0;
  pairs.forEach((p, i) => {
    if (i > 0) acc += p.top.distanceTo(pairs[i - 1].top);
    pos.push(p.top.x, p.top.y, p.top.z, p.bot.x, p.bot.y, p.bot.z);
    uv.push(acc * uScale, 1, acc * uScale, 0);
    if (i > 0) {
      const a = (i - 1) * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/**
 * Closed roof shell. The bottom layer is offset along the normal so the
 * thickness stays constant on the near-vertical prows. UVs are in meters.
 */
export function buildRoofShell(surface, { segU, segV, thickness }) {
  const rows = segU + 1;
  const cols = segV + 1;
  const n = rows * cols;
  const top = new Float32Array(n * 3);
  const uv = new Float32Array(n * 2);
  const p = new THREE.Vector3();

  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      surface.point(i / segU, j / segV, p);
      const k = i * cols + j;
      top[k * 3] = p.x;
      top[k * 3 + 1] = p.y;
      top[k * 3 + 2] = p.z;
    }
  }

  const at = (i, j) => new THREE.Vector3(top[(i * cols + j) * 3], top[(i * cols + j) * 3 + 1], top[(i * cols + j) * 3 + 2]);
  const along = new Float32Array(rows);
  const mid = Math.floor(segV / 2);
  for (let i = 1; i < rows; i++) along[i] = along[i - 1] + at(i, mid).distanceTo(at(i - 1, mid));
  for (let i = 0; i < rows; i++) {
    let acc = 0;
    for (let j = 0; j < cols; j++) {
      if (j > 0) acc += at(i, j).distanceTo(at(i, j - 1));
      uv[(i * cols + j) * 2] = along[i];
      uv[(i * cols + j) * 2 + 1] = acc;
    }
  }

  const topGeo = new THREE.BufferGeometry();
  topGeo.setAttribute('position', new THREE.BufferAttribute(top, 3));
  topGeo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  topGeo.setIndex(gridIndices(segU, segV, false));
  topGeo.computeVertexNormals();

  // make sure top normals point outward
  const midK = Math.floor(rows / 2) * cols + mid;
  const flipped = topGeo.attributes.normal.getY(midK) < 0;
  if (flipped) {
    topGeo.setIndex(gridIndices(segU, segV, true));
    topGeo.computeVertexNormals();
  }

  const bottom = new Float32Array(n * 3);
  const N = topGeo.attributes.normal;
  for (let k = 0; k < n; k++) {
    bottom[k * 3] = top[k * 3] - N.getX(k) * thickness;
    bottom[k * 3 + 1] = top[k * 3 + 1] - N.getY(k) * thickness;
    bottom[k * 3 + 2] = top[k * 3 + 2] - N.getZ(k) * thickness;
  }
  const botGeo = new THREE.BufferGeometry();
  botGeo.setAttribute('position', new THREE.BufferAttribute(bottom, 3));
  botGeo.setAttribute('uv', new THREE.BufferAttribute(uv.slice(), 2));
  botGeo.setIndex(gridIndices(segU, segV, !flipped));
  botGeo.computeVertexNormals();

  // rims: left/right eave, back/front cut
  const T = (k) => new THREE.Vector3(top[k * 3], top[k * 3 + 1], top[k * 3 + 2]);
  const B = (k) => new THREE.Vector3(bottom[k * 3], bottom[k * 3 + 1], bottom[k * 3 + 2]);
  const edges = [
    Array.from({ length: rows }, (_, i) => i * cols),
    Array.from({ length: rows }, (_, i) => i * cols + segV),
    Array.from({ length: cols }, (_, j) => j),
    Array.from({ length: cols }, (_, j) => segU * cols + j),
  ];
  const rims = edges.map((ks) => {
    const g = stripGeometry(ks.map((k) => ({ top: T(k), bot: B(k) })), 1);
    g.computeVertexNormals();
    return g;
  });
  const center = new THREE.Vector3(0, 6, 0);
  for (const g of rims) {
    const pa = g.attributes.position;
    const na = g.attributes.normal;
    const m = Math.floor(pa.count / 2);
    const out = new THREE.Vector3(pa.getX(m), pa.getY(m), pa.getZ(m)).sub(center);
    const nn = new THREE.Vector3(na.getX(m), na.getY(m), na.getZ(m));
    if (out.dot(nn) < 0) {
      const ix = g.index.array;
      for (let q = 0; q < ix.length; q += 3) {
        const tmp = ix[q + 1];
        ix[q + 1] = ix[q + 2];
        ix[q + 2] = tmp;
      }
      g.index.needsUpdate = true;
      g.computeVertexNormals();
    }
  }

  // groups: 0 = top (shingles), 1 = underside (bamboo), 2..5 = thick edges
  const geometry = mergeGeometries([topGeo, botGeo, ...rims], true);
  geometry.computeBoundingSphere();
  return { geometry, top, bottom, rows, cols };
}

/**
 * Height of the roof underside at (x, z). The bottom layer is rasterized once
 * into a 3 cm height map, so each query is a single lookup (much faster than raycasting).
 */
export function makeUndersideProbe(shell, cell = 0.03) {
  const { bottom, rows, cols } = shell;
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (let k = 0; k < rows * cols; k++) {
    const x = bottom[k * 3];
    const z = bottom[k * 3 + 2];
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  const W = Math.ceil((maxX - minX) / cell) + 1;
  const H = Math.ceil((maxZ - minZ) / cell) + 1;
  const hf = new Float32Array(W * H).fill(Infinity);

  const tri = (a, b, c) => {
    const ax = bottom[a * 3], ay = bottom[a * 3 + 1], az = bottom[a * 3 + 2];
    const bx = bottom[b * 3], by = bottom[b * 3 + 1], bz = bottom[b * 3 + 2];
    const cx = bottom[c * 3], cy = bottom[c * 3 + 1], cz = bottom[c * 3 + 2];
    const det = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
    if (Math.abs(det) < 1e-9) return; // vertical triangle (seen from above)
    const i0 = Math.max(0, Math.floor((Math.min(ax, bx, cx) - minX) / cell));
    const i1 = Math.min(W - 1, Math.ceil((Math.max(ax, bx, cx) - minX) / cell));
    const j0 = Math.max(0, Math.floor((Math.min(az, bz, cz) - minZ) / cell));
    const j1 = Math.min(H - 1, Math.ceil((Math.max(az, bz, cz) - minZ) / cell));
    for (let j = j0; j <= j1; j++) {
      const pz = minZ + j * cell;
      for (let i = i0; i <= i1; i++) {
        const px = minX + i * cell;
        const l1 = ((bz - cz) * (px - cx) + (cx - bx) * (pz - cz)) / det;
        const l2 = ((cz - az) * (px - cx) + (ax - cx) * (pz - cz)) / det;
        const l3 = 1 - l1 - l2;
        if (l1 < -1e-4 || l2 < -1e-4 || l3 < -1e-4) continue;
        const y = l1 * ay + l2 * by + l3 * cy;
        const k = j * W + i;
        if (y < hf[k]) hf[k] = y;
      }
    }
  };
  for (let i = 0; i < rows - 1; i++) {
    for (let j = 0; j < cols - 1; j++) {
      const a = i * cols + j;
      tri(a, a + 1, a + cols);
      tri(a + 1, a + cols + 1, a + cols);
    }
  }

  return function underside(x, z, fromY = 0) {
    const i = Math.round((x - minX) / cell);
    const j = Math.round((z - minZ) / cell);
    if (i < 0 || j < 0 || i >= W || j >= H) return null;
    const y = hf[j * W + i];
    return y === Infinity || y < fromY ? null : y;
  };
}

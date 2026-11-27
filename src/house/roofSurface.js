/**
 * Atap perahu Tongkonan sebagai permukaan parametrik P(u, v).
 *
 *   u in [0,1] : sepanjang rumah, 0 = ujung haluan belakang, 1 = ujung haluan depan
 *   v in [0,1] : melintang, 0 = eave kiri, 0.5 = bubungan, 1 = eave kanan
 *
 * Permukaan dibangun dari dua kurva di bidang samping (z, y):
 *   - bubungan R(u): lengkung pelana, terendah sedikit di belakang tengah,
 *     naik curam ke haluan depan yang jauh lebih tinggi dari belakang.
 *   - eave E(u): datar sepanjang badan rumah, melengkung naik di area haluan.
 *
 * Penampang pada u menghubungkan R(u) ke E(u) di kiri dan kanan. Di ujung haluan
 * sudut eave diletakkan sedikit DI DEPAN ujung bubungan, sehingga bidang potong
 * ujung miring tegak lurus arah bubungan: ujung atap lebar dan terpotong,
 * bukan runcing.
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

  // Profil bubungan per ujung (depan / belakang), sebagai fungsi jarak d dari
  // titik terendah bubungan ke arah ujung tersebut. Dua model:
  //  - lengkung perahu halus:   y = min + (tip - min) * s^power
  //  - "lutut" + garis curam:   landai di tengah, lalu naik lurus & curam mulai
  //    sekitar bidang dinding. softplus memberi peralihan halus tanpa patahan.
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

  /** Tinggi bubungan sebagai fungsi z. */
  function ridgeY(z) {
    return z >= R.ridgeMinZ ? frontRidge(z - R.ridgeMinZ) : backRidge(R.ridgeMinZ - z);
  }

  // Pembagian u sebanding panjang tiap segmen
  const total = R.backOverhang + P.body.length + R.frontOverhang;
  const uA = R.backOverhang / total;
  const uB = (R.backOverhang + P.body.length) / total;

  /**
   * Kurva kontrol pada u: titik bubungan (rz, ry), titik eave (ez, ey),
   * setengah lebar atap, dan f = posisi di dalam haluan (0 di dinding, 1 di ujung).
   */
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

  /** Titik permukaan atas atap. */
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

// ---------------------------------------------------------------------------
// Cangkang ber-ketebalan
// ---------------------------------------------------------------------------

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
  // pairs: [{top:Vector3, bot:Vector3}] sepanjang tepi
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
 * Bangun cangkang atap tertutup. Lapisan bawah = lapisan atas digeser
 * sepanjang normal (bukan sumbu Y), sehingga tebal tetap konsisten juga
 * di haluan yang hampir tegak.
 *
 * UV dalam METER: u = jarak sepanjang atap, v = jarak menuruni penampang.
 *
 * @returns {{ geometry: THREE.BufferGeometry, top: Float32Array, bottom: Float32Array }}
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

  // UV meter: jarak kumulatif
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

  // Pastikan normal atas mengarah ke luar (ke atas di bubungan)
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

  // Rim: empat tepi (eave kiri, eave kanan, potongan ujung belakang & depan)
  const T = (k) => new THREE.Vector3(top[k * 3], top[k * 3 + 1], top[k * 3 + 2]);
  const B = (k) => new THREE.Vector3(bottom[k * 3], bottom[k * 3 + 1], bottom[k * 3 + 2]);
  const edges = [
    Array.from({ length: rows }, (_, i) => i * cols), // v = 0
    Array.from({ length: rows }, (_, i) => i * cols + segV), // v = 1
    Array.from({ length: cols }, (_, j) => j), // u = 0
    Array.from({ length: cols }, (_, j) => segU * cols + j), // u = 1
  ];
  const rims = edges.map((ks) => {
    const g = stripGeometry(ks.map((k) => ({ top: T(k), bot: B(k) })), 1);
    g.computeVertexNormals();
    return g;
  });
  // Orientasi rim: normal harus menjauhi pusat atap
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

  // grup: 0 = muka atas (sirap), 1 = muka bawah (plafon bambu), 2..5 = tepi tebal
  const geometry = mergeGeometries([topGeo, botGeo, ...rims], true);
  geometry.computeBoundingSphere();
  return { geometry, top, bottom, rows, cols };
}

/**
 * Pencari tinggi sisi bawah atap pada (x, z) dengan raycast ke atas.
 * Dipakai dinding, gable, dan tulak somba agar selalu menempel rapat.
 */
export function makeUndersideProbe(roofMesh) {
  roofMesh.updateMatrixWorld(true);
  const ray = new THREE.Raycaster();
  const origin = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  return function underside(x, z, fromY = 0) {
    origin.set(x, fromY, z);
    ray.set(origin, up);
    const hit = ray.intersectObject(roofMesh, false)[0];
    return hit ? hit.point.y : null;
  };
}

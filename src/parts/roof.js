import * as THREE from 'three';
import { HOUSE, ROOF, COLORS } from '../params.js';
import { getMaterials } from '../materials.js';
import { buildShellGeometry } from '../geometry/shell.js';
import { buildTaperedTube } from '../geometry/taperedTube.js';

// ---------------------------------------------------------------------------
// Profil atap
// ---------------------------------------------------------------------------

/**
 * Bangun fungsi titik atap.
 * @param {object} opts
 * @param {number} opts.liftScale  pengali tinggi ujung (0.2 .. 2)
 * @param {number} opts.endPower   eksponen lengkung memanjang
 * @returns {(un:number, vn:number) => {x,y,z,u,v}}
 */
export function makeRoofPoint({ liftScale = 1, endPower = ROOF.endPower } = {}) {
  const zBack = ROOF.zBack;
  const zFront = ROOF.zFront;
  const zSpan = zFront - zBack;

  return function roofPoint(un, vn) {
    const z = zBack + zSpan * un;

    // --- 1. Lengkung memanjang (bubungan) ---
    const sn = z / HOUSE.halfLength; // 0 di tengah, ±1 di ujung dinding
    const s = Math.abs(sn);
    const front = sn >= 0;
    const sc = Math.min(s, 1.45); // batasi supaya overhang tidak meledak
    const se = Math.pow(sc, endPower);

    const ridgeLift = front ? ROOF.ridgeLiftFront : ROOF.ridgeLiftBack;
    const eaveLift = front ? ROOF.eaveLiftFront : ROOF.eaveLiftBack;

    const ridgeY = ROOF.ridgeY + ridgeLift * liftScale * se;

    // Kenaikan eave HANYA di area overhang. Di dalam denah bangunan (|z| <= halfLength)
    // eave tetap di ROOF.eaveY sehingga tepat menyentuh kepala dinding (wallTop).
    const overhang = Math.max(0, Math.abs(z) - HOUSE.halfLength);
    const overhangSpan = front ? ROOF.frontOverhang : ROOF.backOverhang;
    const liftT = Math.min(overhang / Math.max(overhangSpan, 0.001), 1.25);
    const eaveY = ROOF.eaveY + eaveLift * liftScale * Math.pow(liftT, 1.45);

    // Ujung atap menyempit -> kesan haluan perahu
    const taper = 1 - ROOF.tipTaper * Math.pow(Math.max(0, s - 1), 1.6);
    const halfW = ROOF.halfWidth * taper;

    // --- 2. Lengkung melintang ---
    const v = vn * 2 - 1; // -1 .. +1
    const t = Math.abs(v);
    const drop = ridgeY - eaveY;

    const y = ridgeY - drop * Math.pow(t, ROOF.crossPower) + ROOF.eaveCurl * liftScale * Math.pow(t, 10);
    const x = Math.sign(v) * t * halfW;

    return {
      x,
      y,
      z,
      // UV: x memetakan panjang atap, y memetakan arah turun dari bubungan
      u: z / 2.0,
      v: vn * 2.6,
    };
  };
}

/**
 * Titik penampang atap pada posisi Z tertentu (dipakai gable & papan tepi).
 * @returns {Array<{x:number,y:number,z:number}>} dari tepi kiri -> bubungan -> tepi kanan
 */
export function roofCrossSection(roofPoint, z, samples = 40) {
  const un = (z - ROOF.zBack) / (ROOF.zFront - ROOF.zBack);
  const pts = [];
  for (let i = 0; i <= samples; i++) {
    const vn = i / samples;
    const p = roofPoint(un, vn);
    pts.push({ x: p.x, y: p.y, z: p.z });
  }
  return pts;
}

/** Tinggi bubungan & eave pada Z tertentu. */
export function roofHeightsAt(roofPoint, z) {
  const un = (z - ROOF.zBack) / (ROOF.zFront - ROOF.zBack);
  const ridge = roofPoint(un, 0.5);
  const eaveL = roofPoint(un, 0);
  return { ridgeY: ridge.y, eaveY: eaveL.y, eaveX: Math.abs(eaveL.x), un };
}

// ---------------------------------------------------------------------------
// Papan tepi (fascia) — ribbon yang mengikuti garis eave
// ---------------------------------------------------------------------------

function buildEdgeRibbon(roofPoint, side, height = ROOF.fasciaHeight) {
  const segs = 80;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= segs; i++) {
    const un = i / segs;
    const p = roofPoint(un, side === 'left' ? 0 : 1);
    // sedikit keluar supaya menutupi tepi atap
    const outX = p.x * 1.005;

    positions.push(outX, p.y + 0.02, p.z);
    positions.push(outX, p.y - height, p.z);
    uvs.push(i / segs * 8, 1, i / segs * 8, 0);
  }

  for (let i = 0; i < segs; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    if (side === 'left') indices.push(a, c, b, b, c, d);
    else indices.push(a, b, c, b, d, c);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// ---------------------------------------------------------------------------
// Bubungan (ridge)
// ---------------------------------------------------------------------------

function buildRidgeCurve(roofPoint, samples = 48) {
  const pts = [];
  for (let i = 0; i <= samples; i++) {
    const un = i / samples;
    const p = roofPoint(un, 0.5);
    // pusat bubungan ditanam sedikit ke dalam permukaan atap (bukan diletakkan
    // di atasnya), sehingga hanya bagian atasnya yang tampak sebagai garis punggung
    pts.push(new THREE.Vector3(p.x, p.y - 0.05, p.z));
  }
  return new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.5);
}

/**
 * Bubungan dibuat mengecil sampai runcing di kedua ujung. Tanpa ini, tube
 * berakhir sebagai lingkaran terbuka yang mencuat melewati ujung atap dan
 * terlihat seperti kayu menembus atap.
 */
function buildRidgeGeometry(curve) {
  return buildTaperedTube(curve, {
    tubularSegments: 160,
    radialSegments: 10,
    radiusStart: ROOF.ridgeRadius,
    radiusEnd: ROOF.ridgeRadius,
    radiusProfile: (t) => {
      const distToEnd = Math.min(t, 1 - t);
      const k = Math.min(1, distToEnd / 0.07);
      return ROOF.ridgeRadius * Math.pow(k, 0.55);
    },
  });
}

// ---------------------------------------------------------------------------
// Papan penutup celah eave (frieze) + tutup ujung atap
// ---------------------------------------------------------------------------

/**
 * Rasio x dinding terhadap setengah lebar atap. Dipakai untuk mencari
 * posisi v yang tepat berada di bidang dinding samping.
 */
const WALL_V_RATIO = HOUSE.halfWidth / ROOF.halfWidth;

/**
 * Papan vertikal yang menutup celah antara kepala dinding (wallTop) dan
 * sisi bawah atap di sepanjang kedua sisi panjang rumah.
 *
 * Tanpa papan ini akan terlihat celah menganga, karena penampang atap masih
 * lebih tinggi dari wallTop pada posisi x = ±halfWidth.
 */
function buildFriezeRibbon(roofPoint, side) {
  const segs = 90;
  const positions = [];
  const uvs = [];
  const indices = [];

  const t = WALL_V_RATIO;
  const v = side === 'left' ? (1 - t) / 2 : (1 + t) / 2;
  const x = (side === 'left' ? -1 : 1) * (HOUSE.halfWidth - 0.004);

  const zStart = -HOUSE.halfLength - 0.01;
  const zEnd = HOUSE.halfLength + 0.01;

  for (let i = 0; i <= segs; i++) {
    const z = zStart + ((zEnd - zStart) * i) / segs;
    const un = (z - ROOF.zBack) / (ROOF.zFront - ROOF.zBack);
    const roofY = roofPoint(un, v).y;
    const bottom = HOUSE.wallTop - ROOF.friezeOverlap;

    positions.push(x, roofY + 0.015, z);
    positions.push(x, bottom, z);
    uvs.push(i / segs * 10, 1, i / segs * 10, 0);
  }

  for (let i = 0; i < segs; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    if (side === 'left') indices.push(a, c, b, b, c, d);
    else indices.push(a, b, c, b, d, c);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Tutup penampang atap di ujung depan/belakang, supaya cangkang tidak
 * terlihat berongga saat dilihat dari depan.
 */
function buildEndCapGeometry(roofPoint, z, thickness) {
  const pts = roofCrossSection(roofPoint, z, 40);
  const outline = [];

  for (const p of pts) outline.push(new THREE.Vector2(p.x, p.y));
  for (let i = pts.length - 1; i >= 0; i--) {
    outline.push(new THREE.Vector2(pts[i].x, pts[i].y - thickness));
  }

  const shape = new THREE.Shape(outline);
  const geo = new THREE.ShapeGeometry(shape);

  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    pos.setZ(i, z);
    uv.setXY(i, pos.getX(i) / (ROOF.halfWidth * 2) + 0.5, pos.getY(i) / 8);
  }
  pos.needsUpdate = true;
  uv.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

// ---------------------------------------------------------------------------
// Perakitan
// ---------------------------------------------------------------------------

/**
 * @param {object} opts
 * @param {number} opts.liftScale
 * @param {number} opts.endPower
 * @returns {THREE.Group}
 */
export function createRoof({ liftScale = 1, endPower = ROOF.endPower } = {}) {
  const mats = getMaterials();
  const group = new THREE.Group();
  group.name = 'roof';

  const roofPoint = makeRoofPoint({ liftScale, endPower });
  group.userData.roofPoint = roofPoint;
  group.userData.liftScale = liftScale;
  group.userData.endPower = endPower;

  // --- 1. Cangkang atap (dua sisi + ketebalan) ---
  const shellGeo = buildShellGeometry({
    pointAt: (u, v) => roofPoint(u, v),
    nu: ROOF.segmentsU,
    nv: ROOF.segmentsV,
    thickness: ROOF.thickness,
  });

  const shell = new THREE.Mesh(shellGeo, mats.roof);
  shell.name = 'atapShell';
  shell.castShadow = true;
  shell.receiveShadow = true;
  group.add(shell);

  // --- 2. Bubungan (garis punggung merah gelap) ---
  const ridgeCurve = buildRidgeCurve(roofPoint);
  const ridgeGeo = buildRidgeGeometry(ridgeCurve);
  const ridge = new THREE.Mesh(ridgeGeo, mats.ridge);
  ridge.name = 'bubungan';
  ridge.castShadow = true;
  ridge.receiveShadow = true;
  group.add(ridge);

  // --- 3. Papan tepi (fascia) kiri & kanan ---
  for (const side of ['left', 'right']) {
    const geo = buildEdgeRibbon(roofPoint, side);
    const mesh = new THREE.Mesh(geo, mats.fascia);
    mesh.name = `fascia_${side}`;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);

    // papan penutup celah di atas kepala dinding
    const friezeGeo = buildFriezeRibbon(roofPoint, side);
    const frieze = new THREE.Mesh(friezeGeo, mats.fascia);
    frieze.name = `frieze_${side}`;
    frieze.castShadow = true;
    frieze.receiveShadow = true;
    group.add(frieze);
  }

  // --- 3b. Tutup penampang di kedua ujung atap ---
  for (const z of [ROOF.zFront, ROOF.zBack]) {
    const capGeo = buildEndCapGeometry(roofPoint, z, ROOF.thickness);
    const cap = new THREE.Mesh(capGeo, mats.gableBoard);
    cap.name = 'atapEndCap';
    cap.castShadow = true;
    cap.receiveShadow = true;
    group.add(cap);
  }

  // --- 4. Rangka kayu di bawah atap (terlihat dari bawah, di teras) ---
  const rafterCount = 11;
  for (let i = 0; i < rafterCount; i++) {
    const t = i / (rafterCount - 1);
    // hanya di area teras (depan), karena di dalam rumah tertutup dinding
    const z = HOUSE.halfLength - 0.4 + t * (ROOF.frontOverhang + 0.2);
    const un = (z - ROOF.zBack) / (ROOF.zFront - ROOF.zBack);
    if (un < 0 || un > 1) continue;

    const pL = roofPoint(un, 0.02);
    const pR = roofPoint(un, 0.98);

    // dua usuk miring dari tepi ke bubungan.
    // Balok dibuat memanjang X lalu diputar pada sumbu Z sebesar sudut kemiringan,
    // sehingga batang tepat mengikuti garis atap di bidang XY pada z tetap.
    const apex = roofPoint(un, 0.5);
    for (const pa of [pL, pR]) {
      const dx = apex.x - pa.x;
      const dy = apex.y - pa.y;
      const len = Math.hypot(dx, dy);
      const beam = new THREE.Mesh(new THREE.BoxGeometry(len, 0.1, 0.07), mats.beam);
      beam.position.set(
        (pa.x + apex.x) / 2,
        (pa.y + apex.y) / 2 - ROOF.thickness - 0.045,
        z,
      );
      beam.rotation.z = Math.atan2(dy, dx);
      beam.castShadow = true;
      beam.receiveShadow = true;
      group.add(beam);
    }
  }

  group.userData.materials = mats;
  return group;
}

/** Dispose seluruh geometry di dalam grup atap (dipakai saat rebuild slider). */
export function disposeGroup(group) {
  group.traverse((obj) => {
    if (obj.isMesh) {
      obj.geometry?.dispose();
      // material dipakai bersama (cache) -> JANGAN di-dispose di sini
    }
  });
}

export { COLORS };

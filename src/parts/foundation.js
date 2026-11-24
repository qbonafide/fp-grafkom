import * as THREE from 'three';
import { HOUSE, STILTS, COLORS } from '../params.js';
import { getMaterials } from '../materials.js';

/** Hitung posisi grid tiang: 3 baris (X) x 7 kolom (Z). */
export function stiltPositions() {
  const xs = [];
  const halfInsetX = HOUSE.halfWidth - STILTS.insetX;
  for (let r = 0; r < STILTS.rowsX; r++) {
    const t = STILTS.rowsX === 1 ? 0.5 : r / (STILTS.rowsX - 1);
    xs.push(-halfInsetX + t * halfInsetX * 2);
  }

  const zs = [];
  const zStart = -(HOUSE.halfLength - STILTS.insetZ);
  const zEnd = HOUSE.halfLength - STILTS.insetZ;
  for (let c = 0; c < STILTS.colsZ; c++) {
    const t = STILTS.colsZ === 1 ? 0.5 : c / (STILTS.colsZ - 1);
    zs.push(zStart + t * (zEnd - zStart));
  }

  const out = [];
  for (const x of xs) for (const z of zs) out.push({ x, z });
  return out;
}

/**
 * @returns {THREE.Group} grup berisi seluruh struktur bawah
 */
export function createFoundation() {
  const mats = getMaterials();
  const group = new THREE.Group();
  group.name = 'foundation';

  const positions = stiltPositions();
  const count = positions.length;

  // --- Umpak batu ---
  const stoneGeo = new THREE.CylinderGeometry(
    STILTS.stoneRadiusTop,
    STILTS.stoneRadiusBottom,
    STILTS.stoneHeight,
    STILTS.stoneSegments,
    1,
    false,
  );
  // sedikit diputar supaya sisi segi delapannya tidak sejajar sumbu
  stoneGeo.rotateY(Math.PI / 8);

  const stones = new THREE.InstancedMesh(stoneGeo, mats.stone, count);
  stones.name = 'umpak';
  stones.castShadow = true;
  stones.receiveShadow = true;

  const postBottom = STILTS.stoneHeight;
  const postTop = HOUSE.floorBottom - STILTS.beamHeight;
  const postHeight = postTop - postBottom;

  const postGeo = new THREE.CylinderGeometry(
    STILTS.postRadiusTop,
    STILTS.postRadiusBottom,
    postHeight,
    STILTS.postSegments,
    1,
  );
  const posts = new THREE.InstancedMesh(postGeo, mats.post, count);
  posts.name = 'tiang';
  posts.castShadow = true;
  posts.receiveShadow = true;

  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3(1, 1, 1);
  const p = new THREE.Vector3();

  positions.forEach((pos, i) => {
    // umpak: pusat di setengah tinggi
    p.set(pos.x, STILTS.stoneHeight / 2, pos.z);
    m.compose(p, q, s);
    stones.setMatrixAt(i, m);

    // tiang: berdiri di atas umpak
    p.set(pos.x, postBottom + postHeight / 2, pos.z);
    m.compose(p, q, s);
    posts.setMatrixAt(i, m);
  });
  stones.instanceMatrix.needsUpdate = true;
  posts.instanceMatrix.needsUpdate = true;

  group.add(stones, posts);

  // --- Balok pengikat horizontal ---
  // Balok memanjang (sepanjang Z) di bawah setiap baris tiang
  const beamY = HOUSE.floorBottom - STILTS.beamHeight / 2;
  const xs = [...new Set(positions.map((p2) => p2.x))];
  const zMin = Math.min(...positions.map((p2) => p2.z)) - 0.45;
  const zMax = Math.max(...positions.map((p2) => p2.z)) + 0.45;
  const beamLenZ = zMax - zMin;

  const longGeo = new THREE.BoxGeometry(STILTS.beamWidth, STILTS.beamHeight, beamLenZ);
  for (const x of xs) {
    const beam = new THREE.Mesh(longGeo, mats.beam);
    beam.position.set(x, beamY, (zMin + zMax) / 2);
    beam.castShadow = true;
    beam.receiveShadow = true;
    group.add(beam);
  }

  // Balok melintang (sepanjang X) di setiap kolom
  const zs = [...new Set(positions.map((p2) => p2.z))];
  const xMin = -HOUSE.halfWidth + 0.15;
  const xMax = HOUSE.halfWidth - 0.15;
  const crossGeo = new THREE.BoxGeometry(xMax - xMin, STILTS.beamHeight, STILTS.beamWidth);

  for (const z of zs) {
    const beam = new THREE.Mesh(crossGeo, mats.beam);
    beam.position.set(0, beamY, z);
    beam.castShadow = true;
    beam.receiveShadow = true;
    group.add(beam);
  }

  // --- Balok tepi (ring beam) di atas tiang, mengelilingi badan rumah ---
  const ringY = HOUSE.floorBottom - 0.04;
  const ringThick = 0.16;
  const ringH = 0.18;
  const ringW = HOUSE.halfWidth * 2 + 0.1;
  const ringL = HOUSE.halfLength * 2 + 0.1;

  for (const zSign of [-1, 1]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(ringW, ringH, ringThick), mats.beam);
    b.position.set(0, ringY, zSign * (ringL / 2 - ringThick / 2));
    b.castShadow = true;
    b.receiveShadow = true;
    group.add(b);
  }
  for (const xSign of [-1, 1]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(ringThick, ringH, ringL), mats.beam);
    b.position.set(xSign * (ringW / 2 - ringThick / 2), ringY, 0);
    b.castShadow = true;
    b.receiveShadow = true;
    group.add(b);
  }

  // --- Tiang teras (menopang lantai emper di depan) ---
  const porchPostH = HOUSE.floorBottom - STILTS.stoneHeight;
  const porchGeo = new THREE.CylinderGeometry(
    STILTS.postRadiusTop,
    STILTS.postRadiusBottom,
    porchPostH,
    STILTS.postSegments,
  );
  const porchStoneGeo = new THREE.CylinderGeometry(
    STILTS.stoneRadiusTop,
    STILTS.stoneRadiusBottom,
    STILTS.stoneHeight,
    STILTS.stoneSegments,
  );
  porchStoneGeo.rotateY(Math.PI / 8);

  for (let i = 0; i < STILTS.porchPosts; i++) {
    const x = (i === 0 ? -1 : 1) * (HOUSE.halfWidth - STILTS.insetX);
    const z = HOUSE.halfLength + HOUSE.porchDepth - 0.55;

    const stone = new THREE.Mesh(porchStoneGeo, mats.stone);
    stone.position.set(x, STILTS.stoneHeight / 2, z);
    stone.castShadow = true;
    stone.receiveShadow = true;

    const post = new THREE.Mesh(porchGeo, mats.post);
    post.position.set(x, STILTS.stoneHeight + porchPostH / 2, z);
    post.castShadow = true;
    post.receiveShadow = true;

    group.add(stone, post);
  }

  // Balok tepi teras
  const porchBeam = new THREE.Mesh(
    new THREE.BoxGeometry(HOUSE.halfWidth * 2 - 0.3, STILTS.beamHeight, STILTS.beamWidth),
    mats.beam,
  );
  porchBeam.position.set(0, beamY, HOUSE.halfLength + HOUSE.porchDepth - 0.55);
  porchBeam.castShadow = true;
  porchBeam.receiveShadow = true;
  group.add(porchBeam);

  // Warna gelap di dalam kolong supaya terasa "ruang kosong" seperti foto
  group.userData.darkness = COLORS.black;

  return group;
}

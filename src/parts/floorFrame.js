import * as THREE from 'three';
import { HOUSE, STILTS } from '../params.js';
import { getMaterials } from '../materials.js';

export function createFloorFrame() {
  const mats = getMaterials();
  const group = new THREE.Group();
  group.name = 'floorFrame';

  const zBack = -(HOUSE.halfLength + 0.1);
  const zFront = HOUSE.porchZ;
  const floorLength = zFront - zBack;
  const floorCenterZ = (zBack + zFront) / 2;

  // --- Gelagar (joist) memanjang, di bawah papan ---
  const joistCount = 9;
  const joistW = 0.16;
  const joistH = 0.22;
  const joistY = HOUSE.floorBottom + joistH / 2;
  const totalWidth = HOUSE.width + HOUSE.floorMarginX * 2;

  for (let i = 0; i < joistCount; i++) {
    const t = i / (joistCount - 1);
    const x = -totalWidth / 2 + 0.12 + t * (totalWidth - 0.24);
    const joist = new THREE.Mesh(new THREE.BoxGeometry(joistW, joistH, floorLength), mats.beam);
    joist.position.set(x, joistY, floorCenterZ);
    joist.castShadow = true;
    joist.receiveShadow = true;
    group.add(joist);
  }

  // --- Papan lantai (instanced) ---
  const plankCount = Math.floor(totalWidth / HOUSE.plankWidth);
  const plankGeo = new THREE.BoxGeometry(
    HOUSE.plankWidth - HOUSE.plankGap,
    HOUSE.floorThickness,
    floorLength,
  );
  const planks = new THREE.InstancedMesh(plankGeo, mats.plank, plankCount);
  planks.name = 'papanLantai';
  planks.castShadow = true;
  planks.receiveShadow = true;

  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3(1, 1, 1);
  const p = new THREE.Vector3();
  const y = HOUSE.floorY - HOUSE.floorThickness / 2;

  for (let i = 0; i < plankCount; i++) {
    const x = -totalWidth / 2 + HOUSE.plankWidth / 2 + i * HOUSE.plankWidth;
    p.set(x, y, floorCenterZ);
    m.compose(p, q, s);
    planks.setMatrixAt(i, m);
  }
  planks.instanceMatrix.needsUpdate = true;
  group.add(planks);

  // --- Balok tepi lantai teras (mengunci ujung papan) ---
  const edgeBeam = new THREE.Mesh(
    new THREE.BoxGeometry(totalWidth, 0.16, 0.14),
    mats.beam,
  );
  edgeBeam.position.set(0, HOUSE.floorY - 0.1, HOUSE.porchZ - 0.07);
  edgeBeam.castShadow = true;
  edgeBeam.receiveShadow = true;
  group.add(edgeBeam);

  // --- Balok tepi samping lantai teras ---
  for (const sign of [-1, 1]) {
    const b = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.16, HOUSE.porchDepth + 0.1),
      mats.beam,
    );
    b.position.set(
      sign * (HOUSE.halfWidth + HOUSE.floorMarginX - 0.06),
      HOUSE.floorY - 0.1,
      HOUSE.halfLength + HOUSE.porchDepth / 2,
    );
    b.castShadow = true;
    b.receiveShadow = true;
    group.add(b);
  }

  // Simpan tinggi tiang struktur bawah untuk dipakai file lain bila perlu
  group.userData.postTop = HOUSE.floorBottom - STILTS.beamHeight;

  return group;
}

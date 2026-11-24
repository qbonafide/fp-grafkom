import * as THREE from 'three';
import { HOUSE, STAIRS } from '../params.js';
import { getMaterials } from '../materials.js';

export function createStairs() {
  const mats = getMaterials();
  const group = new THREE.Group();
  group.name = 'stairs';

  const dz = STAIRS.zBottom - STAIRS.zTop; // jarak horizontal
  const dy = HOUSE.floorY; // jarak vertikal
  const length = Math.hypot(dz, dy);
  const angle = Math.atan2(dz, dy); // kemiringan dari sumbu vertikal

  const local = new THREE.Group();
  local.position.set(0, 0, STAIRS.zBottom);
  local.rotation.x = -angle; // bagian atas bergerak ke arah -Z (menuju rumah)

  const railW = STAIRS.railThickness;
  const railD = 0.14;

  for (const sign of [-1, 1]) {
    const rail = new THREE.Mesh(
      new THREE.BoxGeometry(railW, length + 0.1, railD),
      mats.beam,
    );
    rail.position.set(sign * (STAIRS.width / 2), (length + 0.1) / 2 - 0.05, 0);
    rail.castShadow = true;
    rail.receiveShadow = true;
    local.add(rail);
  }

  // Anak tangga
  const stepGeo = new THREE.BoxGeometry(
    STAIRS.width + 0.16,
    STAIRS.stepThickness,
    STAIRS.stepDepth,
  );
  for (let i = 0; i < STAIRS.steps; i++) {
    const t = (i + 0.5) / STAIRS.steps;
    const y = t * length;
    const step = new THREE.Mesh(stepGeo, mats.bamboo);
    step.position.set(0, y, 0);
    step.rotation.x = angle; // biarkan datar (horizontal)
    step.castShadow = true;
    step.receiveShadow = true;
    local.add(step);
  }

  group.add(local);

  // Balok penyangga bawah (menapak di tanah)
  const foot = new THREE.Mesh(
    new THREE.BoxGeometry(STAIRS.width + 0.4, 0.12, 0.5),
    mats.beam,
  );
  foot.position.set(0, 0.06, STAIRS.zBottom);
  foot.castShadow = true;
  foot.receiveShadow = true;
  group.add(foot);

  return group;
}

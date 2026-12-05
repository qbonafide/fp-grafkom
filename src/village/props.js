import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { groundHeight } from './terrain.js';
import { mulberry32 } from '../textures/noise.js';
import { toWorld } from './plan.js';

/** Small props: firewood under the houses, clay jars by the stairs. */

/** Clay jar from a lathe profile. */
function jarGeometry(h, r) {
  const prof = [
    [0.0, 0], [0.55, 0], [0.8, 0.08], [0.98, 0.3], [1.0, 0.45], [0.92, 0.62], [0.7, 0.8],
    [0.52, 0.88], [0.5, 0.94], [0.58, 0.97], [0.58, 1.0], [0.46, 1.0], [0.44, 0.95],
  ].map(([x, y]) => new THREE.Vector2(x * r, y * h));
  return new THREE.LatheGeometry(prof, 22);
}

function logGeometry(len, r, seed) {
  const g = new THREE.CylinderGeometry(r, r * 1.05, len, 9, 1);
  g.rotateZ(Math.PI / 2);
  const pos = g.attributes.position;
  const rnd = mulberry32(seed);
  for (let i = 0; i < pos.count; i++) {
    pos.setY(i, pos.getY(i) * (0.9 + rnd() * 0.15));
    pos.setZ(i, pos.getZ(i) * (0.9 + rnd() * 0.15));
  }
  g.computeVertexNormals();
  const tone = 0.8 + rnd() * 0.3;
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(pos.count * 3).fill(tone), 3));
  return g;
}

export function createProps(plan, mats) {
  const group = new THREE.Group();
  group.name = 'detailHidup';
  const rnd = mulberry32(99);

  const spots = []; // world boxes for click / F info
  const logs = [];
  for (const h of plan.houses) {
    if (rnd() < 0.3) continue;
    const s = h.params.scale ?? 1.12;
    // between the stilts
    const [cx, cz] = toWorld(h, 1.83 * s, -1.07 * s);
    const gy = groundHeight(cx, cz);
    spots.push({ key: 'kayuBakar', box: new THREE.Box3(new THREE.Vector3(cx - 0.55, gy, cz - 0.55), new THREE.Vector3(cx + 0.55, gy + 0.45, cz + 0.55)) });
    for (let row = 0; row < 3; row++) {
      for (let c = 0; c < 6 - row; c++) {
        const g = logGeometry(1.0, 0.06 + rnd() * 0.02, k2(h, row, c));
        g.rotateY(Math.PI / 2 + (rnd() - 0.5) * 0.12);
        g.translate((c - (5 - row) / 2) * 0.14, 0.07 + row * 0.12, 0);
        g.rotateY(h.rotY);
        g.translate(cx, groundHeight(cx, cz), cz);
        logs.push(g);
      }
    }
  }
  if (logs.length) {
    const m = new THREE.Mesh(mergeGeometries(logs), mats.wood);
    m.castShadow = m.receiveShadow = true;
    m.name = 'kayuBakar';
    group.add(m);
  }

  const clay = new THREE.MeshStandardMaterial({ color: 0x7a4a32, roughness: 0.8, metalness: 0 });
  for (const h of plan.houses) {
    const s = h.params.scale ?? 1.12;
    const n = 1 + Math.floor(rnd() * 3);
    for (let k = 0; k < n; k++) {
      // beside the stair, not blocking its foot
      const [x, z] = toWorld(h, -4.75 * s - rnd() * 0.3, (2.2 + k * 0.65) * s);
      const jar = new THREE.Mesh(jarGeometry(0.5 + rnd() * 0.2, 0.26 + rnd() * 0.06), clay);
      jar.position.set(x, groundHeight(x, z) - 0.02, z);
      jar.castShadow = jar.receiveShadow = true;
      jar.userData.info = 'tempayanLuar';
      const jy = groundHeight(x, z);
      spots.push({ key: 'tempayanLuar', box: new THREE.Box3(new THREE.Vector3(x - 0.33, jy, z - 0.33), new THREE.Vector3(x + 0.33, jy + 0.72, z + 0.33)) });
      group.add(jar);
    }
  }
  group.userData.spots = spots;
  return group;
}

const k2 = (h, a, b) => Math.round(h.x * 13 + a * 7 + b * 3);

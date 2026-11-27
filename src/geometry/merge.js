import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const KEEP_ATTRIBUTES = ['position', 'normal', 'uv', 'uv1', 'color', 'endGrain'];

/**
 * Samakan set atribut semua geometri agar bisa digabung: atribut yang tidak
 * ada diisi nilai netral (uv1 = salinan uv, color = putih, endGrain = 0).
 */
function normalizeGeometry(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();

  for (const name of Object.keys(g.attributes)) {
    if (!KEEP_ATTRIBUTES.includes(name)) g.deleteAttribute(name);
  }
  const count = g.attributes.position.count;
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  if (!g.attributes.uv1) g.setAttribute('uv1', g.attributes.uv.clone());
  if (!g.attributes.color) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3).fill(1), 3));
  if (!g.attributes.endGrain) g.setAttribute('endGrain', new THREE.BufferAttribute(new Float32Array(count), 1));
  return g;
}

/**
 * Gabungkan semua Mesh biasa di dalam `root` menjadi satu Mesh per material.
 * InstancedMesh, Points, Line, dan mesh bertanda `userData.noMerge` dilewati.
 *
 * @param {THREE.Object3D} root
 * @returns {{before:number, after:number}}
 */
export function mergeStaticMeshes(root) {
  root.updateMatrixWorld(true);

  const invRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const buckets = new Map();
  const victims = [];
  let before = 0;

  root.traverse((obj) => {
    if (!obj.isMesh || obj.isInstancedMesh) return;
    if (Array.isArray(obj.material)) return;
    if (!obj.material || obj.userData.noMerge) return;

    before++;

    const key = obj.material.uuid;
    if (!buckets.has(key)) {
      buckets.set(key, { material: obj.material, geos: [], cast: false, receive: false });
    }
    const bucket = buckets.get(key);

    const local = new THREE.Matrix4().multiplyMatrices(invRoot, obj.matrixWorld);
    const g = normalizeGeometry(obj.geometry);
    g.applyMatrix4(local);
    bucket.geos.push(g);

    bucket.cast = bucket.cast || obj.castShadow;
    bucket.receive = bucket.receive || obj.receiveShadow;
    victims.push(obj);
  });

  for (const obj of victims) obj.parent?.remove(obj);

  let after = 0;
  for (const bucket of buckets.values()) {
    if (bucket.geos.length === 0) continue;

    const merged = bucket.geos.length === 1
      ? bucket.geos[0]
      : mergeGeometries(bucket.geos, false);

    if (!merged) {
      // fallback: kalau gagal gabung, kembalikan apa adanya satu per satu
      for (const g of bucket.geos) {
        const m = new THREE.Mesh(g, bucket.material);
        m.castShadow = bucket.cast;
        m.receiveShadow = bucket.receive;
        root.add(m);
        after++;
      }
      continue;
    }

    if (bucket.geos.length > 1) {
      for (const g of bucket.geos) g.dispose();
    }

    const mesh = new THREE.Mesh(merged, bucket.material);
    mesh.castShadow = bucket.cast;
    mesh.receiveShadow = bucket.receive;
    mesh.userData.merged = true;
    root.add(mesh);
    after++;
  }

  return { before, after };
}

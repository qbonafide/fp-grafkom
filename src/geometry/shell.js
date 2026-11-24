/**
 *
 *  Atap Tongkonan BUKAN bidang datar. Ia permukaan parametrik:
 *      P(u, v)  dengan  u = posisi sepanjang rumah (Z)
 *                       v = posisi dari tepi kiri (-1) ke bubungan (0) ke tepi kanan (+1)
 *
 *  Dengan mendefinisikan satu fungsi `pointAt(u, v)`, kita bisa membuat:
 *    - permukaan atas atap (v = -1..1)
 *    - permukaan bawah atap (offset -thickness pada Y)
 *    - dinding tepi (rim) yang menjahit keduanya
 *
 *  Hasilnya satu BufferGeometry tertutup -> bayangan (shadow) benar, tepi atap
 *  terlihat punya ketebalan, dan tidak ada "kertas" tembus pandang.
 *
 *  Vertex dibuat sebagai grid (nu+1) x (nv+1). Normal dihitung ulang dengan
 *  computeVertexNormals() supaya shading halus (smooth) di sepanjang lengkungan.
 */
import * as THREE from 'three';

/**
 * @param {object} opts
 * @param {(u:number, v:number) => {x:number,y:number,z:number,u?:number,v?:number}} opts.pointAt
 *        u,v ternormalisasi 0..1. Kembalikan posisi + UV opsional.
 * @param {number} opts.nu  jumlah segmen arah u
 * @param {number} opts.nv  jumlah segmen arah v
 * @param {number} opts.thickness  ketebalan (satuan dunia, arah -Y)
 * @param {number} opts.uvScale    pengali UV bawaan (kalau pointAt tidak memberi UV)
 */export function buildShellGeometry({ pointAt, nu = 64, nv = 24, thickness = 0.2, uvScale = 1 }) {
  const cols = nv + 1;
  const rows = nu + 1;
  const layerCount = rows * cols;

  const positions = new Float32Array(layerCount * 2 * 3);
  const uvs = new Float32Array(layerCount * 2 * 2);
  const indices = [];

  // --- 1. Dua lapisan vertex: atas (0) dan bawah (1) ---
  for (let layer = 0; layer < 2; layer++) {
    const yOffset = layer === 0 ? 0 : -thickness;
    for (let i = 0; i < rows; i++) {
      const u = i / nu;
      for (let j = 0; j < cols; j++) {
        const v = j / nv;
        const p = pointAt(u, v);
        const idx = layer * layerCount + i * cols + j;

        positions[idx * 3 + 0] = p.x;
        positions[idx * 3 + 1] = p.y + yOffset;
        positions[idx * 3 + 2] = p.z;

        uvs[idx * 2 + 0] = p.u !== undefined ? p.u : u * uvScale;
        uvs[idx * 2 + 1] = p.v !== undefined ? p.v : v * uvScale;
      }
    }
  }

  const topIndex = (i, j) => i * cols + j;
  const botIndex = (i, j) => layerCount + i * cols + j;

  // --- 2. Muka atas (normal menghadap +Y) ---
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const a = topIndex(i, j);
      const b = topIndex(i, j + 1);
      const c = topIndex(i + 1, j);
      const d = topIndex(i + 1, j + 1);
      indices.push(a, c, b, b, c, d);
    }
  }

  // --- 3. Muka bawah (winding dibalik -> normal menghadap -Y) ---
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const a = botIndex(i, j);
      const b = botIndex(i, j + 1);
      const c = botIndex(i + 1, j);
      const d = botIndex(i + 1, j + 1);
      indices.push(a, b, c, b, d, c);
    }
  }

  // --- 4. Rim: jahitan tepi supaya cangkang tertutup ---
  const quad = (p0, p1, p2, p3) => indices.push(p0, p1, p2, p0, p2, p3);

  // tepi v = 0 (sisi kiri, normal keluar -X)
  for (let i = 0; i < nu; i++) {
    quad(topIndex(i, 0), botIndex(i, 0), topIndex(i + 1, 0), botIndex(i + 1, 0));
  }
  // tepi v = nv (sisi kanan, normal keluar +X)
  for (let i = 0; i < nu; i++) {
    quad(topIndex(i, nv), topIndex(i + 1, nv), botIndex(i, nv), botIndex(i + 1, nv));
  }
  // tepi u = 0 (belakang, normal keluar -Z)
  for (let j = 0; j < nv; j++) {
    quad(topIndex(0, j), topIndex(0, j + 1), botIndex(0, j), botIndex(0, j + 1));
  }
  // tepi u = nu (depan, normal keluar +Z)
  for (let j = 0; j < nv; j++) {
    quad(topIndex(nu, j), botIndex(nu, j), topIndex(nu, j + 1), botIndex(nu, j + 1));
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Isi celah ujung (gable) dengan kipas segitiga dari titik tengah bawah
 * ke kurva penampang atap. Dipakai untuk menutup muka depan/belakang atap.
 *
 * @param {Array<{x:number,y:number,z:number}>} curve  titik-titik penampang (kiri -> kanan)
 * @param {{x:number,y:number,z:number}} basePoint     titik pusat bawah (di ketinggian eave)
 * @param {boolean} flip  balik winding kalau arah hadap salah
 */
export function buildGableGeometry(curve, basePoint, flip = false) {
  const positions = [];
  const uvs = [];
  const indices = [];

  // index 0 = titik dasar
  positions.push(basePoint.x, basePoint.y, basePoint.z);
  uvs.push(0.5, 0);

  // bounding untuk UV
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of curve) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  const spanX = maxX - minX || 1;
  const spanY = maxY - minY || 1;

  for (const p of curve) {
    positions.push(p.x, p.y, p.z);
    uvs.push((p.x - minX) / spanX, (p.y - minY) / spanY);
  }

  for (let i = 1; i < curve.length; i++) {
    if (flip) indices.push(0, i + 1, i);
    else indices.push(0, i, i + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mulberry32 } from '../../textures/noise.js';
import { shadowed } from '../util.js';

/**
 * Tanduk kerbau (tedong) pada tulak somba.
 *
 * Satu tanduk = tabung melengkung (BufferGeometry kustom) dengan:
 *  - penampang elips pipih (bukan lingkaran) yang meruncing ke ujung,
 *  - cincin bergerigi di pangkal (modulasi radius),
 *  - warna per-vertex: pangkal abu-hitam -> tengah hitam -> ujung gading,
 *    ditambah guratan memanjang (retakan) dari noise.
 * Tiap pasang sedikit berbeda ukuran, sudut, dan warna.
 */

// Warna mengikuti foto tanduk lapuk di tulak somba: pangkal abu, badan pucat
// abu-gading dengan guratan gelap, menggelap ke ujung.
const C_BASE = new THREE.Color(0x857e72);
const C_MID = new THREE.Color(0xb8ae99);
const C_TIP = new THREE.Color(0x2a2622);

/**
 * @param {object} o
 * @param {number} o.side   -1 kiri, +1 kanan
 * @param {number} o.length panjang sepanjang lengkung
 * @param {number} o.radius radius pangkal
 * @param {function} o.rnd  PRNG
 */
export function hornGeometry({ side, length, radius, rnd, sweepBack, droop, rise, tone }) {
  // Lengkung khas kerbau: keluar ke samping, sedikit turun, lalu melengkung
  // ke belakang (membungkus tiang) dan naik di ujung (bulan sabit).
  const L = length;
  const pts = [
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(side * 0.3 * L, -droop * L, -0.03 * L),
    new THREE.Vector3(side * 0.52 * L, (-droop * 0.4 + 0.04) * L, -sweepBack * 0.5 * L),
    new THREE.Vector3(side * 0.55 * L, rise * L, -sweepBack * L),
  ];
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');

  const segs = 28;
  const radial = 14;
  const frames = curve.computeFrenetFrames(segs, false);
  const pos = [];
  const col = [];
  const idx = [];
  const P = new THREE.Vector3();
  const c = new THREE.Color();
  const streakSeed = rnd() * 100;

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    curve.getPointAt(t, P);
    const N = frames.normals[i];
    const B = frames.binormals[i];

    // meruncing: tebal di pangkal, runcing di ujung
    let r = radius * Math.pow(1 - t, 0.7) + 0.004;
    // cincin bergerigi di 40% pangkal
    if (t < 0.4) r *= 1 + 0.1 * (1 - t / 0.4) * Math.pow(Math.abs(Math.sin(t * 70)), 3);

    // warna sepanjang tanduk
    if (t < 0.3) c.copy(C_BASE).lerp(C_MID, t / 0.3);
    else c.copy(C_MID).lerp(C_TIP, Math.pow((t - 0.3) / 0.7, 1.8));
    c.multiplyScalar(tone);

    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      // penampang elips pipih: lebar penuh pada N, 0.58 pada B
      const ca = Math.cos(a) * r;
      const sa = Math.sin(a) * r * 0.58;
      pos.push(P.x + N.x * ca + B.x * sa, P.y + N.y * ca + B.y * sa, P.z + N.z * ca + B.z * sa);
      // guratan memanjang gelap (retakan & lapuk)
      const sw = Math.sin(a * 7 + streakSeed + t * 4) * Math.sin(a * 3 - streakSeed * 0.7);
      const streak = 0.62 + 0.38 * (0.5 + 0.5 * Math.tanh(sw * 4));
      col.push(c.r * streak, c.g * streak, c.b * streak);
    }
  }
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * (radial + 1) + j;
      const b = a + radial + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

let hornMats = null;
function getHornMaterials() {
  if (hornMats) return hornMats;
  hornMats = {
    horn: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0 }),
    bone: new THREE.MeshStandardMaterial({ color: 0xcfc5b0, roughness: 0.9, metalness: 0 }),
  };
  return hornMats;
}

/**
 * Tumpukan pasangan tanduk di muka tiang (menghadap +Z).
 * @param {object} P   parameter rumah
 * @param {{x:number,z:number,size:number}} post  tiang tulak somba depan
 */
export function createHornStack(P, post) {
  const H = P.horns;
  const mats = getHornMaterials();
  const g = new THREE.Group();
  g.name = 'horns';
  const rnd = mulberry32(P.seed * 7919 + 17);
  const faceZ = post.z + post.size / 2;
  const top = P.derived.wallTop + H.topOffset;

  for (let k = 0; k < H.pairs; k++) {
    const y = top - k * H.pitch;
    // pasang di bawah sedikit lebih kecil, plus variasi acak tiap pasang
    const size = (1 - k * 0.012) * (0.88 + rnd() * 0.24);
    const len = H.length * size;
    const rad = H.baseRadius * size;
    const sweepBack = 0.36 + rnd() * 0.12; // melengkung ke belakang membungkus tiang
    const droop = 0.05 + rnd() * 0.05;
    const rise = 0.38 + rnd() * 0.14; // ujung naik tinggi (bentuk U)
    const tone = 0.8 + rnd() * 0.4;
    const tilt = (rnd() - 0.5) * 0.12;

    const pair = new THREE.Group();
    pair.position.set(post.x, y, faceZ + 0.05);
    pair.rotation.z = tilt;

    // tulang dahi (frontal bone): pelat putih membulat di antara pangkal tanduk
    const bw = 0.28 * size + 0.06;
    const bone = shadowed(new THREE.Mesh(new RoundedBoxGeometry(bw, 0.27 * size, 0.1, 3, 0.04), mats.bone));
    bone.position.set(0, -0.01, 0);
    pair.add(bone);

    for (const side of [-1, 1]) {
      const geo = hornGeometry({
        side,
        length: len * (0.97 + rnd() * 0.06),
        radius: rad,
        rnd,
        sweepBack: sweepBack + (rnd() - 0.5) * 0.05,
        droop,
        rise,
        tone,
      });
      const horn = shadowed(new THREE.Mesh(geo, mats.horn));
      horn.position.set(side * (bw / 2 - 0.02), 0, -0.01);
      pair.add(horn);
    }
    g.add(pair);
  }
  return g;
}

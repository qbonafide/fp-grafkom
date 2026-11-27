import * as THREE from 'three';
import { mulberry32 } from '../../textures/noise.js';
import { buildTaperedTube } from '../../geometry/taperedTube.js';
import { hornGeometry } from './horns.js';
import { shadowed } from '../util.js';

/**
 * Kabongo: kepala kerbau berukir di muka rumah, dan katik: kepala burung
 * berleher panjang di atasnya. Semua geometri dideformasi dari bentuk dasar
 * (bola, tabung) lewat fungsi anatomi, bukan ditempel dari primitif mentah.
 */

let mats = null;
function getMats() {
  if (mats) return mats;
  const std = (o) => new THREE.MeshStandardMaterial({ metalness: 0, roughness: 0.7, ...o });
  mats = {
    head: std({ vertexColors: true, roughness: 0.78 }), // cat matte di kayu
    horn: std({ vertexColors: true, roughness: 0.5 }),
    eye: std({ color: 0x0b0908, roughness: 0.25 }),
    eyeWhite: std({ color: 0xe8e0cc, roughness: 0.5 }),
    katikBody: std({ color: 0x1c1714 }),
    katikRed: std({ color: 0xa3281f }),
    katikYellow: std({ color: 0xd2a043 }),
    katikWhite: std({ color: 0xe6dcc6 }),
  };
  return mats;
}

const gauss = (x, c, w) => Math.exp(-(((x - c) / w) ** 2));

/**
 * Kepala kerbau: bola yang dideformasi menjadi tengkorak memanjang dengan
 * dahi rata, moncong menyempit lalu menggembung di ujung, lubang hidung
 * cekung (lebih gelap), dan rahang bawah sedikit lebih sempit.
 * Sumbu: x lateral, y atas, z ke depan (moncong).
 */
function headGeometry(base, patchRnd = null) {
  const g = new THREE.SphereGeometry(1, 48, 32);
  const pos = g.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  const dark = new THREE.Color(0x070605);
  const muzzle = base.clone().lerp(new THREE.Color(0x5a534b), 0.3);
  const v = new THREE.Vector3();
  const smooth = (a, b, x) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  // superelips: penampang lebih kotak daripada lingkaran (tengkorak sapi)
  const sq = (t) => Math.sign(t) * Math.pow(Math.abs(t), 0.72);
  // belang hitam acak (kerbau belang / tedong bonga) bila patchRnd diberikan
  const blotch = new THREE.Color(0x141110);
  // (koordinat bola asli: x lateral, y = arah moncong, -z = atas)
  const blobs = patchRnd
    ? [
        // belang di sekitar kedua mata dan satu di dahi, lalu beberapa acak
        { d: new THREE.Vector3(0.9, -0.15, -0.3).normalize(), r: 0.32 },
        { d: new THREE.Vector3(-0.9, -0.1, -0.35).normalize(), r: 0.26 },
        { d: new THREE.Vector3(0.25, -0.35, -0.9).normalize(), r: 0.3 },
        ...Array.from({ length: 4 }, () => ({
          d: new THREE.Vector3(patchRnd() - 0.5, patchRnd() - 0.6, patchRnd() - 0.5).normalize(),
          r: 0.2 + patchRnd() * 0.2,
        })),
      ]
    : [];

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    // SphereGeometry: kutub di Y. Putar agar sumbu panjang = Z.
    const px = v.x;
    const py = -v.z;
    const pz = v.y;
    const u = (pz + 1) / 2; // 0 tengkuk, 1 ujung moncong

    // dahi lebar sampai ±setengah panjang, lalu menyempit ke moncong yang menggembung
    const halfW = 0.2 - 0.085 * smooth(0.38, 0.86, u) + 0.04 * gauss(u, 0.95, 0.09);
    const halfH = 0.155 - 0.05 * smooth(0.3, 0.9, u) + 0.022 * gauss(u, 0.95, 0.09);
    let x = sq(px) * halfW;
    let y = sq(py) * halfH;
    // moncong tumpul: ujung depan dipadatkan
    const z = (u - 0.33) * 0.52 - 0.04 * smooth(0.85, 1, u);

    if (y > 0) y *= 0.8; // dahi & batang hidung rata
    if (y < 0) x *= 0.88; // rahang bawah lebih sempit
    // tonjolan tengkuk di antara pangkal tanduk
    y += 0.03 * gauss(u, 0.12, 0.1) * Math.max(0, py);
    // tonjolan alis di atas mata
    y += 0.02 * gauss(u, 0.42, 0.06) * Math.max(0, py) * gauss(Math.abs(px), 0.8, 0.2);

    // lubang hidung: cekungan dalam di depan moncong
    let nostril = 0;
    for (const s of [-1, 1]) {
      const d2 = (x - s * 0.048) ** 2 + (y - 0.01) ** 2;
      nostril = Math.max(nostril, Math.exp(-d2 / 0.0005) * gauss(u, 1, 0.07));
    }
    const k = 1 - 0.18 * nostril;
    pos.setXYZ(i, x * k, y * k, z - 0.04 * nostril);

    // garis mulut: alur gelap melintang di moncong bawah
    const mouth = gauss(py, -0.3, 0.07) * smooth(0.72, 0.9, u);

    let patch = 0;
    for (const b of blobs) patch = Math.max(patch, smooth(b.r, b.r * 0.7, v.distanceTo(b.d)));
    c.copy(base)
      .lerp(blotch, patch)
      .lerp(muzzle, Math.max(0, (u - 0.7) / 0.3) ** 2)
      .lerp(dark, Math.min(1, nostril * 1.8 + mouth * 0.8));
    col[i * 3] = c.r;
    col[i * 3 + 1] = c.g;
    col[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/** Telinga: daun pipih (bola dipipihkan) yang sedikit menekuk. */
function earGeometry() {
  const g = new THREE.SphereGeometry(1, 16, 10);
  const pos = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const along = (v.x + 1) / 2;
    pos.setXYZ(i, v.x * 0.11, v.y * 0.022 + 0.02 * along * along, v.z * (0.055 - 0.02 * along));
  }
  g.computeVertexNormals();
  return g;
}

function colorize(geo, color) {
  const n = geo.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) color.toArray(a, i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return geo;
}

/**
 * Satu kabongo menghadap +Z, pangkal leher di titik asal.
 * @param {object} o
 * @param {number} o.scale
 * @param {THREE.Color} o.color  warna cat kepala
 * @param {number} o.seed
 */
export function createKabongo({ scale = 1, color = new THREE.Color(0x1d1916), seed = 1, patches = false }) {
  const M = getMats();
  const rnd = mulberry32(seed);
  const root = new THREE.Group();
  root.name = 'kabongo';

  // leher pendek tertanam di balok
  const neck = shadowed(
    new THREE.Mesh(colorize(new THREE.CylinderGeometry(0.11, 0.13, 0.22, 16).rotateX(Math.PI / 2), color), M.head),
  );
  neck.position.set(0, 0, 0.08);
  root.add(neck);

  // kepala menunduk ±32°
  const head = new THREE.Group();
  head.position.set(0, 0.02, 0.24);
  head.rotation.x = THREE.MathUtils.degToRad(32);
  root.add(head);
  head.add(shadowed(new THREE.Mesh(headGeometry(color, patches ? mulberry32(seed * 3 + 7) : null), M.head)));

  // mata: bola gelap kecil tertanam di bawah tonjolan alis, dengan kelopak
  for (const s of [-1, 1]) {
    const eye = shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.02, 12, 8), M.eye));
    eye.position.set(s * 0.148, 0.045, 0.06);
    eye.scale.set(0.7, 0.85, 1.1);
    head.add(eye);
    const lid = shadowed(new THREE.Mesh(colorize(new THREE.TorusGeometry(0.021, 0.007, 6, 16), color), M.head));
    lid.position.copy(eye.position);
    lid.rotation.y = s * Math.PI / 2;
    head.add(lid);

    // telinga di bawah pangkal tanduk, condong ke samping-bawah
    const ear = shadowed(new THREE.Mesh(colorize(earGeometry(), color), M.head));
    ear.position.set(s * 0.22, 0.05, -0.08);
    ear.rotation.set(0, s * 0.35, s * -0.5);
    if (s < 0) ear.scale.x = -1;
    head.add(ear);
  }

  // tanduk: menyebar ke samping lalu melengkung naik (bulan sabit)
  for (const s of [-1, 1]) {
    const horn = shadowed(
      new THREE.Mesh(
        hornGeometry({
          side: s,
          length: 0.95,
          radius: 0.075,
          rnd,
          sweepBack: 0.3,
          droop: 0.03,
          rise: 0.48,
          tone: 0.95 + rnd() * 0.15,
        }),
        M.horn,
      ),
    );
    horn.position.set(s * 0.13, 0.15, 0.1);
    root.add(horn);
  }

  root.scale.setScalar(scale);
  return root;
}

/**
 * Katik: kepala burung (ayam hutan) berleher panjang melengkung S,
 * jengger bergerigi, paruh runcing, pial merah.
 */
export function createKatik({ scale = 1 } = {}) {
  const M = getMats();
  const root = new THREE.Group();
  root.name = 'katik';

  // leher S yang condong ke depan (bukan tegak)
  const neckCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0.16, 0.1),
    new THREE.Vector3(0, 0.34, 0.2),
    new THREE.Vector3(0, 0.47, 0.38),
    new THREE.Vector3(0, 0.5, 0.56),
  ]);
  const neck = shadowed(
    new THREE.Mesh(
      buildTaperedTube(neckCurve, { tubularSegments: 40, radialSegments: 16, radiusStart: 0.1, radiusEnd: 0.058 }),
      M.katikBody,
    ),
  );
  root.add(neck);

  // pita kuning & merah di leher (ukiran berwarna)
  for (const [t, m] of [[0.08, M.katikRed], [0.22, M.katikYellow], [0.36, M.katikWhite], [0.5, M.katikRed], [0.64, M.katikYellow], [0.78, M.katikWhite]]) {
    const p = neckCurve.getPointAt(t);
    const tan = neckCurve.getTangentAt(t);
    const band = shadowed(new THREE.Mesh(new THREE.TorusGeometry(0.09 - t * 0.04, 0.013, 8, 20), m));
    band.position.copy(p);
    band.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tan);
    root.add(band);
  }

  const headPos = neckCurve.getPointAt(1);
  const head = new THREE.Group();
  head.position.copy(headPos);
  head.rotation.x = -0.15;
  root.add(head);

  const skull = shadowed(new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), M.katikRed));
  skull.scale.set(0.075, 0.085, 0.125);
  skull.position.set(0, 0, 0.04);
  head.add(skull);

  // paruh: tabung meruncing yang sedikit melengkung ke bawah
  const beakCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.005, 0.12),
    new THREE.Vector3(0, -0.015, 0.19),
    new THREE.Vector3(0, -0.04, 0.25),
  ]);
  head.add(
    shadowed(
      new THREE.Mesh(
        buildTaperedTube(beakCurve, { tubularSegments: 10, radialSegments: 10, radiusStart: 0.03, radiusEnd: 0.003 }),
        M.katikYellow,
      ),
    ),
  );

  // jengger bergerigi di atas kepala
  const comb = new THREE.Shape();
  comb.moveTo(-0.08, 0);
  const teeth = 5;
  for (let i = 0; i <= teeth; i++) {
    const x = -0.08 + (0.17 * i) / teeth;
    comb.lineTo(x - 0.017, 0.05 + 0.025 * Math.sin((i / teeth) * Math.PI));
    comb.lineTo(x, 0.012);
  }
  comb.lineTo(0.09, 0);
  const combGeo = new THREE.ExtrudeGeometry(comb, { depth: 0.018, bevelEnabled: false });
  combGeo.translate(0, 0, -0.009);
  combGeo.rotateY(-Math.PI / 2);
  const combMesh = shadowed(new THREE.Mesh(combGeo, M.katikRed));
  combMesh.position.set(0, 0.055, 0.03);
  head.add(combMesh);

  // pial di bawah paruh
  const wattle = shadowed(new THREE.Mesh(new THREE.SphereGeometry(1, 12, 10), M.katikRed));
  wattle.scale.set(0.022, 0.05, 0.03);
  wattle.position.set(0, -0.075, 0.11);
  head.add(wattle);

  for (const s of [-1, 1]) {
    const eyeW = shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.017, 10, 8), M.katikWhite));
    eyeW.position.set(s * 0.05, 0.02, 0.08);
    head.add(eyeW);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.01, 8, 6), M.eye);
    eye.position.set(s * 0.06, 0.02, 0.085);
    head.add(eye);
  }

  root.scale.setScalar(scale);
  return root;
}

/**
 * Pasang kabongo & katik di muka depan rumah, mengikuti untitled.jpg:
 * kabongo utama (hitam) di tengah balok melintang depan, dua kabongo kecil
 * (cokelat-merah) di ujung balok induk sudut depan.
 * (Kabongo besar dan katik di pangkal gable dihapus atas permintaan; generator
 * createKatik tetap tersedia bila nanti dibutuhkan.)
 */
export function createFrontOrnaments(P) {
  const g = new THREE.Group();
  g.name = 'frontOrnaments';
  const { floorBottom, floorHalfWidth, floorHalfLength } = P.derived;
  const SB = P.floorBeams.sill;
  const CB = P.floorBeams.cross;

  const main = createKabongo({ scale: 1.15, color: new THREE.Color(0x1b1715), seed: P.seed * 31 + 1 });
  main.position.set(0, floorBottom + CB.height / 2 - 0.1, floorHalfLength);
  g.add(main);

  const red = new THREE.Color(0x6e2a1d);
  for (const sx of [-1, 1]) {
    const k = createKabongo({ scale: 0.72, color: red, seed: P.seed * 31 + 5 + sx });
    k.position.set(sx * (floorHalfWidth - SB.width / 2 + 0.05), floorBottom + SB.height / 2 - 0.06, floorHalfLength + SB.projection);
    g.add(k);
  }

  return g;
}

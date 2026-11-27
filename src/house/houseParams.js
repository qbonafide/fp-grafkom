/**
 * Parameter satu rumah Tongkonan.
 *
 * Semua ukuran dalam meter. Sumbu: +Y ke atas, +Z = muka depan rumah
 * (menghadap utara di tata kampung), -X = sisi kiri bila dilihat dari depan.
 *
 * Angka default diturunkan dari pengukuran reference/untitled.jpg
 * (lihat tabel proporsi di README). Kampung memakai makeHouseParams()
 * dengan override per rumah untuk variasi.
 */
export const DEFAULT_HOUSE = {
  seed: 1,
  scale: 1.12, // skala seluruh rumah (proporsi tetap); juga dipakai untuk variasi kampung

  body: {
    length: 9.0, // panjang badan (dinding depan -> belakang), hasil fit kamera ke untitled.jpg
    width: 5.9, // lebar badan (dinding kiri -> kanan)
    floorY: 2.85, // permukaan lantai dari tanah
    floorThickness: 0.32, // papan + gelagar
    floorOverhang: 0.18, // lantai menjorok keluar dari bidang dinding
    wallHeight: 2.65, // lantai -> kepala dinding (bawah pita ukir atas)
    wallThickness: 0.12,
  },

  roof: {
    // Riwayat: siluet awal dioptimasi terhadap reference/untitled.jpg (IoU 0,94);
    // lalu atas permintaan: kedua haluan IDENTIK (bentuk tanjakan, jorokan, dan
    // tinggi sama) dan lebih tinggi. Bentuk mengikuti foto referensi: landai di
    // tengah, makin curam ke ujung.

    // Bubungan: titik terendah di tengah badan (simetris)
    ridgeMinY: 8.6,
    ridgeMinZ: 0,

    // Haluan depan & belakang: lengkung perahu yang sama
    frontOverhang: 5.0,
    backOverhang: 5.0,
    frontTipY: 15.0,
    backTipY: 15.0,
    frontPower: 2.3, // >2: tengah landai, ujung menanjak curam ke atas
    backPower: 2.3,

    // Tepi bawah atap (eave)
    eaveY: 5.6, // datar sepanjang badan rumah (sedikit di atas kepala dinding)
    sideOverhang: 0.56, // atap melebar keluar dari dinding samping
    eavePowerFront: 2.0, // eave rendah di pangkal haluan lalu melengkung naik
    eavePowerBack: 2.0,

    // Ujung terpotong: bidang potong kira-kira tegak lurus arah bubungan
    frontTipDepth: 1.5,
    backTipDepth: 1.5,
    frontTipLean: -0.6, // negatif: ujung bubungan menjorok melewati sudut eave
    backTipLean: -0.6,
    tipHalfWidthRatio: 0.42, // ujung menyempit -> meruncing ke atas

    crossPower: 1.58, // penampang melintang: >1 = punggung membulat
    thickness: 0.55, // tepi atap bambu berlapis yang tebal

    segU: 140,
    segV: 40,
  },

  openings: {
    // Pintu samping di bordes tangga (Tongkonan: pintu kecil, ambang tinggi)
    door: { width: 0.8, height: 1.5, sill: 0.28 },
    window: { width: 0.72, height: 0.74, sill: 0.95 },
    front: [-1.4, 1.4], // pusat x jendela di dinding depan
    back: [0],
    left: [2.6], // pusat z jendela dinding kiri (pintu ditambahkan dari stair.landingZ)
    right: [2.6, -1.4],
    framing: 1.15, // jarak maksimum tiang rangka dinding
  },

  floorBeams: {
    sill: { width: 0.3, height: 0.38, projection: 0.55 }, // balok induk memanjang, ujung menjorok
    cross: { width: 0.24, height: 0.3, projection: 0.35 }, // balok melintang depan/belakang
  },

  stilts: {
    rows: 4, // baris tiang sepanjang X
    cols: 5, // kolom tiang sepanjang Z
    size: 0.28, // penampang tiang persegi
    inset: 0.2, // tiang terluar ditarik ke dalam dari bidang dinding
    stoneHeight: 0.4,
    stoneWidth: 0.62,
    tieLevels: [1.0, 2.0], // dua tingkat balok pengikat yang menembus tiang
    tieWidth: 0.11,
    tieHeight: 0.18,
    tieProjection: 0.25, // ujung balok menembus keluar dari tiang terluar
  },

  terrace: {
    depth: 2.6, // menjorok ke depan dari dinding depan
    height: 0.55, // teras rendah dekat tanah
    fenceHeight: 0.85,
  },

  stair: {
    side: -1, // -1 = sisi kiri (dilihat dari depan)
    treads: 12,
    width: 0.9,
    run: 0.35, // kedalaman tiap anak tangga (landai ±30°, sesuai referensi)
    landingDepth: 1.1, // bordes menjorok dari tepi lantai
    landingLength: 1.3, // panjang bordes sepanjang Z
    landingZ: -1.2, // pusat bordes = pusat pintu samping (separuh belakang)
    railHeight: 0.9,
  },

  tulakSomba: {
    frontGap: 3.0, // tiang depan di depan teras, di bawah haluan depan
    backGap: 3.0, // simetris dengan tiang depan
    size: 0.3,
    stoneHeight: 0.7,
    stoneWidth: 0.95,
    crossbars: 3, // palang melintang di bagian atas tiang depan
  },

  horns: {
    pairs: 11, // pasang tanduk kerbau tersusun vertikal di muka tulak somba
    pitch: 0.32, // jarak vertikal antar pasang
    topOffset: -0.1, // pasang teratas relatif kepala dinding
    length: 1.15, // panjang satu tanduk sepanjang lengkungnya (tanduk kerbau dewasa)
    baseRadius: 0.14, // pangkal tanduk tebal
  },
};

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);

function deepMerge(base, over) {
  const out = Array.isArray(base) ? base.slice() : { ...base };
  if (!over) return out;
  for (const [k, v] of Object.entries(over)) {
    out[k] = isObj(v) && isObj(base[k]) ? deepMerge(base[k], v) : v;
  }
  return out;
}

/**
 * Gabungkan override dengan default lalu hitung besaran turunan.
 * @param {object} overrides sebagian dari struktur DEFAULT_HOUSE
 */
export function makeHouseParams(overrides = {}) {
  const P = deepMerge(DEFAULT_HOUSE, overrides);
  const b = P.body;
  P.derived = {
    halfLength: b.length / 2,
    halfWidth: b.width / 2,
    wallTop: b.floorY + b.wallHeight,
    floorBottom: b.floorY - b.floorThickness,
    floorHalfWidth: b.width / 2 + b.floorOverhang,
    floorHalfLength: b.length / 2 + b.floorOverhang,
  };
  return P;
}

export const COLORS = {
  // Empat warna Toraja
  red: '#a32b22',
  redDark: '#7d1f18',
  black: '#17110d',
  white: '#efe3ce',
  yellow: '#d9a441',
  yellowDeep: '#b8842c',

  // Kayu
  woodDark: '#3a2a1e',
  woodMid: '#5a3e2b',
  woodLight: '#7a5638',
  woodGrey: '#6b5b48',

  // Bambu / sirap atap
  bambooDark: '#5c4527',
  bambooMid: '#7d6038',
  bambooLight: '#9a7d4e',
  bambooGrey: '#8a8172',

  // Alam
  stone: '#8c8b84',
  stoneDark: '#5f5e58',
  grass: '#4e6b33',
  grassDry: '#7d8a4a',
  soil: '#6b5540',
  skyTop: '#3f6ea8',
  skyHorizon: '#cfd9de',
  fog: '#c3ccd2',
};

// ---------------------------------------------------------------------------
// Rumah: badan, dinding, lantai
// ---------------------------------------------------------------------------
export const HOUSE = {
  length: 12.0, // panjang badan rumah sepanjang Z
  width: 6.4, // lebar badan rumah sepanjang X
  halfLength: 6.0,
  halfWidth: 3.2,

  wallThickness: 0.14,
  wallHeight: 2.5, // lantai -> tepi atap

  floorY: 2.8, // tinggi PERMUKAAN lantai dari tanah
  floorThickness: 0.2,
  porchDepth: 1.8, // lantai menjorok ke depan (+Z) membentuk teras

  // Lantai (papan)
  plankWidth: 0.26,
  plankGap: 0.012,
  floorMarginX: 0.08, // papan sedikit lebih lebar dari dinding

  // Pintu di muka depan
  door: {
    width: 1.0,
    height: 1.85,
    z: 0, // relatif terhadap pusat muka depan
  },

  // Jendela kecil di dinding samping
  window: {
    width: 0.52,
    height: 0.62,
    count: 3, // per sisi
    sillOffset: 1.0, // dari permukaan lantai
  },
};

// Turunan yang sering dipakai
HOUSE.floorBottom = HOUSE.floorY - HOUSE.floorThickness;
HOUSE.wallTop = HOUSE.floorY + HOUSE.wallHeight;
HOUSE.porchZ = HOUSE.halfLength + HOUSE.porchDepth;

// ---------------------------------------------------------------------------
// Tiang (kaki rumah) + umpak batu
// ---------------------------------------------------------------------------
export const STILTS = {
  rowsX: 3, // jumlah baris melintang (sepanjang X)
  colsZ: 7, // jumlah kolom memanjang (sepanjang Z)
  insetX: 0.6, // tiang paling luar ditarik ke dalam dari tepi dinding
  insetZ: 0.45,

  postRadiusTop: 0.15,
  postRadiusBottom: 0.175,
  postSegments: 12,

  stoneHeight: 0.45,
  stoneRadiusTop: 0.33,
  stoneRadiusBottom: 0.45,
  stoneSegments: 8, // segi delapan -> terlihat dipahat, bukan silinder halus

  beamHeight: 0.28,
  beamWidth: 0.22,

  // Tiang teras (di depan, menopang lantai emper)
  porchPosts: 2,
};

// ---------------------------------------------------------------------------
// Atap — bagian paling menentukan siluet
// ---------------------------------------------------------------------------
export const ROOF = {
  eaveY: 5.3, // = HOUSE.floorY + HOUSE.wallHeight
  ridgeY: 7.6, // titik terendah bubungan (di tengah)

  frontOverhang: 2.3, // atap menjorok melewati dinding depan
  backOverhang: 1.45, // overhang belakang lebih pendek
  flare: 0.55, // atap lebih lebar dari dinding di tiap sisi

  thickness: 0.22,

  // Kenaikan ujung (prow). Depan lebih tinggi dari belakang.
  // PENTING: kenaikan eave HANYA berlaku di area overhang (di luar dinding),
  // supaya garis tepi atap bertemu tepat di atas kepala dinding -> tidak ada celah.
  ridgeLiftFront: 1.5,
  ridgeLiftBack: 1.1,
  eaveLiftFront: 0.95,
  eaveLiftBack: 0.7,

  endPower: 2.35, // eksponen lengkung bubungan ke arah ujung
  crossPower: 1.15, // eksponen lengkung penampang (ridge -> eave)
  eaveCurl: 0.25, // tepi atap sedikit mengangkat

  tipTaper: 0.45, // atap menyempit di ujung (haluan perahu)

  segmentsU: 96, // segmen memanjang (Z)
  segmentsV: 32, // segmen melintang (ridge -> eave)

  ridgeRadius: 0.15, // bubungan (garis punggung)

  // Papan tepi (fascia) di bawah eave
  fasciaHeight: 0.22,
  fasciaThickness: 0.06,

  // Papan penutup celah antara kepala dinding dan sisi bawah atap.
  // Di rumah asli ini adalah papan ukir memanjang di bawah tepi atap.
  friezeOverlap: 0.1,
};

ROOF.zFront = HOUSE.halfLength + ROOF.frontOverhang; // 8.30
ROOF.zBack = -(HOUSE.halfLength + ROOF.backOverhang); // -7.45
ROOF.totalLength = ROOF.zFront - ROOF.zBack; // 15.75
ROOF.halfWidth = HOUSE.halfWidth + ROOF.flare; // 3.75

// ---------------------------------------------------------------------------
// Gable (muka atap depan/belakang)
// ---------------------------------------------------------------------------
export const GABLE = {
  // Muka gable diletakkan TEPAT di bidang dinding (bukan di ujung atap),
  // sehingga segitiga muka menutup badan rumah dan atap menjorok melewatinya.
  inset: 0.05,
};

// ---------------------------------------------------------------------------
// Tangga depan
// ---------------------------------------------------------------------------
export const STAIRS = {
  width: 0.9,
  railThickness: 0.09,
  steps: 8,
  stepThickness: 0.07,
  stepDepth: 0.26,
  zTop: HOUSE.porchZ - 0.05,
  zBottom: HOUSE.porchZ + 1.55, // menjulur ke depan
};

// ---------------------------------------------------------------------------
// Lingkungan
// ---------------------------------------------------------------------------
export const ENV = {
  groundSize: 90,
  groundSegments: 1,
  shadowMapSize: 2048,
  fogNear: 30,
  fogFar: 95,

  sun: {
    intensity: 2.5,
    color: '#fff1d6',
    azimuthDeg: 45, // diatur UI
    elevationDeg: 42,
    distance: 34,
  },
  hemi: {
    sky: '#bcd4e6',
    ground: '#5b4a35',
    intensity: 0.85,
  },
  ambient: {
    color: '#8fa2b5',
    intensity: 0.18,
  },
};

// ---------------------------------------------------------------------------
// Kamera & render
// ---------------------------------------------------------------------------
export const CAMERA = {
  fov: 42,
  near: 0.1,
  far: 400,
  position: [16.5, 8.2, 18.5],
  target: [0, 5.0, 0.4],
  minDistance: 9,
  maxDistance: 62,
  maxPolarAngle: Math.PI * 0.495, // cegah kamera tembus tanah
};

// ---------------------------------------------------------------------------
// Tekstur
// ---------------------------------------------------------------------------
export const TEX = {
  size: 512,
  anisotropy: 8,
  wood: { size: 512 },
  carving: { size: 512 },
  shingle: { size: 512 },
  stone: { size: 256 },
  ground: { size: 512 },
};

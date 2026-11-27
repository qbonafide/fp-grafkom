// Dimensi rumah ada di src/house/houseParams.js (generator berparameter).
// Lingkungan & preset waktu ada di src/parts/environment.js.

// ---------------------------------------------------------------------------
// Kamera & render
// ---------------------------------------------------------------------------
export const CAMERA = {
  fov: 38,
  near: 0.1,
  far: 2000, // langit & awan digambar di bidang jauh
  position: [-17, 5.2, 20],
  target: [0, 6.6, 2],
  minDistance: 2.5,
  maxDistance: 130,
  maxPolarAngle: Math.PI * 0.495, // cegah kamera tembus tanah

  // Sudut kamera bernama (render pembanding & preset di panel)
  views: {
    // sudut utama (mirip untitled.jpg, dibingkai untuk rumah saat ini)
    hero: { position: [-17, 5.2, 20], target: [0, 6.6, 2], fov: 38 },
    // sudut reference/untitled.jpg, hasil fitting numerik ke 5 sudut badan rumah
    // versi awal (galat 1,2 px): azimut 33°, kamera 4 m, FOV sangat sempit
    reference: { position: [-52.85, 4.0, 85.05], target: [3.6, 6.05, -1.87], fov: 8 },
    tanduk: { position: [-2.3, 4.4, 11.6], target: [0, 4.7, 8.4], fov: 40 },
    ukiran: { position: [-3.6, 4.9, 9.4], target: [-1.5, 4.6, 5.1], fov: 40 },
    drone: { position: [-30, 26, 34], target: [0, 4, 0], fov: 40 },
    front: { position: [0, 8, 44], target: [0, 8.6, 0], fov: 32 },
    side: { position: [-48, 8.2, 0], target: [0, 8.4, 0], fov: 32 },
    back: { position: [9, 8, -42], target: [0, 8.4, 0], fov: 32 },
  },
};

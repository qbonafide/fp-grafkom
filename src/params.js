// House dimensions: src/house/houseParams.js. Lighting presets: src/parts/environment.js.

export const CAMERA = {
  fov: 38,
  near: 0.1,
  far: 2000, // sky & clouds are drawn at the far plane
  position: [-17, 5.2, 20],
  target: [0, 6.6, 2],
  minDistance: 2.5,
  maxDistance: 160,
  maxPolarAngle: Math.PI * 0.495, // keep camera above ground

  // Named camera views (comparison renders & panel presets)
  views: {
    hero: { position: [-17, 5.2, 20], target: [0, 6.6, 2], fov: 38 },
    // fitted numerically to reference/untitled.jpg
    reference: { position: [-52.85, 4.0, 85.05], target: [3.6, 6.05, -1.87], fov: 8 },
    tanduk: { position: [-2.3, 4.4, 11.6], target: [0, 4.7, 8.4], fov: 40 },
    ukiran: { position: [-3.6, 4.9, 9.4], target: [-1.5, 4.6, 5.1], fov: 40 },
    drone: { position: [-32, 26, 44], target: [0, 4, 15], fov: 40 },
    jalan: { position: [-36, 1.7, 15], target: [0, 4.5, 15], fov: 50 },
    kampung: { position: [-62, 34, 66], target: [0, 2, 15], fov: 42 },
    kabongo: { position: [2.6, 2.4, 9.6], target: [0, 2.9, 5.0], fov: 40 },
    kolong: { position: [7.2, 1.2, 4.6], target: [0, 1.5, 0], fov: 55 },
    tangga: { position: [-9.6, 3.3, 7.4], target: [-4.1, 2.2, 1.0], fov: 45 },
    // inside the main house
    kamar: { position: [0, 5.15, 0.35], target: [0, 4.35, 3.4], fov: 68 },
    ruang: { position: [0.6, 5.2, -4.5], target: [0.15, 4.5, -1.5], fov: 68 },
    front: { position: [0, 8, 44], target: [0, 8.6, 0], fov: 32 },
    side: { position: [-48, 8.2, 0], target: [0, 8.4, 0], fov: 32 },
    back: { position: [9, 8, -42], target: [0, 8.4, 0], fov: 32 },
  },
};

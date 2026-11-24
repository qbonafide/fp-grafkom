import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CAMERA, ENV, ROOF } from './params.js';
import { buildTongkonan, disposeTongkonan } from './buildTongkonan.js';
import { createEnvironment } from './parts/environment.js';
import { setupUI } from './ui.js';
import { getMaterials, disposeMaterials } from './materials.js';

// ---------------------------------------------------------------------------
// Renderer
// ---------------------------------------------------------------------------
const container = document.getElementById('app');

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
// three r187 menghapus PCFSoftShadowMap; PCFShadowMap tetap memberi tepi lunak
// saat dikombinasikan dengan shadow.radius di bawah.
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
container.appendChild(renderer.domElement);

// ---------------------------------------------------------------------------
// Scene & kamera
// ---------------------------------------------------------------------------
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(new THREE.Color('#c3ccd2'), ENV.fogNear, ENV.fogFar);

const camera = new THREE.PerspectiveCamera(
  CAMERA.fov,
  window.innerWidth / window.innerHeight,
  CAMERA.near,
  CAMERA.far,
);
camera.position.set(...CAMERA.position);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(...CAMERA.target);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.minDistance = CAMERA.minDistance;
controls.maxDistance = CAMERA.maxDistance;
controls.maxPolarAngle = CAMERA.maxPolarAngle;
controls.update();

// ---------------------------------------------------------------------------
// Isi scene
// ---------------------------------------------------------------------------
getMaterials();

const environment = createEnvironment();
scene.add(environment);

const tongkonan = buildTongkonan({ liftScale: 1, endPower: ROOF.endPower });
scene.add(tongkonan);

setupUI({ scene, camera, controls, tongkonan, environment, renderer });

// ---------------------------------------------------------------------------
// Resize
// ---------------------------------------------------------------------------
function onResize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(w, h);
}
window.addEventListener('resize', onResize);

// ---------------------------------------------------------------------------
// Render loop
// ---------------------------------------------------------------------------
function animate() {
  requestAnimationFrame(animate);
  controls.update();
  renderer.render(scene, camera);
}

animate();

// ---------------------------------------------------------------------------
// Sembunyikan loading screen setelah frame pertama benar-benar tergambar
// ---------------------------------------------------------------------------
requestAnimationFrame(() => {
  requestAnimationFrame(() => {
    const loader = document.getElementById('loader');
    loader?.classList.add('hidden');
    setTimeout(() => loader?.remove(), 800);
  });
});

// ---------------------------------------------------------------------------
// Bersihkan resource GPU saat halaman ditutup
// ---------------------------------------------------------------------------
window.addEventListener('beforeunload', () => {
  disposeTongkonan(tongkonan);
  disposeMaterials();
  renderer.dispose();
});

// Ekspos untuk debugging di console browser
window.__tongkonan = { scene, camera, renderer, controls, tongkonan, environment };

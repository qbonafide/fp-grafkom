import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { CAMERA } from './params.js';
import { buildHouse, disposeHouse } from './house/buildHouse.js';
import { createEnvironment } from './parts/environment.js';
import { setupUI } from './ui.js';
import { setTextureRenderer } from './textures/pbr.js';

// ---------------------------------------------------------------------------
// Renderer
// ---------------------------------------------------------------------------
const container = document.getElementById('app');

const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap; // tepi lunak lewat shadow.radius
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping; // diterapkan oleh OutputPass
container.appendChild(renderer.domElement);
setTextureRenderer(renderer); // tekstur prosedural diproses di GPU

// ---------------------------------------------------------------------------
// Scene & kamera
// ---------------------------------------------------------------------------
// ?studio -> latar putih polos seperti reference/untitled.jpg (render pembanding)
const STUDIO = new URLSearchParams(location.search).has('studio');

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(CAMERA.fov, window.innerWidth / window.innerHeight, CAMERA.near, CAMERA.far);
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
const environment = createEnvironment({ scene, renderer, camera, studio: STUDIO });

let tongkonan = buildHouse();
scene.add(tongkonan);
environment.setupMaterials(tongkonan);

// ---------------------------------------------------------------------------
// Pelita malam: ruang dalam berpendar hangat (terlihat lewat jendela & pintu)
// dan satu cahaya redup di bordes tangga. Mati di pagi hari.
// ---------------------------------------------------------------------------
const lamp = new THREE.PointLight(0xffa65a, 0, 7, 2);
lamp.position.set(-3.6, 4.3, -1.35); // depan pintu samping (koordinat dunia)
scene.add(lamp);
function applyNight(T) {
  const night = !!T?.night;
  lamp.intensity = night ? 5 : 0;
  tongkonan.traverse((o) => {
    if (o.isMesh && o.material?.name === 'interior') {
      o.material.emissive.set(0xff8c3a);
      o.material.emissiveIntensity = night ? 0.14 : 0;
    }
  });
}
environment.onTimeChange = applyNight;

/** Bangun ulang rumah dengan override parameter (dipakai alat fitting & UI). */
function rebuild(overrides = {}) {
  scene.remove(tongkonan);
  disposeHouse(tongkonan);
  tongkonan = buildHouse(overrides);
  scene.add(tongkonan);
  environment.setupMaterials(tongkonan);
  window.__tongkonan.tongkonan = tongkonan;
  return tongkonan;
}

// ---------------------------------------------------------------------------
// Post-processing: render (MSAA) -> GTAO -> bloom halus -> tone mapping ACES + sRGB
// ---------------------------------------------------------------------------
const size = () => [window.innerWidth, window.innerHeight];
const [w0, h0] = size();
const composerTarget = new THREE.WebGLRenderTarget(w0, h0, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, composerTarget);
composer.setPixelRatio(renderer.getPixelRatio());
composer.addPass(new RenderPass(scene, camera));
const gtao = new GTAOPass(scene, camera, w0, h0);
gtao.updateGtaoMaterial({ radius: 0.6, distanceExponent: 1.5, thickness: 1.2, scale: 1, samples: 16 });
gtao.blendIntensity = 0.9;
composer.addPass(gtao);
// ambang dalam HDR linear: hanya pantulan matahari & piringan matahari yang berpendar
const bloom = new UnrealBloomPass(new THREE.Vector2(w0, h0), 0.08, 0.3, 6.0);
composer.addPass(bloom);
composer.addPass(new OutputPass());

// ---------------------------------------------------------------------------
// Kamera bernama
// ---------------------------------------------------------------------------
function setView(name) {
  const v = CAMERA.views[name];
  if (!v) return false;
  camera.fov = v.fov ?? CAMERA.fov;
  camera.updateProjectionMatrix();
  camera.position.set(...v.position);
  controls.target.set(...v.target);
  controls.update();
  environment.onResize();
  return true;
}

setupUI({ camera, controls, environment, renderer, scene, setView });

// ---------------------------------------------------------------------------
// Resize
// ---------------------------------------------------------------------------
window.addEventListener('resize', () => {
  const [w, h] = size();
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(w, h);
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.setSize(w, h);
  environment.onResize();
});

// ---------------------------------------------------------------------------
// Render loop
// ---------------------------------------------------------------------------
const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.1);
  controls.update();
  environment.update(dt);
  composer.render(dt);
}
animate();

// Sembunyikan loading screen setelah frame pertama benar-benar tergambar
requestAnimationFrame(() => {
  requestAnimationFrame(() => {
    const loader = document.getElementById('loader');
    loader?.classList.add('hidden');
    setTimeout(() => loader?.remove(), 800);
  });
});

window.addEventListener('beforeunload', () => {
  disposeHouse(tongkonan);
  composer.dispose();
  renderer.dispose();
});

// Ekspos untuk debugging & alat render pembanding (dev/shoot.mjs)
window.__tongkonan = { scene, camera, renderer, controls, tongkonan, environment, setView, rebuild, composer, gtao, bloom };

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
import { buildVillage } from './village/layout.js';
import { createVegetation, wind, AO_SKIP_LAYER } from './village/vegetation.js';
import { createProps } from './village/props.js';
import { getPBRMaterials } from './house/pbrMaterials.js';
import { createStreet } from './village/street.js';
import { houseColliders } from './village/layout.js';
import { HOUSES, STREET } from './village/plan.js';
import { createInteriors } from './village/interiors.js';
import { ThirdPerson, pushOutOfBoxes } from './player/thirdPerson.js';
import { createStreetLamps } from './village/lamps.js';
import { createPicker } from './info/picker.js';
import { createInspector } from './info/inspect.js';
import { createFocus } from './info/focus.js';
import { createMusic } from './audio/music.js';

// Startup timings (window.__tongkonan.timings)
const T0 = performance.now();
const timings = {};
const mark = (k) => (timings[k] = Math.round(performance.now() - T0));

// --- Renderer ---
const container = document.getElementById('app');
// the canvas fills its container (the stage between the side panel and the controls)
const size = () => [Math.max(1, container.clientWidth), Math.max(1, container.clientHeight)];

const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(...size());
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap; // soft edges via shadow.radius
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping; // applied by OutputPass
container.appendChild(renderer.domElement);
setTextureRenderer(renderer); // procedural textures are baked on the GPU

// --- Scene & camera ---
// ?studio = plain white background for reference comparison renders
const STUDIO = new URLSearchParams(location.search).has('studio');

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(CAMERA.fov, size()[0] / size()[1], CAMERA.near, CAMERA.far);
camera.position.set(...CAMERA.position);

camera.layers.enable(AO_SKIP_LAYER);
// GTAO camera: mirrors the main camera but skips grass/forest layer
const aoCamera = camera.clone();
aoCamera.layers.set(0);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(...CAMERA.target);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.minDistance = CAMERA.minDistance;
controls.maxDistance = CAMERA.maxDistance;
controls.maxPolarAngle = CAMERA.maxPolarAngle;
controls.update();

// --- Scene content ---
const environment = createEnvironment({ scene, renderer, camera, studio: STUDIO });
mark('environment');

// ?low = start with low quality preset
const quality = { level: new URLSearchParams(location.search).has('low') ? 'low' : 'high' };

let tongkonan = buildHouse();
scene.add(tongkonan);
environment.setupMaterials(tongkonan);
mark('mainHouse');

// --- Paved street & third-person player (studio mode: house + orbit only) ---
let player = null;
let street = null;
let lamps = null;
if (!STUDIO) {
  street = createStreet();
  scene.add(street);
  environment.setupMaterials(street);

  lamps = createStreetLamps();
  scene.add(lamps.group);
  environment.setupMaterials(lamps.group);

  // spawn on the street, facing the main house
  player = new ThirdPerson({ scene, camera, controls, spawn: new THREE.Vector3(0, 0, STREET.z + 1), heading: Math.PI, dom: renderer.domElement });
  player.onToggleView = () => setMode(camMode.value === 'first' ? 'third' : 'first');
  player.character.userData.info = 'pakaian';
  const hc = HOUSES.map(houseColliders);
  player.setColliders({
    boxes: hc.flatMap((c) => c.boxes),
    floors: hc.flatMap((c) => c.floors),
    rooms: hc.flatMap((c) => c.rooms),
    circles: lamps.colliders,
  });
  player.character.traverse((o) => o.isMesh && environment.setupMaterials(o));
  player.enable();
}

// camera flies to selected objects instead of outlining them
const focus = createFocus({ camera, controls, player, onFov: () => environment.onResize() });

// --- Village (built incrementally), vegetation, props ---
let village = null;
let vegetation = null;
let props = null;
function populateVillage() {
  village = buildVillage({ parent: scene, mainHigh: tongkonan, onBuilt: (r) => environment.setupMaterials(r) });
  window.__tongkonan.village = village;
  setTimeout(async () => {
    const veg = createVegetation(village.plan, quality.level);
    props = createProps(village.plan, getPBRMaterials());
    environment.setupMaterials(veg);
    environment.setupMaterials(props);
    // precompile shaders first to avoid a hitch when they appear
    await precompile(veg);
    await precompile(props);
    scene.add(veg, props);
    vegetation = veg;
    player?.setColliders({ circles: [...(veg.userData.colliders ?? []), ...(lamps?.colliders ?? [])] });
    window.__tongkonan.vegetation = vegetation;
    setQuality(quality.level);
    mark('vegetation');
  }, 0);
}

// --- Furnished interiors: shown for the nearest house, with one shared lamp ---
const getHouse = (i) => (HOUSES[i].main ? tongkonan : village?.lods[i].levels.find((l) => l.object.userData.interior)?.object);
const interiors = createInteriors({ scene, getHouse });

// --- Night lamp: warm interior glow + light at the side door ---
const lamp = new THREE.PointLight(0xffa65a, 0, 7, 2);
lamp.position.set(-3.6, 4.3, -1.35);
scene.add(lamp);
function applyNight(T) {
  const night = !!T?.night;
  interiors.setNight(night);
  lamps?.setNight(night);
  lamp.intensity = night ? 5 : 0;
  scene.traverse((o) => {
    if (o.isMesh && o.material?.name === 'interior') {
      o.material.emissive.set(0xff8c3a);
      o.material.emissiveIntensity = night ? 0.14 : 0;
    }
  });
}
environment.onTimeChange = applyNight;
mark('lamp');

/** Rebuild the main house with parameter overrides. */
function rebuild(overrides = {}) {
  const parent = tongkonan.parent;
  const old = tongkonan;
  tongkonan = buildHouse(overrides);
  environment.setupMaterials(tongkonan);
  if (parent?.isLOD) {
    const lvl = parent.levels.find((l) => l.object === old);
    parent.remove(old);
    parent.add(tongkonan);
    if (lvl) lvl.object = tongkonan;
  } else {
    scene.remove(old);
    scene.add(tongkonan);
  }
  disposeHouse(old);
  window.__tongkonan.tongkonan = tongkonan;
  return tongkonan;
}

// --- Post-processing: MSAA render -> GTAO -> bloom -> ACES + sRGB ---
const [w0, h0] = size();
const composerTarget = new THREE.WebGLRenderTarget(w0, h0, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, composerTarget);
composer.setPixelRatio(renderer.getPixelRatio());
composer.addPass(new RenderPass(scene, camera));
const gtao = new GTAOPass(scene, aoCamera, w0, h0);
gtao.updateGtaoMaterial({ radius: 0.6, distanceExponent: 1.5, thickness: 1.2, scale: 1, samples: 12 });
// AO is low-frequency: compute at half resolution
{
  const fullSetSize = gtao.setSize.bind(gtao);
  gtao.setSize = (w, h) => fullSetSize(Math.max(1, Math.round(w / 2)), Math.max(1, Math.round(h / 2)));
  gtao.setSize(w0 * renderer.getPixelRatio(), h0 * renderer.getPixelRatio());
}
gtao.blendIntensity = 0.9;
composer.addPass(gtao);
// high HDR threshold: only very bright highlights bloom
const bloom = new UnrealBloomPass(new THREE.Vector2(w0, h0), 0.08, 0.3, 6.0);
composer.addPass(bloom);
composer.addPass(new OutputPass());
mark('composer');

/** Compile shaders for the composer render target, not the screen (avoids first-frame recompiles). */
function precompile(object) {
  const prev = renderer.getRenderTarget();
  renderer.setRenderTarget(composer.renderTarget1);
  const p = renderer.compileAsync(object, camera, scene);
  renderer.setRenderTarget(prev);
  return p.catch(() => {});
}

// --- Camera modes & named views ---
// 'third' = third person (default), 'first' = first person, 'orbit' = free orbit + presets
const camMode = { value: player ? 'third' : 'orbit', onChange: null };
function setMode(m) {
  focus.cancel();
  if (!player) m = 'orbit';
  camMode.value = m;
  if (m === 'orbit') {
    if (player?.active) {
      player.disable();
      setView('hero', true);
    }
  } else {
    controls.enableDamping = true;
    player.setView(m);
    if (!player.active) player.enable();
  }
  environment.onResize();
  camMode.onChange?.(m);
}

function setView(name, keepMode = false) {
  const v = CAMERA.views[name];
  if (!v) return false;
  if (!keepMode) focus.cancel();
  if (!keepMode && camMode.value !== 'orbit') {
    player.disable();
    camMode.value = 'orbit';
    camMode.onChange?.('orbit');
  }
  camera.fov = v.fov ?? CAMERA.fov;
  camera.updateProjectionMatrix();
  camera.position.set(...v.position);
  controls.target.set(...v.target);
  controls.update();
  environment.onResize();
  return true;
}

// --- Quality presets (low: 1x pixel ratio, no GTAO/bloom, 1024 shadows, less grass) ---
function setQuality(level) {
  quality.level = level;
  const low = level === 'low';
  renderer.setPixelRatio(low ? 1 : Math.min(window.devicePixelRatio, 2));
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.setSize(...size());
  gtao.enabled = !low;
  bloom.enabled = !low;
  environment.setShadowQuality?.(low ? 1024 : 2048);
  vegetation?.traverse((o) => {
    if (o.isInstancedMesh && o.userData.fullCount) o.count = Math.round(o.userData.fullCount * (low ? 0.35 : 1));
  });
}
mark('beforeQuality');
setQuality(quality.level);
mark('quality');

// --- Click a part of a house (or a lamp, a tree, the character) for information ---
const TREE_NAMES = new Set(['bambu', 'pisang', 'palem', 'batangPohon']);
const picker = createPicker({
  camera,
  dom: renderer.domElement,
  getMainHouse: () => tongkonan,
  getSpots: () => props?.userData.spots ?? [],
  getTargets: () => [
    village?.group ?? tongkonan,
    street,
    lamps?.group,
    props,
    player?.active && player.view === 'third' ? player.character : null,
    ...(vegetation?.children.filter((o) => TREE_NAMES.has(o.name)) ?? []),
  ].filter(Boolean),
  onPick: (res) => ui.showInfo(res),
  onFocus: (box, view) => {
    if (view && CAMERA.views[view]) focus.toView(CAMERA.views[view]);
    else if (box) focus.toBox(box);
    else focus.back();
  },
});

const music = createMusic(); // background music, starts on the first click or key
const ui = setupUI({ camera, controls, environment, renderer, scene, setView, setQuality, quality, setMode, camMode, player, picker, music });
// Esc ends the focus and clears the info card
window.addEventListener('keydown', (e) => {
  if (e.code !== 'Escape') return;
  picker.clear();
  ui.showInfo(null);
});

// --- Walk up to an object: F shows its information, E sits on seats ---
const inspector = player
  ? createInspector({
      player,
      camera,
      picker,
      getHouses: () => HOUSES.map((_, i) => getHouse(i)),
      getSpots: () => props?.userData.spots ?? [],
      getLamps: () => lamps?.group.children ?? [],
      getTrees: () => vegetation?.userData.colliders ?? [],
      showInfo: (res) => ui.showInfo(res),
    })
  : null;

function onResize() {
  const [w, h] = size();
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(w, h);
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.setSize(w, h);
  environment.onResize();
}
new ResizeObserver(onResize).observe(container);

// --- Render loop ---
const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.1);
  wind.uTime.value += dt;
  focus.update(dt);
  const paused = focus.holdsPlayer; // the player waits while the camera looks at something
  if (!paused) player?.update(dt);
  controls.update();
  if (!paused) {
    player?.afterControls(dt);
    inspector?.update(dt);
  }
  // orbit: the free camera may not end up inside walls or roofs either
  if (camMode.value === 'orbit' && player && !focus.flying) pushOutOfBoxes(player.boxes, controls.target, camera.position, 0.25);
  interiors.update(dt, player?.active && !paused ? player.pos : camera.position, player);
  environment.update(dt);
  aoCamera.position.copy(camera.position);
  aoCamera.quaternion.copy(camera.quaternion);
  aoCamera.projectionMatrix.copy(camera.projectionMatrix);
  aoCamera.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
  aoCamera.updateMatrixWorld();
  if (!timings.frame1) {
    const before = new Set(renderer.info.programs.map((p) => p.id));
    timings.programsBefore = before.size;
    const t = performance.now();
    renderer.shadowMap.needsUpdate = true;
    composer.render(dt);
    renderer.getContext().finish();
    timings.frame1 = Math.round(performance.now() - t);
    timings.newPrograms = renderer.info.programs.filter((p) => !before.has(p.id)).map((p) => p.name);
    return;
  }
  composer.render(dt);
}

// Compile all shaders in parallel before the first frame
const startLoop = () => {
  mark('shadersReady');
  animate();
  // hide loader after the first frame, then build the village
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      mark('firstFrame');
      if (!STUDIO) populateVillage();
      const loader = document.getElementById('loader');
      loader?.classList.add('hidden');
      setTimeout(() => loader?.remove(), 800);
    });
  });
};
precompile(scene).then(startLoop);

window.addEventListener('beforeunload', () => {
  disposeHouse(tongkonan);
  composer.dispose();
  renderer.dispose();
});

// Debug handle (also used by dev/shoot.mjs)
mark('mainJsEnd');
window.__tongkonan = { timings, scene, camera, renderer, controls, tongkonan, environment, setView, rebuild, composer, gtao, bloom, village, vegetation, setQuality, player, setMode, interiors, picker, lamps, camMode, inspector, focus, music };

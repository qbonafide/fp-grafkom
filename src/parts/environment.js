import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { CSM } from 'three/addons/csm/CSM.js';
import { buildGround } from '../textures/naturals.js';
import { pbrParams } from '../textures/pbr.js';
import { applyWeathering } from '../house/weathering.js';
import { groundHeight, createTerrainGeometry } from '../village/terrain.js';

export { groundHeight };

/**
 * Environment: physical sky (Preetham), procedural clouds, PMREM environment
 * map, cascaded shadow maps, terrain and time-of-day presets.
 * Sun azimuth is measured from +Z toward +X (degrees).
 */

/** Time presets (no fog): soft morning sun, or blue moonlight with a night sky. */
export const TIMES = {
  pagi: {
    elev: 13, az: 285, color: '#ffcf9c', intensity: 1.1,
    turbidity: 7, rayleigh: 2.6, mie: 0.005, mieG: 0.72,
    exposure: 0.42, env: 0.85, hemi: 0.18,
    fog: '#c9c4ba', fogDome: 0, fogHeight: 0.2,
    cloudCover: 0.5, cloudBright: 0.95, night: false, shadowRadius: 5,
  },
  malam: {
    elev: 38, az: 140, color: '#b4c6e6', intensity: 0.85,
    turbidity: 2, rayleigh: 1, mie: 0.005, mieG: 0.8,
    exposure: 1.35, env: 0.5, hemi: 0.55,
    fog: '#283244', fogDome: 0, fogHeight: 0.2,
    cloudCover: 0.48, cloudBright: 0.12, night: true, shadowRadius: 4,
  },
};

// --- Clouds: hemisphere with projected fBm density ---
function createClouds() {
  const geo = new THREE.SphereGeometry(900, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uSunColor: { value: new THREE.Color(1, 1, 1) },
      uCover: { value: 0.52 },
      uBright: { value: 1 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww; // always at the far plane
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uCover, uBright;
      uniform vec3 uSunDir, uSunColor;
      varying vec3 vDir;
      float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 45758.5453); }
      float n(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y);
      }
      float fbm(vec2 p) {
        float s = 0.0, a = 0.5;
        for (int i = 0; i < 6; i++) { s += n(p) * a; p = p * 2.03 + 17.1; a *= 0.5; }
        return s;
      }
      void main() {
        vec3 d = normalize(vDir);
        if (d.y < 0.0) discard;
        vec2 uv = d.xz / (d.y + 0.12) * 1.6 + vec2(uTime * 0.004, uTime * 0.0015);
        float base = fbm(uv);
        float dens = smoothstep(uCover, uCover + 0.28, base);
        float thick = smoothstep(uCover + 0.1, uCover + 0.5, fbm(uv * 1.7 + 3.0));
        float sunSide = pow(max(dot(d, uSunDir), 0.0), 6.0);
        vec3 lit = mix(vec3(0.93, 0.94, 0.97), uSunColor, 0.35);
        vec3 shade = vec3(0.62, 0.65, 0.72);
        vec3 col = (mix(lit, shade, thick * 0.7) + uSunColor * sunSide * 0.35) * uBright;
        float horizon = smoothstep(0.0, 0.18, d.y);
        gl_FragColor = vec4(col, dens * horizon * 0.95);
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'awan';
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  return mesh;
}

// --- Atmosphere dome: horizon haze by day, night sky with stars and moon ---
function createAtmosphere() {
  const geo = new THREE.SphereGeometry(850, 48, 24);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    fog: false,
    uniforms: {
      uFogColor: { value: new THREE.Color() },
      uFogStrength: { value: 0.8 },
      uFogHeight: { value: 0.3 },
      uNight: { value: 0 },
      uZenith: { value: new THREE.Color('#070b14') },
      uHorizon: { value: new THREE.Color('#1c2533') },
      uMoonDir: { value: new THREE.Vector3(0, 1, 0) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uFogColor, uZenith, uHorizon, uMoonDir;
      uniform float uFogStrength, uFogHeight, uNight;
      varying vec3 vDir;
      float h3(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
      void main() {
        vec3 d = normalize(vDir);
        float fogA = (1.0 - smoothstep(-0.02, uFogHeight, d.y)) * uFogStrength;
        if (uNight < 0.5) {
          gl_FragColor = vec4(uFogColor, fogA);
          return;
        }
        vec3 sky = mix(uHorizon, uZenith, pow(max(d.y, 0.0), 0.55));
        vec3 cell = floor(d * 420.0);
        float star = step(0.9975, h3(cell)) * h3(cell + 7.0) * smoothstep(0.08, 0.35, d.y);
        float md = dot(d, normalize(uMoonDir));
        float moon = smoothstep(0.99955, 0.99975, md);
        float halo = pow(max(md, 0.0), 180.0) * 0.35 + pow(max(md, 0.0), 12.0) * 0.06;
        vec3 col = sky + vec3(0.85, 0.88, 1.0) * star * 1.6 + vec3(1.6, 1.62, 1.55) * moon + vec3(0.55, 0.62, 0.8) * halo;
        col = mix(col, uFogColor, fogA);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'atmosfer';
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  return mesh;
}

function createGround(material) {
  const ground = new THREE.Mesh(createTerrainGeometry(), material);
  ground.name = 'tanah';
  ground.receiveShadow = true;
  return ground;
}

// --- Studio environment (white background for comparison renders) ---
function createStudio(scene) {
  const group = new THREE.Group();
  group.name = 'environment';
  scene.background = new THREE.Color('#f2f2f2');
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2),
    new THREE.ShadowMaterial({ opacity: 0.22 }),
  );
  ground.receiveShadow = true;
  group.add(ground);
  const sun = new THREE.DirectionalLight(0xffffff, 2.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 1, far: 90 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  group.add(sun, sun.target);
  group.add(new THREE.HemisphereLight(0xffffff, 0xd8d8d8, 1.6));
  const setSunAzimuth = (deg) => {
    const az = THREE.MathUtils.degToRad(deg);
    const el = THREE.MathUtils.degToRad(42);
    sun.position.set(Math.cos(el) * Math.sin(az) * 34, Math.sin(el) * 34, Math.cos(el) * Math.cos(az) * 34);
    sun.target.position.set(0, 4.5, 0.3);
    sun.target.updateMatrixWorld();
  };
  setSunAzimuth(45);
  scene.add(group);
  return {
    group,
    studio: true,
    setSunAzimuth,
    setTimeOfDay: () => {},
    setShadows: (on) => (sun.castShadow = on),
    setupMaterials: () => {},
    update: () => {},
    onResize: () => {},
    get azimuth() {
      return 45;
    },
  };
}

// --- Main environment ---
export function createEnvironment({ scene, renderer, camera, studio = false }) {
  if (studio) return createStudio(scene);

  const group = new THREE.Group();
  group.name = 'environment';
  scene.add(group);

  const sky = new Sky();
  sky.name = 'langit';
  sky.scale.setScalar(1000);
  group.add(sky);
  const atmo = createAtmosphere();
  atmo.renderOrder = -2;
  group.add(atmo);
  const clouds = createClouds();
  group.add(clouds);
  sky.renderOrder = -3;

  // weak sky light so shapes stay readable at night
  const hemi = new THREE.HemisphereLight(0x8fa4c4, 0x2a261d, 0);
  group.add(hemi);

  const groundSet = buildGround();
  for (const t of [groundSet.map, groundSet.normalMap, groundSet.ormMap]) t.repeat.set(1 / 4, 1 / 4);
  const groundMat = applyWeathering(new THREE.MeshStandardMaterial({ ...pbrParams(groundSet), vertexColors: true }), { dirt: 0, fade: 0.05, moss: 0.25, mossColor: 0x5d6a3b });
  const ground = createGround(groundMat);
  group.add(ground);

  // Sun: cascaded shadow maps
  const csm = new CSM({
    camera,
    parent: scene,
    cascades: 2,
    maxFar: 90,
    mode: 'practical',
    shadowMapSize: 2048,
    lightDirection: new THREE.Vector3(-1, -1, -1).normalize(),
    lightIntensity: 3,
    lightMargin: 40,
    lightFar: 400,
  });
  csm.fade = true;
  for (const l of csm.lights) {
    l.shadow.normalBias = 0.04;
    l.shadow.radius = 3;
  }

  // Environment map from sky + clouds + ground
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const envGround = new THREE.Mesh(
    new THREE.CircleGeometry(800, 32).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x4a4334 }),
  );
  envGround.position.y = -2;
  let envRT = null;

  function rebuildEnvMap() {
    group.remove(sky, atmo, clouds);
    envScene.add(sky, atmo, clouds, envGround);
    const rt = pmrem.fromScene(envScene, 0.03, 0.1, 2000);
    envScene.remove(sky, atmo, clouds, envGround);
    group.add(sky, atmo, clouds);
    envRT?.dispose();
    envRT = rt;
    scene.environment = rt.texture;
  }

  scene.fog = null;

  const state = { time: 'pagi', azimuth: TIMES.pagi.az, elev: TIMES.pagi.elev };
  const sunDir = new THREE.Vector3();

  function applySun() {
    const T = TIMES[state.time];
    const az = THREE.MathUtils.degToRad(state.azimuth);
    const el = THREE.MathUtils.degToRad(state.elev);
    sunDir.set(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az));
    csm.lightDirection.copy(sunDir).negate();
    const col = new THREE.Color(T.color);
    for (const l of csm.lights) {
      l.color.copy(col);
      l.intensity = T.intensity;
    }
    for (const l of csm.lights) l.shadow.radius = T.shadowRadius;
    const u = sky.material.uniforms;
    u.sunPosition.value.copy(sunDir);
    u.turbidity.value = T.turbidity;
    u.rayleigh.value = T.rayleigh;
    u.mieCoefficient.value = T.mie;
    u.mieDirectionalG.value = T.mieG;
    sky.visible = !T.night;
    const cu = clouds.material.uniforms;
    cu.uSunDir.value.copy(sunDir);
    cu.uSunColor.value.copy(col);
    cu.uCover.value = T.cloudCover;
    cu.uBright.value = T.cloudBright;
    const au = atmo.material.uniforms;
    au.uFogColor.value.set(T.fog);
    au.uFogStrength.value = T.fogDome;
    au.uFogHeight.value = T.fogHeight;
    au.uNight.value = T.night ? 1 : 0;
    au.uMoonDir.value.copy(sunDir);
    hemi.intensity = T.hemi;
    renderer.toneMappingExposure = T.exposure;
    scene.environmentIntensity = T.env;
    envDirty = true; // rebuilt in update(), at most every 150 ms
  }
  let envDirty = true;
  let lastEnv = -1e9;

  const done = new WeakSet();
  /** Add CSM shader code to a material, chained with the weathering hook. */
  function setupMaterial(mat) {
    if (!mat || done.has(mat) || !mat.isMeshStandardMaterial) return;
    done.add(mat);
    const prev = mat.onBeforeCompile;
    csm.setupMaterial(mat);
    const csmHook = mat.onBeforeCompile;
    mat.onBeforeCompile = function (shader, r) {
      prev.call(this, shader, r);
      csmHook.call(this, shader, r);
    };
    mat.needsUpdate = true;
  }
  function setupMaterials(root) {
    root.traverse((o) => {
      if (!o.isMesh) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) setupMaterial(m);
    });
  }
  setupMaterial(groundMat);

  applySun();
  rebuildEnvMap();
  envDirty = false;

  return {
    group,
    sky,
    clouds,
    atmo,
    ground,
    csm,
    studio: false,
    get time() {
      return state.time;
    },
    get azimuth() {
      return state.azimuth;
    },
    setTimeOfDay(name) {
      if (!TIMES[name]) return;
      state.time = name;
      state.azimuth = TIMES[name].az;
      state.elev = TIMES[name].elev;
      applySun();
      this.onTimeChange?.(TIMES[name]);
    },
    /** Called when the time preset changes (night lamp in main.js). */
    onTimeChange: null,
    setSunAzimuth(deg) {
      state.azimuth = deg;
      applySun();
    },
    setShadows(on) {
      for (const l of csm.lights) l.castShadow = on;
    },
    setShadowQuality(size) {
      for (const l of csm.lights) {
        if (l.shadow.mapSize.x === size) continue;
        l.shadow.map?.dispose();
        l.shadow.map = null;
        l.shadow.mapSize.set(size, size);
      }
    },
    setupMaterials,
    update(dt) {
      clouds.material.uniforms.uTime.value += dt;
      const now = performance.now();
      if (envDirty && now - lastEnv > 150) {
        rebuildEnvMap();
        envDirty = false;
        lastEnv = now;
      }
      csm.update();
    },
    onResize() {
      csm.updateFrustums();
    },
  };
}

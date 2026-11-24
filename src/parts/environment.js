import * as THREE from 'three';
import { COLORS, ENV } from '../params.js';
import { getMaterials } from '../materials.js';

function createSky() {
  const geo = new THREE.SphereGeometry(180, 32, 20);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(COLORS.skyTop) },
      horizonColor: { value: new THREE.Color(COLORS.skyHorizon) },
      offset: { value: 0.05 },
      exponent: { value: 0.85 },
    },
    vertexShader: `
      varying vec3 vWorldPosition;
      void main() {
        vec4 worldPosition = modelMatrix * vec4(position, 1.0);
        vWorldPosition = worldPosition.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPosition;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 horizonColor;
      uniform float offset;
      uniform float exponent;
      varying vec3 vWorldPosition;
      void main() {
        float h = normalize(vWorldPosition + vec3(0.0, offset, 0.0)).y;
        float t = pow(max(h, 0.0), exponent);
        gl_FragColor = vec4(mix(horizonColor, topColor, t), 1.0);
      }
    `,
  });
  const sky = new THREE.Mesh(geo, mat);
  sky.name = 'sky';
  sky.frustumCulled = false;
  return sky;
}

export function createEnvironment() {
  const group = new THREE.Group();
  group.name = 'environment';

  const groundGeo = new THREE.PlaneGeometry(ENV.groundSize, ENV.groundSize, 1, 1);
  groundGeo.rotateX(-Math.PI / 2);
  const ground = new THREE.Mesh(groundGeo, getMaterials().ground);
  ground.name = 'tanah';
  ground.position.y = -0.02;
  ground.receiveShadow = true;
  group.add(ground);

  group.add(createSky());

  const sun = new THREE.DirectionalLight(ENV.sun.color, ENV.sun.intensity);
  sun.name = 'matahari';
  sun.castShadow = true;
  sun.shadow.mapSize.set(ENV.shadowMapSize, ENV.shadowMapSize);

  const cam = sun.shadow.camera;
  cam.left = -24;
  cam.right = 24;
  cam.top = 26;
  cam.bottom = -14;
  cam.near = 1;
  cam.far = 90;
  cam.updateProjectionMatrix();

  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.035;
  group.add(sun);
  group.add(sun.target);

  const hemi = new THREE.HemisphereLight(ENV.hemi.sky, ENV.hemi.ground, ENV.hemi.intensity);
  group.add(hemi);

  const ambient = new THREE.AmbientLight(ENV.ambient.color, ENV.ambient.intensity);
  group.add(ambient);

  group.userData.sun = sun;
  group.userData.hemi = hemi;
  group.userData.ambient = ambient;
  group.userData.ground = ground;

  return group;
}

/**
 * Atur posisi matahari dari sudut azimuth (derajat).
 * Elevasi diambil dari ENV.sun.elevationDeg.
 */
export function setSunAzimuth(sun, azimuthDeg) {
  const az = THREE.MathUtils.degToRad(azimuthDeg);
  const el = THREE.MathUtils.degToRad(ENV.sun.elevationDeg);
  const d = ENV.sun.distance;

  sun.position.set(
    Math.cos(el) * Math.sin(az) * d,
    Math.sin(el) * d,
    Math.cos(el) * Math.cos(az) * d,
  );
  sun.target.position.set(0, 4.5, 0.3);
  sun.target.updateMatrixWorld();
}

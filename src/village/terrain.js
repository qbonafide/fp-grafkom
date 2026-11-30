import * as THREE from 'three';
import { dirtAmount } from './plan.js';

/** Terrain: flat village area surrounded by layered hills. */
export const FLAT = { x0: -48, x1: 48, z0: -26, z1: 56 };
export const CENTER = { x: (FLAT.x0 + FLAT.x1) / 2, z: (FLAT.z0 + FLAT.z1) / 2 };

const smooth = (e0, e1, x) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

/** Distance (m) outside the flat village rectangle, 0 inside. */
export function distOutside(x, z) {
  const dx = Math.max(FLAT.x0 - x, 0, x - FLAT.x1);
  const dz = Math.max(FLAT.z0 - z, 0, z - FLAT.z1);
  return Math.hypot(dx, dz);
}

/** Inverted |sin|: sharp ridges, round valleys. */
const ridge = (v) => 1 - Math.abs(Math.sin(v));

export function groundHeight(x, z) {
  const micro = Math.sin(x * 0.9 + z * 1.3) * Math.sin(z * 0.7 - x * 0.4) * 0.03 + Math.sin(x * 0.21 + z * 0.17) * 0.04;
  const d = distOutside(x, z);
  if (d <= 0) return micro - 0.02;

  const a = Math.atan2(z - CENTER.z, x - CENTER.x);
  const near = smooth(2, 30, d) * (2.5 + 1.5 * Math.sin(a * 3 + 0.6) + 1.0 * Math.sin(x * 0.05 - z * 0.04));
  // layered hills that grow taller with distance
  const hill = smooth(18, 150, d);
  const ridges =
    ridge(d * 0.018 + Math.sin(a * 2.0) * 1.3) * 26 +
    ridge(d * 0.031 + Math.sin(a * 5.0 + 1.0) * 0.9) * 12 +
    ridge(a * 7.0 + d * 0.01) * 9 +
    Math.sin(x * 0.07) * Math.sin(z * 0.06) * 4;
  return micro + near + hill * ridges * (0.9 + 0.7 * smooth(60, 300, d));
}

/** Radial terrain mesh: dense rings near the village, sparser further out. */
export function createTerrainGeometry({ radius = 480, angular = 160, nearStep = 1.1 } = {}) {
  const rings = [0];
  let r = 0;
  let step = nearStep;
  while (r < radius) {
    r += step;
    rings.push(Math.min(r, radius));
    if (r > 55) step *= 1.055;
  }
  const pos = [];
  const uv = [];
  const idx = [];
  pos.push(CENTER.x, groundHeight(CENTER.x, CENTER.z), CENTER.z);
  uv.push(CENTER.x, -CENTER.z);
  for (let k = 1; k < rings.length; k++) {
    for (let j = 0; j < angular; j++) {
      const a = (j / angular) * Math.PI * 2 + (k % 2) * (Math.PI / angular);
      const x = CENTER.x + Math.cos(a) * rings[k];
      const z = CENTER.z + Math.sin(a) * rings[k];
      pos.push(x, groundHeight(x, z), z);
      uv.push(x, -z);
    }
  }
  const ringStart = (k) => 1 + (k - 1) * angular;
  for (let j = 0; j < angular; j++) idx.push(0, ringStart(1) + ((j + 1) % angular), ringStart(1) + j);
  for (let k = 1; k < rings.length - 1; k++) {
    const a0 = ringStart(k);
    const b0 = ringStart(k + 1);
    for (let j = 0; j < angular; j++) {
      const a = a0 + j;
      const a1 = a0 + ((j + 1) % angular);
      const b = b0 + j;
      const b1 = b0 + ((j + 1) % angular);
      idx.push(a, a1, b, a1, b1, b);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  // vertex color: dirt under houses, grass elsewhere, darker higher up
  const col = new Float32Array((pos.length / 3) * 3);
  for (let i = 0; i < pos.length / 3; i++) {
    const x = pos[i * 3];
    const y = pos[i * 3 + 1];
    const z = pos[i * 3 + 2];
    const d = distOutside(x, z);
    const grass = (1 - dirtAmount(x, z)) * (0.85 + 0.15 * Math.sin(x * 0.13 + z * 0.09));
    const high = smooth(4, 35, y);
    const g = [0.6 - 0.18 * high, 0.82 - 0.2 * high, 0.42 - 0.12 * high];
    col[i * 3] = 1 + (g[0] - 1) * grass;
    col[i * 3 + 1] = 1 + (g[1] - 1) * grass;
    col[i * 3 + 2] = 1 + (g[2] - 1) * grass;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  if (geo.attributes.normal.getY(5) < 0) {
    const ix = geo.index.array;
    for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]];
    geo.computeVertexNormals();
  }
  return geo;
}

/** Exponential (not squared) fog. Currently unused: the scene has no fog. */
export function installExponentialFog() {
  THREE.ShaderChunk.fog_fragment = /* glsl */ `
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      float fogFactor = 1.0 - exp( - fogDensity * vFogDepth );
    #else
      float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
    #endif
    gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
  #endif`;
}

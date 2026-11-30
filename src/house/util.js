import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mulberry32 } from '../textures/noise.js';

export function shadowed(mesh) {
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** Current build detail level. low = LOD version (no bevels, fewer segments). */
export const detail = { low: false };

let tintRnd = mulberry32(12345);
/** Reset the color-variation PRNG (per house, deterministic). */
export function resetTint(seed) {
  tintRnd = mulberry32(seed);
}

/**
 * Beam attributes: uv in meters along the longest axis (wood grain), endGrain
 * flag on end faces, uv1 for the carved band atlas, per-beam color tint.
 */
function boxAttributes(g, dims, strip) {
  const pos = g.attributes.position;
  const nrm = g.attributes.normal;
  const n = pos.count;
  const uv = new Float32Array(n * 2);
  const uv1 = new Float32Array(n * 2);
  const end = new Float32Array(n);
  const col = new Float32Array(n * 3);
  const L = dims.indexOf(Math.max(...dims));
  const tone = 0.84 + tintRnd() * 0.24;
  const warm = (tintRnd() - 0.5) * 0.08;
  const p = [0, 0, 0];
  const q = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    p[0] = pos.getX(i);
    p[1] = pos.getY(i);
    p[2] = pos.getZ(i);
    q[0] = Math.abs(nrm.getX(i));
    q[1] = Math.abs(nrm.getY(i));
    q[2] = Math.abs(nrm.getZ(i));
    const N = q[0] > q[1] ? (q[0] > q[2] ? 0 : 2) : q[1] > q[2] ? 1 : 2;
    let a;
    let b;
    if (N !== L) {
      a = L;
      b = 3 - N - L;
    } else {
      a = (L + 1) % 3;
      b = (L + 2) % 3;
      end[i] = 1;
    }
    uv[i * 2] = p[a];
    uv[i * 2 + 1] = p[b];
    const e = Math.max(dims[b], 1e-3);
    const local = Math.min(1, Math.max(0, p[b] / e + 0.5)) * 0.9 + 0.05;
    uv1[i * 2] = p[a] / (8 * e);
    uv1[i * 2 + 1] = 1 - (strip + 1) / 8 + local / 8;
    col[i * 3] = tone * (1 + warm);
    col[i * 3 + 1] = tone;
    col[i * 3 + 2] = tone * (1 - warm);
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('uv1', new THREE.BufferAttribute(uv1, 2));
  g.setAttribute('endGrain', new THREE.BufferAttribute(end, 1));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

/** Box with small beveled edges so edges catch the light. */
export function bevelBox(w, h, d, strip = 3) {
  if (detail.low) return boxAttributes(new THREE.BoxGeometry(w, h, d), [w, h, d], strip);
  const r = Math.min(0.015, Math.min(w, h, d) * 0.3);
  return boxAttributes(new RoundedBoxGeometry(w, h, d, 1, r), [w, h, d], strip);
}

/** Axis-aligned box centered at (x, y, z). */
export function box(w, h, d, material, x, y, z, strip = 3) {
  const m = new THREE.Mesh(bevelBox(w, h, d, strip), material);
  m.position.set(x, y, z);
  return shadowed(m);
}

/** Vertical box from y0 to y1. */
export function column(size, y0, y1, material, x, z) {
  return box(size, y1 - y0, size, material, x, (y0 + y1) / 2, z);
}

/** Beam of section w x h spanning p0 -> p1. */
export function beamBetween(p0, p1, w, h, material, extend = 0) {
  const a = new THREE.Vector3(...p0);
  const b = new THREE.Vector3(...p1);
  const len = a.distanceTo(b) + extend * 2;
  const m = new THREE.Mesh(bevelBox(w, h, len), material);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.lookAt(b);
  return shadowed(m);
}

/** Irregular river stone footing with a flat top, partly buried. */
export function stoneGeometry(width, height, seed) {
  const rnd = mulberry32(seed);
  let g = detail.low ? new THREE.BoxGeometry(1, 1, 1, 2, 1, 2) : new THREE.BoxGeometry(1, 1, 1, 5, 3, 5);
  g.deleteAttribute('normal');
  g.deleteAttribute('uv');
  g = mergeVertices(g);
  const pos = g.attributes.position;
  const lumps = Array.from({ length: 6 }, () => ({
    dir: new THREE.Vector3(rnd() - 0.5, (rnd() - 0.5) * 0.6, rnd() - 0.5).normalize(),
    amp: 0.04 + rnd() * 0.06,
  }));
  const skewX = (rnd() - 0.5) * 0.25;
  const skewZ = (rnd() - 0.5) * 0.25;
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    // blend cube toward sphere for rounded corners
    n.copy(v).normalize().multiplyScalar(0.62);
    v.lerp(n, 0.45);
    for (const l of lumps) v.addScaledVector(l.dir, l.amp * Math.max(0, v.clone().normalize().dot(l.dir)) ** 2);
    v.x += (rnd() - 0.5) * 0.025;
    v.z += (rnd() - 0.5) * 0.025;
    const k = 1 - 0.18 * (v.y + 0.5);
    v.x = v.x * k + skewX * (v.y + 0.5) * 0.3;
    v.z = v.z * k + skewZ * (v.y + 0.5) * 0.3;
    if (v.y > 0.36) v.y = 0.36 + (v.y - 0.36) * 0.15; // flat top
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeBoundingBox();
  const bb = g.boundingBox;
  const sink = height * 0.3;
  g.translate(0, -bb.min.y, 0);
  g.scale(width / (bb.max.x - bb.min.x), (height + sink) / (bb.max.y - bb.min.y), width / (bb.max.z - bb.min.z));
  g.translate(0, -sink, 0);
  g.computeVertexNormals();
  // box-projected UVs in meters
  const nrm = g.attributes.normal;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const ax = Math.abs(nrm.getX(i));
    const ay = Math.abs(nrm.getY(i));
    const az = Math.abs(nrm.getZ(i));
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    if (ay >= ax && ay >= az) uv.set([x, z], i * 2);
    else if (ax >= az) uv.set([z + 0.37, y], i * 2);
    else uv.set([x + 0.71, y], i * 2);
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

export function stone(width, height, material, x, z, seed) {
  const m = new THREE.Mesh(stoneGeometry(width, height, seed), material);
  m.position.set(x, 0, z);
  m.rotation.y = (seed * 1.37) % (Math.PI * 2);
  return shadowed(m);
}

export function linspace(a, b, n) {
  if (n === 1) return [(a + b) / 2];
  return Array.from({ length: n }, (_, i) => a + ((b - a) * i) / (n - 1));
}

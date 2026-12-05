import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildTaperedTube } from '../geometry/taperedTube.js';
import { bambooLeafTexture, palmFrondTexture, bananaLeafTexture, shrubLeafTexture, treeLeafTexture } from '../textures/foliage.js';
import { groundHeight, distOutside, FLAT, CENTER } from './terrain.js';
import { mulberry32 } from '../textures/noise.js';
import { onPaving } from './street.js';
import { STREET, toWorld, dirtAmount } from './plan.js';

/** Village vegetation: one InstancedMesh per species and material, leaves sway in the wind shader. */

export const wind = { uTime: { value: 0 } };

/** Rendered by the main camera but skipped by the GTAO pass. */
export const AO_SKIP_LAYER = 1;

/** Inject wind sway into the vertex shader (amplitude ~ local height²). */
function addWind(mat, { amp = 0.05, freq = 1.3, key = 'wind' } = {}) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader, r) => {
    prev?.(shader, r);
    shader.uniforms.uTime = wind.uTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nuniform float uTime;`)
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        {
          vec3 o = vec3(0.0);
          #ifdef USE_INSTANCING
            o = instanceMatrix[3].xyz;
          #endif
          float hgt = max(transformed.y, 0.0);
          float ph = o.x * 0.37 + o.z * 0.29;
          float sway = sin(uTime * ${freq.toFixed(2)} + ph) + 0.45 * sin(uTime * ${(freq * 2.7).toFixed(2)} + ph * 1.7 + transformed.x);
          transformed.x += sway * ${amp.toFixed(4)} * hgt * hgt;
          transformed.z += sway * ${(amp * 0.55).toFixed(4)} * hgt * hgt;
        }`,
      );
  };
  mat.customProgramCacheKey = () => key;
  return mat;
}

// --- Geometry helpers ---

function colorize(geo, fn) {
  const pos = geo.attributes.position;
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) col.set(fn(pos.getX(i), pos.getY(i), pos.getZ(i), i), i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

function onlyPNUC(geo) {
  for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) geo.deleteAttribute(k);
  if (!geo.attributes.color) colorize(geo, () => [1, 1, 1]);
  return geo.index ? geo : geo;
}

/** Leaf ribbon along a curve (palm fronds, banana leaves) with slightly raised edges. */
function ribbon(points, width, { segs = 12, fold = 0.25 } = {}) {
  const curve = new THREE.CatmullRomCurve3(points);
  const pos = [];
  const uv = [];
  const idx = [];
  const up = new THREE.Vector3(0, 1, 0);
  const P = new THREE.Vector3();
  const T = new THREE.Vector3();
  const S = new THREE.Vector3();
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    curve.getPointAt(t, P);
    curve.getTangentAt(t, T);
    S.crossVectors(T, up).normalize();
    if (S.lengthSq() < 1e-6) S.set(1, 0, 0);
    const w = width / 2;
    for (const k of [-1, 0, 1]) {
      const lift = Math.abs(k) * w * fold;
      pos.push(P.x + S.x * w * k, P.y + lift, P.z + S.z * w * k);
      uv.push(t, (k + 1) / 2);
    }
    if (i > 0) {
      const a = (i - 1) * 3;
      for (const c of [0, 1]) idx.push(a + c, a + c + 3, a + c + 1, a + c + 1, a + c + 3, a + c + 4);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Leaf card pivoting at its top center (hanging leaves). */
function hangingCard(w, h) {
  const g = new THREE.PlaneGeometry(w, h);
  g.translate(0, -h / 2 + h * 0.08, 0);
  return g;
}

function ringColor(geo, radial, fn) {
  const pos = geo.attributes.position;
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) col.set(fn(Math.floor(i / (radial + 1)), pos.getY(i)), i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

// --- Species ---

function bambooClump(seed) {
  const rnd = mulberry32(seed);
  const culms = [];
  const leaves = [];
  const n = 13;
  for (let k = 0; k < n; k++) {
    const a = rnd() * Math.PI * 2;
    const r0 = 0.15 + rnd() * 0.45;
    const h = 8 + rnd() * 5;
    const lean = 0.12 + rnd() * 0.3;
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    const base = new THREE.Vector3(dx * r0, -0.1, dz * r0);
    const pts = [0, 0.35, 0.7, 1].map((t) => {
      const out = r0 + lean * h * t * t * 0.9;
      return new THREE.Vector3(dx * out, h * t - h * t * t * t * lean * 0.35, dz * out);
    });
    pts[0].copy(base);
    const curve = new THREE.CatmullRomCurve3(pts);
    const radial = 6;
    const segs = 14;
    const R = 0.05 + rnd() * 0.025;
    const tube = buildTaperedTube(curve, { tubularSegments: segs, radialSegments: radial, radiusProfile: (t) => R * (1 - 0.65 * t) });
    const tone = 0.8 + rnd() * 0.3;
    culms.push(
      ringColor(tube, radial, (ring) => {
        const node = ring % 2 === 0 ? 0.62 : 1; // nodes
        const t = ring / segs;
        return [0.42 * tone * node, (0.5 - t * 0.1) * tone * node, 0.2 * tone * node];
      }),
    );
    for (let t = 0.5; t <= 1.0; t += 0.075) {
      const p = curve.getPointAt(t);
      for (let q = 0; q < 2; q++) {
        const card = hangingCard(1.5, 1.5);
        card.rotateZ((rnd() - 0.5) * 0.6);
        card.rotateY(rnd() * Math.PI * 2);
        card.translate(p.x, p.y, p.z);
        leaves.push(card);
      }
    }
  }
  return { trunk: mergeGeometries(culms), leaves: mergeGeometries(leaves.map(onlyPNUC)) };
}

function palmTree(seed) {
  const rnd = mulberry32(seed);
  const h = 8 + rnd() * 3;
  const bend = 0.6 + rnd() * 1.0;
  const pts = [0, 0.33, 0.66, 1].map((t) => new THREE.Vector3(bend * t * t, h * t, 0));
  pts[0].y = -0.2;
  const curve = new THREE.CatmullRomCurve3(pts);
  const radial = 8;
  const segs = 20;
  const trunk = buildTaperedTube(curve, { tubularSegments: segs, radialSegments: radial, radiusProfile: (t) => 0.17 - 0.06 * t + (t < 0.05 ? 0.08 * (1 - t / 0.05) : 0) });
  ringColor(trunk, radial, (ring) => {
    const c = ring % 2 ? 0.95 : 0.78;
    return [0.5 * c, 0.46 * c, 0.4 * c];
  });
  const top = curve.getPointAt(1);
  const fronds = [];
  const n = 13;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + rnd() * 0.3;
    const elev = -0.3 + rnd() * 0.9;
    const L = 3.0 + rnd() * 0.8;
    const d = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const pts2 = [0, 0.33, 0.66, 1].map((t) => {
      const along = L * t * Math.cos(elev * 0.6);
      const y = L * t * Math.sin(elev) * 0.6 - L * 0.55 * t * t;
      return new THREE.Vector3(top.x + d.x * along, top.y + y, top.z + d.z * along);
    });
    fronds.push(ribbon(pts2, L / 4.2, { segs: 10, fold: 0.35 }));
  }
  return { trunk, leaves: mergeGeometries(fronds.map(onlyPNUC)) };
}

function bananaPlant(seed) {
  const rnd = mulberry32(seed);
  const h = 2.0 + rnd() * 0.8;
  const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, -0.1, 0), new THREE.Vector3(0.05, h * 0.5, 0), new THREE.Vector3(0.08, h, 0.02)]);
  const radial = 10;
  const trunk = buildTaperedTube(curve, { tubularSegments: 8, radialSegments: radial, radiusProfile: (t) => 0.15 - 0.05 * t });
  ringColor(trunk, radial, (ring, y) => {
    const g = 0.75 + 0.25 * Math.sin(ring * 1.7);
    return [0.36 * g, 0.42 * g, 0.22 * g];
  });
  const top = curve.getPointAt(1);
  const leaves = [];
  const n = 7;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + rnd() * 0.5;
    const L = 2.0 + rnd() * 0.7;
    const up = 0.5 + rnd() * 0.5;
    const d = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const pts = [0, 0.3, 0.65, 1].map((t) => {
      const along = L * t * 0.85;
      const y = L * up * t - L * 0.75 * t * t;
      return new THREE.Vector3(top.x + d.x * along, top.y + y, top.z + d.z * along);
    });
    leaves.push(ribbon(pts, L / 2.6, { segs: 10, fold: 0.12 }));
  }
  return { trunk, leaves: mergeGeometries(leaves.map(onlyPNUC)) };
}

function shrubGeo(seed) {
  const rnd = mulberry32(seed);
  const cards = [];
  for (let k = 0; k < 16; k++) {
    const g = new THREE.PlaneGeometry(0.9, 0.9);
    g.rotateX((rnd() - 0.5) * 1.2);
    g.rotateY(rnd() * Math.PI);
    g.translate((rnd() - 0.5) * 0.7, 0.3 + rnd() * 0.6, (rnd() - 0.5) * 0.7);
    cards.push(g);
  }
  return mergeGeometries(cards.map(onlyPNUC));
}

/** Tree crown from leaf cards on an ellipsoid; normals point away from the center for soft lighting. */
function leafCrownGeo(seed, cards = 40) {
  const rnd = mulberry32(seed);
  const parts = [];
  const c = new THREE.Vector3(0, 0, 0);
  for (let k = 0; k < cards; k++) {
    const u = rnd() * 2 - 1;
    const a = rnd() * Math.PI * 2;
    const y = Math.pow(Math.abs(u), 0.8) * Math.sign(u) * 0.75 + 0.1;
    const rr = Math.sqrt(Math.max(0, 1 - u * u)) * (0.85 + rnd() * 0.25);
    const p = new THREE.Vector3(Math.cos(a) * rr, y, Math.sin(a) * rr);
    const size = 0.75 + rnd() * 0.45;
    const g = new THREE.PlaneGeometry(size, size);
    g.lookAt(p.clone().setY(p.y * 0.4).normalize());
    g.rotateZ(rnd() * Math.PI);
    g.translate(p.x, p.y, p.z);
    const pos = g.attributes.position;
    const nrm = g.attributes.normal;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).sub(c).normalize();
      nrm.setXYZ(i, v.x, v.y * 1.2 + 0.2, v.z);
    }
    parts.push(onlyPNUC(g));
  }
  return mergeGeometries(parts);
}

/** Per-tree color variation (instanceColor). */
function tintInstances(im, rnd) {
  const col = new THREE.Color();
  for (let i = 0; i < im.count; i++) {
    const l = 0.75 + rnd() * 0.4;
    col.setRGB(l * (0.9 + rnd() * 0.15), l, l * (0.85 + rnd() * 0.15));
    im.setColorAt(i, col);
  }
  if (im.instanceColor) im.instanceColor.needsUpdate = true;
}

/** Bumpy icosahedron crown (unused). */
function crownGeo(seed, detail = 1, blobsN = 4) {
  const rnd = mulberry32(seed);
  const blobs = [];
  const nb = blobsN;
  for (let b = 0; b < nb; b++) {
    let g = new THREE.IcosahedronGeometry(1, detail);
    g.deleteAttribute('normal');
    g.deleteAttribute('uv');
    g = mergeVertices(g);
    const pos = g.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const n = 1 + 0.12 * Math.sin(v.x * 6 + seed) * Math.sin(v.y * 5.3 + b) * Math.sin(v.z * 6.7) + 0.06 * Math.sin(v.x * 17 + v.z * 13);
      v.multiplyScalar(n);
      v.y *= 0.8;
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    const s = nb === 1 ? 1 : 0.6 + rnd() * 0.3;
    g.scale(s, s, s);
    if (nb > 1) g.translate((rnd() - 0.5) * 0.9, (rnd() - 0.2) * 0.6, (rnd() - 0.5) * 0.9);
    g.computeVertexNormals();
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2));
    blobs.push(g);
  }
  const g = mergeGeometries(blobs);
  return colorize(g, (x, y) => {
    const l = 0.7 + 0.4 * Math.max(0, y) + 0.12 * Math.sin(x * 7 + y * 5);
    return [0.11 * l, 0.19 * l, 0.08 * l];
  });
}

// --- Placement ---

function footprints(plan) {
  const boxes = [];
  // axis-aligned bounds around each (rotated) house
  for (const h of plan.houses) {
    const pts = [[-5.2, -11.5], [5.2, -11.5], [-5.2, 9.5], [5.2, 9.5]].map(([lx, lz]) => toWorld(h, lx, lz));
    boxes.push({
      x0: Math.min(...pts.map((p) => p[0])),
      x1: Math.max(...pts.map((p) => p[0])),
      z0: Math.min(...pts.map((p) => p[1])),
      z1: Math.max(...pts.map((p) => p[1])),
    });
  }
  return boxes;
}
const inBoxes = (boxes, x, z, pad = 0) => boxes.some((b) => x > b.x0 - pad && x < b.x1 + pad && z > b.z0 - pad && z < b.z1 + pad);
// keep trees and shrubs off the paving
const inCourtyard = (x, z) => onPaving(x, z, 2.5);

function matrixAt(x, z, s, rotY, tilt = 0, sy = s) {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, rotY, tilt * 0.6));
  m.compose(new THREE.Vector3(x, groundHeight(x, z), z), q, new THREE.Vector3(s, sy, s));
  return m;
}

function instanced(geo, mat, matrices, { cast = true, receive = true, name } = {}) {
  const im = new THREE.InstancedMesh(geo, mat, matrices.length);
  matrices.forEach((m, i) => im.setMatrixAt(i, m));
  im.instanceMatrix.needsUpdate = true;
  im.castShadow = cast;
  im.receiveShadow = receive;
  im.name = name ?? 'veg';
  im.computeBoundingSphere();
  return im;
}

export function createVegetation(plan, quality = 'high') {
  const group = new THREE.Group();
  group.name = 'vegetasi';
  const rnd = mulberry32(777);
  const boxes = footprints(plan);

  const leafMat = (map, { amp = 0.012, key = 'leaf', ...matOpts } = {}) =>
    addWind(
      new THREE.MeshStandardMaterial({ map, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.78, metalness: 0, ...matOpts }),
      { amp, freq: 1.1, key },
    );
  const barkMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0 });

  // bamboo behind the rows and at the street ends
  const bambooMats = [];
  const bambooPos = [];
  for (let k = 0; k < 6; k++) bambooPos.push([-30 + rnd() * 60, -15 - rnd() * 7]);
  for (let k = 0; k < 5; k++) bambooPos.push([-30 + rnd() * 60, STREET.z * 2 + 14 + rnd() * 7]);
  bambooPos.push([STREET.x0 - 5, STREET.z - 9], [STREET.x1 + 4, STREET.z + 9], [-24, 4], [24, 27]);
  for (const [x, z] of bambooPos) if (!inBoxes(boxes, x, z, 1.5)) bambooMats.push(matrixAt(x, z, 0.85 + rnd() * 0.35, rnd() * 6.28));
  const colliders = [];
  const addCol = (m, r, kind) => colliders.push({ x: m.elements[12], z: m.elements[14], r, kind });
  bambooMats.forEach((m) => addCol(m, 0.75 * new THREE.Vector3().setFromMatrixScale(m).x, 'bambu'));
  const bam = bambooClump(31);
  const bLeaf = leafMat(bambooLeafTexture(3), { key: 'bambooLeaf', amp: 0.006 });
  group.add(instanced(bam.trunk, barkMat, bambooMats, { name: 'bambu' }), instanced(bam.leaves, bLeaf, bambooMats, { name: 'daunBambu' }));

  const palmMats = [];
  for (let k = 0; k < 16; k++) {
    let x;
    let z;
    let tries = 0;
    do {
      const side = rnd();
      if (side < 0.35) [x, z] = [FLAT.x0 + rnd() * 10 - 4, FLAT.z0 + rnd() * (FLAT.z1 - FLAT.z0)];
      else if (side < 0.7) [x, z] = [FLAT.x1 - rnd() * 10 + 4, FLAT.z0 + rnd() * (FLAT.z1 - FLAT.z0)];
      else [x, z] = [FLAT.x0 + rnd() * (FLAT.x1 - FLAT.x0), rnd() < 0.5 ? -12 - rnd() * 10 : 34 + rnd() * 8];
    } while ((inBoxes(boxes, x, z, 2) || inCourtyard(x, z)) && ++tries < 20);
    palmMats.push(matrixAt(x, z, 0.85 + rnd() * 0.3, rnd() * 6.28));
  }
  palmMats.forEach((m) => addCol(m, 0.3, 'palem'));
  const palm = palmTree(53);
  const pLeaf = leafMat(palmFrondTexture(5), { key: 'palmLeaf', amp: 0.0035 });
  group.add(instanced(palm.trunk, barkMat, palmMats, { name: 'palem' }), instanced(palm.leaves, pLeaf, palmMats, { name: 'pelepah' }));

  // bananas between the houses
  const banMats = [];
  const banPos = [];
  for (const h of plan.houses) {
    for (const side of [-1, 1]) {
      if (rnd() < 0.3) continue;
      const [x, z] = toWorld(h, side * 5.5 + (rnd() - 0.5) * 0.6, -4 + rnd() * 6);
      banPos.push([x, z]);
      banMats.push(matrixAt(x, z, 0.9 + rnd() * 0.3, rnd() * 6.28));
    }
  }
  banMats.forEach((m) => addCol(m, 0.28, 'pisang'));
  const ban = bananaPlant(71);
  const bnLeaf = leafMat(bananaLeafTexture(7), { key: 'bananaLeaf', amp: 0.02 });
  group.add(instanced(ban.trunk, barkMat, banMats, { name: 'pisang' }), instanced(ban.leaves, bnLeaf, banMats, { name: 'daunPisang' }));

  const shrubMats = [];
  for (let k = 0; k < 90; k++) {
    const a = rnd() * Math.PI * 2;
    const r = 20 + rnd() * 55;
    const x = CENTER.x + Math.cos(a) * r * 1.2;
    const z = CENTER.z + Math.sin(a) * r;
    if (inBoxes(boxes, x, z, 1) || inCourtyard(x, z)) continue;
    shrubMats.push(matrixAt(x, z, 0.8 + rnd() * 1.1, rnd() * 6.28));
  }
  const sLeaf = leafMat(shrubLeafTexture(11), { key: 'shrubLeaf', amp: 0.03 });
  group.add(instanced(shrubGeo(91), sLeaf, shrubMats, { name: 'semak' }));

  // trees around the village and forest on the hills
  const treeTex = treeLeafTexture(23);
  const crownMat = addWind(
    new THREE.MeshStandardMaterial({ map: treeTex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.85, metalness: 0 }),
    { amp: 0.004, freq: 0.9, key: 'treeLeaf' },
  );
  const forestMat = new THREE.MeshStandardMaterial({ map: treeTex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.9, metalness: 0 });
  const nearTree = [];
  for (let k = 0; k < 34; k++) {
    const a = rnd() * Math.PI * 2;
    const r = 52 + rnd() * 35;
    const x = CENTER.x + Math.cos(a) * r * 1.15;
    const z = CENTER.z + Math.sin(a) * r;
    if (distOutside(x, z) < 3) continue;
    nearTree.push({ x, z, s: 3 + rnd() * 2.5, r: rnd() * 6.28 });
  }
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.3, 1, 7).translate(0, 0.5, 0);
  colorize(trunkGeo, () => [0.3, 0.25, 0.2]);
  const crown = leafCrownGeo(5, 46).translate(0, 1.5, 0);
  const trunkM = nearTree.map((t) => matrixAt(t.x, t.z, t.s * 0.4, t.r, 0, t.s * 1.2));
  const crownM = nearTree.map((t) => {
    const m = matrixAt(t.x, t.z, t.s, t.r, 0, t.s);
    m.elements[13] += t.s * 0.9;
    return m;
  });
  const crowns = instanced(crown, crownMat, crownM, { name: 'tajuk' });
  tintInstances(crowns, rnd);
  group.add(instanced(trunkGeo, barkMat, trunkM, { name: 'batangPohon' }), crowns);

  const forestM = [];
  const target = quality === 'low' ? 2000 : 3500;
  let guard = 0;
  while (forestM.length < target && guard++ < target * 6) {
    const a = rnd() * Math.PI * 2;
    const r = 70 + Math.pow(rnd(), 0.8) * 330;
    const x = CENTER.x + Math.cos(a) * r;
    const z = CENTER.z + Math.sin(a) * r;
    const d = distOutside(x, z);
    if (d < 40) continue;
    // denser on the upper slopes
    const y = groundHeight(x, z);
    if (y < 3 && rnd() < 0.7) continue;
    const s = 2.2 + rnd() * 2.0;
    const m = matrixAt(x, z, s, rnd() * 6.28, 0, s * (1.0 + rnd() * 0.6));
    m.elements[13] += s * 0.5;
    forestM.push(m);
  }
  const forest = instanced(leafCrownGeo(9, 26), forestMat, forestM, { cast: false, receive: false, name: 'hutan' });
  tintInstances(forest, rnd);
  forest.layers.set(AO_SKIP_LAYER);
  group.add(forest);

  nearTree.forEach((t) => colliders.push({ x: t.x, z: t.z, r: t.s * 0.14, kind: 'pohon' }));
  group.add(createGrass(plan, boxes, quality));
  group.userData.colliders = colliders;
  return group;
}

// --- Grass: curved blades, gradient color, upward normals ---
function grassClumpGeo(seed) {
  const rnd = mulberry32(seed);
  const pos = [];
  const nrm = [];
  const col = [];
  const idx = [];
  const blades = 7;
  const levels = 4;
  for (let b = 0; b < blades; b++) {
    const a = rnd() * Math.PI * 2;
    const r0 = rnd() * 0.12;
    const bx = Math.cos(a) * r0;
    const bz = Math.sin(a) * r0;
    const h = 0.28 + rnd() * 0.38;
    const w = 0.022 + rnd() * 0.014;
    const bend = 0.12 + rnd() * 0.25;
    const dir = rnd() * Math.PI * 2;
    const dry = rnd() < 0.12;
    const base = dry ? [0.26, 0.25, 0.13] : [0.08, 0.16, 0.05];
    const tip = dry ? [0.52, 0.48, 0.26] : [0.27, 0.45, 0.13];
    const start = pos.length / 3;
    for (let l = 0; l <= levels; l++) {
      const t = l / levels;
      const off = bend * t * t;
      const cx = bx + Math.cos(dir) * off;
      const cz = bz + Math.sin(dir) * off;
      const ww = w * (1 - t * 0.92);
      const sx = -Math.sin(dir) * ww;
      const sz = Math.cos(dir) * ww;
      pos.push(cx - sx, h * t, cz - sz, cx + sx, h * t, cz + sz);
      for (let q = 0; q < 2; q++) {
        nrm.push(Math.cos(dir) * 0.3, 0.95, Math.sin(dir) * 0.3);
        col.push(base[0] + (tip[0] - base[0]) * t, base[1] + (tip[1] - base[1]) * t, base[2] + (tip[2] - base[2]) * t);
      }
      if (l > 0) {
        const a0 = start + (l - 1) * 2;
        idx.push(a0, a0 + 1, a0 + 2, a0 + 1, a0 + 3, a0 + 2);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

function createGrass(plan, boxes, quality) {
  const rnd = mulberry32(4242);
  const mat = addWind(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9, metalness: 0 }), {
    amp: 0.35,
    freq: 1.6,
    key: 'grass',
  });
  const target = quality === 'low' ? 4000 : 9000;
  const mats = [];
  const ok = (x, z) => !onPaving(x, z, 0.28) && dirtAmount(x, z) < 0.55;
  let guard = 0;
  while (mats.length < target && guard++ < target * 8) {
    const x = CENTER.x + (rnd() - 0.5) * 2 * 70;
    const z = CENTER.z + (rnd() - 0.5) * 2 * 56;
    if (!ok(x, z)) continue;
    const s = 0.65 + rnd() * 0.6;
    mats.push(matrixAt(x, z, s, rnd() * 6.28, 0, s * (0.7 + rnd() * 0.45)));
  }
  // dense short grass along both street edges
  const band = quality === 'low' ? 1800 : 4500;
  const half = STREET.width / 2;
  for (let k = 0; k < band * 3 && mats.length < target + band; k++) {
    const x = STREET.x0 + rnd() * (STREET.x1 - STREET.x0);
    const side = rnd() < 0.5 ? -1 : 1;
    const z = STREET.z + side * (half + 0.3 + Math.pow(rnd(), 1.6) * 1.8);
    if (!ok(x, z)) continue;
    const s = 0.7 + rnd() * 0.45;
    mats.push(matrixAt(x, z, s, rnd() * 6.28, 0, s * (0.55 + rnd() * 0.35)));
  }
  const im = instanced(grassClumpGeo(17), mat, mats, { cast: false, receive: true, name: 'rumput' });
  im.userData.fullCount = mats.length;
  im.layers.set(AO_SKIP_LAYER);
  return im;
}

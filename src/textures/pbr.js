/**
 * Pipa tekstur PBR prosedural.
 *
 * Setiap permukaan digambar dua kali di Canvas 2D (gambar vektor, cepat):
 *   - albedo (warna)            -> map (sRGB)
 *   - height (relief, abu-abu)
 * lalu diproses di GPU dengan beberapa pass shader layar penuh ke render target:
 *   1. blur height (dua arah)                      -> dasar AO
 *   2. normal map   : gradien height (beda pusat)
 *   3. ORM          : R = AO (height blur - height), G = roughness
 *   4. albedo akhir : kotoran di cekungan, cat pudar & mengelupas (noise periodik)
 * Hasil render target langsung dipakai sebagai tekstur (tanpa baca balik ke CPU),
 * lengkap dengan mipmap & anisotropic filtering.
 */
import * as THREE from 'three';
import { mulberry32 } from './noise.js';

let renderer = null;
let maxAniso = 8;

/** Wajib dipanggil sekali sebelum membuat tekstur. */
export function setTextureRenderer(r) {
  renderer = r;
  maxAniso = r.capabilities.getMaxAnisotropy();
}

export function createSurface(w, h) {
  const mk = () => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  };
  const albedo = mk();
  const height = mk();
  return { w, h, albedo, height, A: albedo.getContext('2d'), H: height.getContext('2d') };
}

// ---------------------------------------------------------------------------
// Noise CPU cepat (dipakai generator tekstur alami)
// ---------------------------------------------------------------------------

/** Medan fBm periodik ukuran n x n (Float32Array, 0..1). */
export function fbmField(n, seed, cells = 8, octaves = 5, gain = 0.5, stretchX = 1) {
  const out = new Float32Array(n * n);
  const rnd = mulberry32(seed);
  let amp = 1;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    const cx = Math.max(1, Math.round(cells * stretchX)) << o;
    const cy = cells << o;
    const grid = new Float32Array(cx * cy);
    for (let i = 0; i < grid.length; i++) grid[i] = rnd();
    for (let y = 0; y < n; y++) {
      const gy = (y / n) * cy;
      const y0 = Math.floor(gy);
      const fy = gy - y0;
      const sy = fy * fy * (3 - 2 * fy);
      const r0 = (y0 % cy) * cx;
      const r1 = ((y0 + 1) % cy) * cx;
      for (let x = 0; x < n; x++) {
        const gx = (x / n) * cx;
        const x0 = Math.floor(gx);
        const fx = gx - x0;
        const sx = fx * fx * (3 - 2 * fx);
        const x1 = (x0 + 1) % cx;
        const a = grid[r0 + x0] + (grid[r0 + x1] - grid[r0 + x0]) * sx;
        const b = grid[r1 + x0] + (grid[r1 + x1] - grid[r1 + x0]) * sx;
        out[y * n + x] += (a + (b - a) * sy) * amp;
      }
    }
    norm += amp;
    amp *= gain;
  }
  for (let i = 0; i < out.length; i++) out[i] /= norm;
  return out;
}

/** Sampel bilinear periodik dari medan n x n pada koordinat 0..1. */
export function sampleField(field, n, u, v) {
  let x = (u - Math.floor(u)) * n;
  let y = (v - Math.floor(v)) * n;
  const x0 = x | 0;
  const y0 = y | 0;
  x -= x0;
  y -= y0;
  const x1 = x0 + 1 === n ? 0 : x0 + 1;
  const y1 = y0 + 1 === n ? 0 : y0 + 1;
  const r0 = y0 * n;
  const r1 = y1 * n;
  const a = field[r0 + x0] + (field[r0 + x1] - field[r0 + x0]) * x;
  const b = field[r1 + x0] + (field[r1 + x1] - field[r1 + x0]) * x;
  return a + (b - a) * y;
}

// ---------------------------------------------------------------------------
// Pass GPU
// ---------------------------------------------------------------------------

const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const quadScene = new THREE.Scene();
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
quad.frustumCulled = false;
quadScene.add(quad);

const VERT = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const NOISE = /* glsl */ `
  float hash21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  // value noise periodik (period sel) -> menyambung saat tekstur di-tile
  float pnoise(vec2 p, float period) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    vec2 i1 = mod(i + 1.0, period);
    i = mod(i, period);
    return mix(mix(hash21(i), hash21(vec2(i1.x, i.y)), f.x),
               mix(hash21(vec2(i.x, i1.y)), hash21(i1), f.x), f.y);
  }
  float pfbm(vec2 uv, float cells, float seed) {
    float s = 0.0, a = 0.5, n = 0.0;
    for (int o = 0; o < 5; o++) {
      float c = cells * pow(2.0, float(o));
      s += pnoise(uv * c + seed * 17.0, c) * a;
      n += a;
      a *= 0.55;
    }
    return s / n;
  }
`;

function makeRT(w, h, srgb) {
  const rt = new THREE.WebGLRenderTarget(w, h, {
    type: THREE.UnsignedByteType,
    format: THREE.RGBAFormat,
    colorSpace: srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
    depthBuffer: false,
    anisotropy: maxAniso,
  });
  return rt;
}

function pass(material, rt) {
  quad.material = material;
  renderer.setRenderTarget(rt);
  renderer.render(quadScene, quadCam);
}

const blurMat = new THREE.ShaderMaterial({
  vertexShader: VERT,
  fragmentShader: /* glsl */ `
    uniform sampler2D tSrc;
    uniform vec2 uStep;
    uniform int uRadius;
    varying vec2 vUv;
    void main() {
      float s = 0.0;
      float n = 0.0;
      for (int i = -16; i <= 16; i++) {
        if (abs(i) > uRadius) continue;
        float w = 1.0 - abs(float(i)) / float(uRadius + 1);
        s += texture2D(tSrc, vUv + uStep * float(i)).r * w;
        n += w;
      }
      gl_FragColor = vec4(vec3(s / n), 1.0);
    }`,
  uniforms: { tSrc: { value: null }, uStep: { value: new THREE.Vector2() }, uRadius: { value: 4 } },
});

const normalMat = new THREE.ShaderMaterial({
  vertexShader: VERT,
  fragmentShader: /* glsl */ `
    uniform sampler2D tH;
    uniform vec2 uTexel;
    uniform float uStrength;
    varying vec2 vUv;
    void main() {
      float l = texture2D(tH, vUv - vec2(uTexel.x, 0.0)).r;
      float r = texture2D(tH, vUv + vec2(uTexel.x, 0.0)).r;
      float d = texture2D(tH, vUv - vec2(0.0, uTexel.y)).r;
      float u = texture2D(tH, vUv + vec2(0.0, uTexel.y)).r;
      vec3 n = normalize(vec3((l - r) * uStrength, (d - u) * uStrength, 1.0));
      gl_FragColor = vec4(n * 0.5 + 0.5, 1.0);
    }`,
  uniforms: { tH: { value: null }, uTexel: { value: new THREE.Vector2() }, uStrength: { value: 6 } },
});

const ormMat = new THREE.ShaderMaterial({
  vertexShader: VERT,
  fragmentShader: /* glsl */ `
    uniform sampler2D tH;
    uniform sampler2D tB;
    uniform float uAo, uRoughBase, uRoughGroove, uSeed;
    varying vec2 vUv;
    ${NOISE}
    void main() {
      float h = texture2D(tH, vUv).r;
      float b = texture2D(tB, vUv).r;
      float ao = clamp(1.0 - max(0.0, b - h) * uAo, 0.0, 1.0);
      float n = pfbm(vUv, 6.0, uSeed);
      float rough = clamp(uRoughBase + (1.0 - h) * uRoughGroove + (n - 0.5) * 0.12, 0.0, 1.0);
      gl_FragColor = vec4(ao, rough, 0.0, 1.0);
    }`,
  uniforms: {
    tH: { value: null },
    tB: { value: null },
    uAo: { value: 2 },
    uRoughBase: { value: 0.75 },
    uRoughGroove: { value: 0.2 },
    uSeed: { value: 1 },
  },
});

const albedoMat = new THREE.ShaderMaterial({
  vertexShader: VERT,
  fragmentShader: /* glsl */ `
    uniform sampler2D tA;
    uniform sampler2D tH;
    uniform sampler2D tB;
    uniform float uGroove, uFade, uPeel, uSeed;
    uniform vec3 uPeelColor;
    varying vec2 vUv;
    ${NOISE}
    void main() {
      vec3 c = texture2D(tA, vUv).rgb;           // linear (kanvas sRGB didekode GPU)
      float h = texture2D(tH, vUv).r;
      float b = texture2D(tB, vUv).r;
      float cav = max(0.0, b - h);
      c *= 1.0 - uGroove * min(1.0, cav * 4.0);  // kotoran mengendap di alur
      float lum = dot(c, vec3(0.3, 0.59, 0.11));
      c = mix(c, vec3(lum) * vec3(1.08, 1.06, 1.0), uFade);   // pigmen pudar
      float n = pfbm(vUv, 6.0, uSeed);
      float n2 = pfbm(vUv * 3.0, 12.0, uSeed + 3.0);
      float peel = clamp((n2 - (0.7 - uPeel * 0.45)) * 7.0, 0.0, 1.0) * h;
      c = mix(c, uPeelColor, peel * step(0.001, uPeel));     // cat mengelupas -> kayu
      c *= 0.92 + 0.16 * n;
      gl_FragColor = vec4(c, 1.0);
    }`,
  uniforms: {
    tA: { value: null },
    tH: { value: null },
    tB: { value: null },
    uGroove: { value: 0.35 },
    uFade: { value: 0 },
    uPeel: { value: 0 },
    uSeed: { value: 1 },
    uPeelColor: { value: new THREE.Color(0x6b5442) },
  },
});

function canvasTex(canvas, srgb, wrap) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.generateMipmaps = false;
  t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

/**
 * Ubah surface (albedo + height) menjadi set tekstur PBR (di GPU).
 * @param {object} s       hasil createSurface (sudah digambar)
 * @param {object} o
 * @param {number} o.normalStrength  kecuraman relief
 * @param {number} o.bevel           blur kecil height agar tepi ukiran membulat (px)
 * @param {number} o.aoRadius        radius AO (px)
 * @param {number} o.aoStrength
 * @param {number} o.roughBase       roughness bidang tinggi
 * @param {number} o.roughGroove     tambahan roughness di cekungan
 * @param {boolean} o.wrap           tekstur di-tile (tepi menyambung)
 * @param {number} o.grooveDarken    penggelapan albedo di cekungan
 * @param {object}  o.wear           {seed, amount, fade, color}: cat pudar & mengelupas
 */
export function finalizeSurface(s, o = {}) {
  const {
    normalStrength = 3,
    bevel = 1,
    aoRadius = 10,
    aoStrength = 2.2,
    roughBase = 0.72,
    roughGroove = 0.2,
    wrap = false,
    wear = null,
    grooveDarken = 0.35,
  } = o;
  if (!renderer) throw new Error('setTextureRenderer(renderer) belum dipanggil');
  const { w, h } = s;
  const prevRT = renderer.getRenderTarget();
  const tA = canvasTex(s.albedo, true, wrap);
  const tH0 = canvasTex(s.height, false, wrap);
  const tmp = (fmt) => new THREE.WebGLRenderTarget(w, h, {
    depthBuffer: false,
    wrapS: wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping,
    wrapT: wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping,
    type: fmt,
  });
  const rtA = tmp(THREE.HalfFloatType);
  const rtB = tmp(THREE.HalfFloatType);
  const rtH = tmp(THREE.HalfFloatType);

  const blur = (src, dst, r, dx, dy) => {
    blurMat.uniforms.tSrc.value = src;
    blurMat.uniforms.uRadius.value = Math.min(16, Math.max(0, Math.round(r)));
    blurMat.uniforms.uStep.value.set(dx / w, dy / h);
    pass(blurMat, dst);
  };
  // height sedikit dihaluskan (tepi pahatan membulat)
  blur(tH0, rtA, bevel, 1, 0);
  blur(rtA.texture, rtH, bevel, 0, 1);
  // height blur lebar untuk AO
  blur(rtH.texture, rtA, aoRadius, 1, 0);
  blur(rtA.texture, rtB, aoRadius, 0, 1);

  const rtN = makeRT(w, h, false);
  normalMat.uniforms.tH.value = rtH.texture;
  normalMat.uniforms.uTexel.value.set(1 / w, 1 / h);
  normalMat.uniforms.uStrength.value = normalStrength * 4;
  pass(normalMat, rtN);

  const rtO = makeRT(w, h, false);
  const seed = wear?.seed ?? 3;
  Object.assign(ormMat.uniforms.uAo, { value: aoStrength });
  ormMat.uniforms.tH.value = rtH.texture;
  ormMat.uniforms.tB.value = rtB.texture;
  ormMat.uniforms.uRoughBase.value = roughBase;
  ormMat.uniforms.uRoughGroove.value = roughGroove;
  ormMat.uniforms.uSeed.value = seed;
  pass(ormMat, rtO);

  const rtC = makeRT(w, h, true);
  const U = albedoMat.uniforms;
  U.tA.value = tA;
  U.tH.value = rtH.texture;
  U.tB.value = rtB.texture;
  U.uGroove.value = grooveDarken;
  U.uFade.value = wear ? wear.fade ?? 0.12 : 0;
  U.uPeel.value = wear ? wear.amount : 0;
  U.uSeed.value = seed;
  U.uPeelColor.value.set(wear?.color ?? 0x6b5442);
  pass(albedoMat, rtC);

  renderer.setRenderTarget(prevRT);
  for (const t of [tA, tH0]) t.dispose();
  for (const r of [rtA, rtB, rtH]) r.dispose();

  return { map: rtC.texture, normalMap: rtN.texture, ormMap: rtO.texture };
}

/** Set tekstur -> parameter MeshStandardMaterial. */
export function pbrParams(set, extra = {}) {
  return {
    map: set.map,
    normalMap: set.normalMap,
    roughnessMap: set.ormMap,
    aoMap: set.ormMap,
    roughness: 1,
    metalness: 0,
    ...extra,
  };
}

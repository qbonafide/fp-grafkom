import * as THREE from 'three';

/**
 * Pelapukan berbasis posisi & normal dunia, disuntikkan ke MeshStandardMaterial
 * lewat onBeforeCompile (tanpa tekstur tambahan):
 *   - kotoran/percikan tanah: makin gelap mendekati tanah (y kecil)
 *   - pudar matahari: permukaan menghadap langit lebih pucat & kurang jenuh
 *   - lumut: bercak hijau di permukaan yang menghadap ke atas (noise dunia)
 *   - lingkar tahun: ujung potongan balok (atribut endGrain = 1)
 */
export function applyWeathering(
  mat,
  { dirt = 0.5, dirtHeight = 0.9, fade = 0.2, moss = 0, mossColor = 0x56623d, endGrain = false } = {},
) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uDirt = { value: dirt };
    shader.uniforms.uDirtH = { value: dirtHeight };
    shader.uniforms.uFade = { value: fade };
    shader.uniforms.uMoss = { value: moss };
    shader.uniforms.uMossColor = { value: new THREE.Color(mossColor) };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vWPos;
        varying vec3 vWNrm;
        ${endGrain ? 'attribute float endGrain; varying float vEnd; varying vec2 vRawUv;' : ''}`,
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vWNrm = normalize(mat3(modelMatrix) * objectNormal);
        ${endGrain ? 'vEnd = endGrain; vRawUv = uv;' : ''}`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uDirt;
        uniform float uDirtH;
        uniform float uFade;
        uniform float uMoss;
        uniform vec3 uMossColor;
        varying vec3 vWPos;
        varying vec3 vWNrm;
        ${endGrain ? 'varying float vEnd; varying vec2 vRawUv;' : ''}
        float wHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float wNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(wHash(i), wHash(i + vec2(1.0, 0.0)), f.x),
                     mix(wHash(i + vec2(0.0, 1.0)), wHash(i + vec2(1.0, 1.0)), f.x), f.y);
        }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          vec3 col = diffuseColor.rgb;
          ${
            endGrain
              ? `if (vEnd > 0.5) {
            float rr = length(vRawUv) * 75.0 + wNoise(vRawUv * 14.0) * 2.5;
            float ring = smoothstep(0.15, 0.5, abs(fract(rr) - 0.5));
            vec3 endCol = vec3(0.50, 0.37, 0.25);
            col = mix(endCol * 0.62, endCol, ring) * (0.88 + 0.24 * wNoise(vRawUv * 45.0));
            #ifdef USE_COLOR
              col *= vColor.rgb;
            #endif
          }`
              : ''
          }
          // variasi warna skala besar (memecah pengulangan tile)
          float big = wNoise(vWPos.xz * 0.21 + vWPos.y * 0.13) * 0.6 + wNoise(vWPos.zy * 0.47 + 3.0) * 0.4;
          col *= 0.86 + 0.28 * big;
          float n1 = wNoise(vWPos.xz * 1.7 + vWPos.y * 0.9);
          float dirtF = (1.0 - smoothstep(0.0, uDirtH, vWPos.y + (n1 - 0.5) * 0.3)) * uDirt;
          col *= mix(vec3(1.0), vec3(0.56, 0.5, 0.44), dirtF);
          float up = smoothstep(0.3, 0.95, vWNrm.y);
          float lum = dot(col, vec3(0.3, 0.59, 0.11));
          col = mix(col, vec3(lum) * vec3(1.08, 1.05, 1.0), up * uFade);
          float n2 = wNoise(vWPos.xz * 3.1 + 7.0) * 0.6 + wNoise(vWPos.xz * 9.0 + vWPos.y * 3.0) * 0.4;
          col = mix(col, uMossColor * (0.75 + 0.5 * n2), up * smoothstep(0.42, 0.68, n2) * uMoss);
          diffuseColor.rgb = col;
        }`,
      );
  };
  mat.customProgramCacheKey = () => `weather_${endGrain ? 1 : 0}`;
  return mat;
}

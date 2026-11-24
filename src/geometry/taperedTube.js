import * as THREE from 'three';

/**
 * @param {THREE.Curve} curve
 * @param {object} opts
 * @param {number} opts.tubularSegments
 * @param {number} opts.radialSegments
 * @param {number} opts.radiusStart
 * @param {number} opts.radiusEnd
 * @param {(t:number)=>number} [opts.radiusProfile]  override profil radius
 */
export function buildTaperedTube(
  curve,
  {
    tubularSegments = 16,
    radialSegments = 8,
    radiusStart = 0.06,
    radiusEnd = 0.008,
    radiusProfile = null,
  } = {},
) {
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];

  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const P = new THREE.Vector3();
  const normal = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    curve.getPointAt(t, P);

    const N = frames.normals[i];
    const B = frames.binormals[i];

    const r = radiusProfile
      ? radiusProfile(t)
      : radiusStart + (radiusEnd - radiusStart) * Math.pow(t, 0.85);

    for (let j = 0; j <= radialSegments; j++) {
      const v = (j / radialSegments) * Math.PI * 2;
      const sin = Math.sin(v);
      const cos = -Math.cos(v);

      normal.set(cos * N.x + sin * B.x, cos * N.y + sin * B.y, cos * N.z + sin * B.z).normalize();
      normals.push(normal.x, normal.y, normal.z);

      positions.push(P.x + r * normal.x, P.y + r * normal.y, P.z + r * normal.z);
      uvs.push(t, j / radialSegments);
    }
  }

  for (let i = 1; i <= tubularSegments; i++) {
    for (let j = 1; j <= radialSegments; j++) {
      const a = (radialSegments + 1) * (i - 1) + (j - 1);
      const b = (radialSegments + 1) * i + (j - 1);
      const c = (radialSegments + 1) * i + j;
      const d = (radialSegments + 1) * (i - 1) + j;
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeBoundingSphere();
  return geo;
}


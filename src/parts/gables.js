import * as THREE from 'three';
import { HOUSE, GABLE } from '../params.js';
import { getMaterials } from '../materials.js';
import { roofCrossSection } from './roof.js';

/**
 * Poligon muka gable: alas selebar dinding pada wallTop, lalu mengikuti kurva atap.
 */
function gableOutline(roofPoint, z) {
  const curve = roofCrossSection(roofPoint, z, 56);
  const hw = HOUSE.halfWidth;
  const baseY = HOUSE.wallTop;

  const top = curve.filter((p) => Math.abs(p.x) <= hw + 0.001);

  const outline = [new THREE.Vector2(-hw, baseY)];
  for (const p of top) {
    outline.push(new THREE.Vector2(p.x, Math.max(p.y, baseY)));
  }
  outline.push(new THREE.Vector2(hw, baseY));

  return { outline, baseY };
}

function buildGableFaceGeometry(outline, z) {
  const shape = new THREE.Shape(outline);
  const geo = new THREE.ShapeGeometry(shape);

  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of outline) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  const spanX = maxX - minX || 1;
  const spanY = maxY - minY || 1;

  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, (pos.getX(i) - minX) / spanX, (pos.getY(i) - minY) / spanY);
  }
  uv.needsUpdate = true;

  // UV dihitung dari x/y asli, jadi translasi Z dilakukan PALING AKHIR.
  // Rotasi tidak dipakai: material gable memakai DoubleSide sehingga normal
  // sisi belakang otomatis dibalik oleh shader. Memutar geometri yang sudah
  // dipindah akan membalik tanda Z dan menempatkan gable di sisi yang salah.
  geo.translate(0, 0, z);

  geo.computeVertexNormals();
  return geo;
}

function buildGable({ roofPoint, z, isFront }) {
  const mats = getMaterials();
  const group = new THREE.Group();
  group.name = isFront ? 'gableFront' : 'gableBack';

  const { outline, baseY } = gableOutline(roofPoint, z);

  const face = new THREE.Mesh(buildGableFaceGeometry(outline, z), mats.gableBoard);
  face.castShadow = true;
  face.receiveShadow = true;
  group.add(face);

  // Balok ambang bawah gable (menyambung ke kepala dinding)
  const sill = new THREE.Mesh(
    new THREE.BoxGeometry(HOUSE.halfWidth * 2 + 0.16, 0.14, 0.16),
    mats.beam,
  );
  sill.position.set(0, baseY - 0.05, z);
  sill.castShadow = true;
  sill.receiveShadow = true;
  group.add(sill);

  return group;
}

/**
 * @param {Function} roofPoint fungsi permukaan atap dari roof.js
 */
export function createGables(roofPoint) {
  const group = new THREE.Group();
  group.name = 'gables';

  group.add(
    buildGable({
      roofPoint,
      z: HOUSE.halfLength + GABLE.inset,
      isFront: true,
    }),
  );

  group.add(
    buildGable({
      roofPoint,
      z: -HOUSE.halfLength - GABLE.inset,
      isFront: false,
    }),
  );

  return group;
}

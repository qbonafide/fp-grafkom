import * as THREE from 'three';
import { box, column, beamBetween, stone } from '../house/util.js';
import { getPBRMaterials } from '../house/pbrMaterials.js';
import { groundHeight } from './terrain.js';
import { STREET } from './plan.js';

/**
 * Street lamps: wooden posts on stone footings with a lantern on an arm over
 * the street. The point lights are created once and only dimmed by day, so
 * the light count (and the compiled shaders) never changes.
 */
const half = STREET.width / 2;
// x along the street, side: -1 = south edge (main house row), +1 = north edge
export const LAMP_SPOTS = [
  [-5.5, -1], [5.5, -1],
  [-11, 1], [0, 1], [11, 1],
];

const POST_H = 3.1;
const ARM = 0.75;
const NIGHT_INTENSITY = 9;

export function createStreetLamps() {
  const group = new THREE.Group();
  group.name = 'lampuJalan';
  const M = getPBRMaterials();
  const glass = new THREE.MeshStandardMaterial({ name: 'kacaLampu', color: 0xf6e7c6, emissive: 0xffb45e, emissiveIntensity: 0, roughness: 0.3 });
  const iron = new THREE.MeshStandardMaterial({ color: 0x2a2522, roughness: 0.55, metalness: 0.6 });
  const lights = [];
  const colliders = [];

  LAMP_SPOTS.forEach(([x, side], i) => {
    const z = STREET.z + side * (half + 0.45);
    const g = new THREE.Group();
    g.userData.info = 'lampuJalan';
    g.position.set(x, groundHeight(x, z), z);
    g.rotation.y = side > 0 ? Math.PI : 0; // arm points over the street (+z local)

    g.add(stone(0.5, 0.22, M.stone, 0, 0, 40 + i));
    g.add(column(0.15, 0.18, POST_H, M.post, 0, 0));
    g.add(box(0.24, 0.06, 0.24, M.beam, 0, POST_H + 0.03, 0));
    g.add(box(0.08, 0.1, ARM + 0.12, M.beam, 0, POST_H - 0.2, ARM / 2));
    g.add(beamBetween([0, POST_H - 0.75, 0.06], [0, POST_H - 0.24, ARM * 0.62], 0.06, 0.06, M.beam));

    // lantern: iron frame around a glowing glass core
    const lz = ARM - 0.02;
    const top = POST_H - 0.32;
    g.add(column(0.012, top, POST_H - 0.25, iron, 0, lz));
    g.add(box(0.26, 0.03, 0.26, iron, 0, top, lz));
    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.12, 4).rotateY(Math.PI / 4), iron);
    roof.position.set(0, top + 0.07, lz);
    roof.castShadow = true;
    g.add(roof);
    const core = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.24, 0.17), glass);
    core.position.set(0, top - 0.14, lz);
    g.add(core);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(column(0.018, top - 0.28, top, iron, sx * 0.1, lz + sz * 0.1));
    g.add(box(0.24, 0.025, 0.24, iron, 0, top - 0.28, lz));

    const light = new THREE.PointLight(0xffb062, 0, 16, 2);
    light.position.set(0, top - 0.2, lz);
    g.add(light);
    lights.push(light);

    group.add(g);
    colliders.push({ x, z, r: 0.22 });
  });

  function setNight(night) {
    for (const l of lights) l.intensity = night ? NIGHT_INTENSITY : 0;
    glass.emissiveIntensity = night ? 3 : 0;
  }
  setNight(false);
  return { group, colliders, setNight };
}

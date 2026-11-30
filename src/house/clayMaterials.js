import * as THREE from 'three';

/** Plain grey materials (?clay) with the same slots as the PBR set. */
let cache = null;

export function getHouseMaterials() {
  if (cache) return cache;
  const clay = (hex) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.92, metalness: 0 });
  const wood = clay(0x9a9a9a);
  const roof = new THREE.MeshStandardMaterial({ color: 0x8c8c8c, roughness: 0.95, metalness: 0, side: THREE.DoubleSide });
  cache = {
    roof: [roof, roof, roof, roof, roof, roof],
    wood,
    panel: clay(0xa6a6a6),
    wall: clay(0xa6a6a6),
    gable: clay(0xa6a6a6),
    floor: wood,
    post: wood,
    beam: wood,
    plank: wood,
    stair: wood,
    stone: clay(0x5e5e5e),
    frame: wood,
    door: wood,
    // dark interior so openings read as holes
    interior: new THREE.MeshStandardMaterial({ color: 0x15110e, roughness: 1, metalness: 0, side: THREE.BackSide }),
  };
  cache.gableFor = () => cache.gable;
  return cache;
}

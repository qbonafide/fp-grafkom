import * as THREE from 'three';
import { pbrParams } from '../textures/pbr.js';
import { buildPanelAtlas, buildBandAtlas, buildGableTexture } from '../textures/passura.js';
import { buildWood, buildRoofShingles, buildRoofUnderside, buildRoofRim, buildStone } from '../textures/naturals.js';
import { applyWeathering } from './weathering.js';

/**
 * Shared PBR materials. Textures are generated once and reused by all houses.
 * Geometry UVs are in meters, so repeat = 1 / tile size.
 */
let cache = null;

function setRepeat(set, rx, ry) {
  for (const t of [set.map, set.normalMap, set.ormMap]) t.repeat.set(rx, ry);
}
function setChannel(set, ch) {
  for (const t of [set.map, set.normalMap, set.ormMap]) t.channel = ch;
}

export function getPBRMaterials() {
  if (cache) return cache;
  const std = (o) => new THREE.MeshStandardMaterial(o);

  const woodSet = buildWood({ seed: 3 });
  const woodDarkSet = buildWood({ seed: 8, light: '#5b4231', mid: '#3e2b1f', dark: '#22170f', greyAmount: 0.12 });
  const panelSet = buildPanelAtlas(); // UVs already map to atlas cells
  const bandSet = buildBandAtlas();
  setChannel(bandSet, 1); // bands use uv1
  const roofTopSet = buildRoofShingles();
  setRepeat(roofTopSet, 0.5, 0.5); // 2 m tile
  const roofUnderSet = buildRoofUnderside();
  const roofRimSet = buildRoofRim();
  const stoneSet = buildStone();
  setRepeat(stoneSet, 1 / 0.6, 1 / 0.6);

  const wood = applyWeathering(std({ ...pbrParams(woodSet), vertexColors: true }), {
    endGrain: true,
    dirt: 0.55,
    dirtHeight: 1.1,
    fade: 0.22,
    moss: 0.12,
  });
  const woodDark = applyWeathering(std({ ...pbrParams(woodDarkSet), vertexColors: true }), { endGrain: true, dirt: 0.2, fade: 0.15 });
  const band = applyWeathering(std(pbrParams(bandSet)), { dirt: 0.25, fade: 0.18 });
  const panel = applyWeathering(std(pbrParams(panelSet)), { dirt: 0.2, fade: 0.15 });
  const roofTop = applyWeathering(std({ ...pbrParams(roofTopSet), vertexColors: true }), { dirt: 0, fade: 0.12, moss: 0.35, mossColor: 0x4f5a37 });
  const roofUnder = applyWeathering(std({ ...pbrParams(roofUnderSet), vertexColors: true }), { dirt: 0, fade: 0 });
  const roofRim = std({ ...pbrParams(roofRimSet), vertexColors: true });
  const stone = applyWeathering(std(pbrParams(stoneSet)), { dirt: 0.25, dirtHeight: 0.25, fade: 0.1, moss: 0.55, mossColor: 0x4c5934 });

  const gableCache = new Map();
  cache = {
    wood,
    floor: wood,
    post: wood,
    beam: wood,
    plank: wood,
    stair: wood,
    wall: woodDark,
    door: woodDark,
    frame: band,
    panel,
    gable: panel, // replaced per gable shape via gableFor()
    roof: [roofTop, roofUnder, roofRim, roofRim, roofRim, roofRim],
    stone,
    interior: std({ name: 'interior', color: 0x15110e, roughness: 1, metalness: 0, side: THREE.BackSide }),
    /** Fully carved gable board material, cached per gable shape. */
    gableFor(outline) {
      const q = (v) => (Math.round(v * 4) / 4).toFixed(2);
      const key = outline.filter((_, i) => i % 12 === 0).map(([u, v]) => `${q(u)},${q(v)}`).join(';');
      if (!gableCache.has(key)) {
        const set = buildGableTexture(outline);
        gableCache.set(key, applyWeathering(std(pbrParams(set)), { dirt: 0, fade: 0.12 }));
      }
      return gableCache.get(key);
    },
  };
  return cache;
}

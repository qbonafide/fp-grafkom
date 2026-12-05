import * as THREE from 'three';
import { HOUSES, toWorld } from './plan.js';
import { groundHeight } from './terrain.js';
import { lampPosition } from '../house/parts/interior.js';
import { indoorLight } from '../house/interiorMaterials.js';

/**
 * Runtime side of the interiors: only the nearest house shows its furnished
 * interior (the others keep the cheap dark box), one shared lamp follows it,
 * and doors swing open when the player comes close.
 */
const SHOW_DISTANCE = 12;
const DOOR_DISTANCE = 2.6;
const DOOR_OPEN = 1.85; // radians, inward

// lamp intensity and indoor share of the sky light (exposure differs per preset)
const LIGHT = {
  day: { lamp: 18, indoor: 0.75 },
  night: { lamp: 16, indoor: 1.1 },
};

export function createInteriors({ scene, getHouse }) {
  // a single light that is moved around: the light count (and shaders) never change
  const lamp = new THREE.PointLight(0xffb066, 0, 11, 1.6);
  lamp.name = 'lampuInterior';
  scene.add(lamp);
  let night = false;
  const doorAngle = HOUSES.map(() => 0);

  function update(dt, focus, player) {
    let nearest = -1;
    let best = SHOW_DISTANCE;
    HOUSES.forEach((h, i) => {
      const d = Math.hypot(focus.x - h.x, focus.z - h.z);
      if (d < best) {
        best = d;
        nearest = i;
      }
    });

    HOUSES.forEach((h, i) => {
      const { interior, dark, door, params: P } = getHouse(i)?.userData ?? {};
      if (!interior) return;
      const show = i === nearest;
      interior.visible = show;
      dark.visible = !show;
      const s = P.scale ?? 1;
      const base = groundHeight(h.x, h.z) + 0.02;

      if (show) {
        const [lx, ly, lz] = lampPosition(P);
        const [wx, wz] = toWorld(h, lx * s, lz * s);
        lamp.position.set(wx, base + (ly - 0.12) * s, wz);
      }

      // wardrobe doors (opened with E, see info/inspect.js)
      const w = interior.userData.wardrobe;
      if (w) {
        w.angle += ((w.open ? 1 : 0) - w.angle) * (1 - Math.exp(-7 * dt));
        for (const d of w.doors) d.rotation.y = d.userData.openAngle * w.angle;
      }

      if (!door) return;
      let open = false;
      if (player?.active) {
        const [dx, dz] = toWorld(h, P.stair.side * P.derived.halfWidth * s, P.stair.landingZ * s);
        const upstairs = player.pos.y > base + (P.body.floorY - 0.9) * s;
        const close = Math.hypot(player.pos.x - dx, player.pos.z - dz) < DOOR_DISTANCE;
        open = upstairs && (close || player.room?.house === i);
      }
      doorAngle[i] += ((open ? DOOR_OPEN : 0) - doorAngle[i]) * (1 - Math.exp(-6 * dt));
      door.rotation.y = doorAngle[i];
    });

    const L = night ? LIGHT.night : LIGHT.day;
    lamp.intensity = nearest >= 0 ? L.lamp : 0;
    indoorLight.value = L.indoor;
  }

  return { lamp, update, setNight: (v) => (night = v) };
}

import * as THREE from 'three';
import { groundHeight } from '../village/terrain.js';

const DURATION = 0.9; // seconds per flight
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/**
 * Game-style focus: the camera flies to a selected object and back again.
 * Orbit mode: the camera can circle the object afterwards. Third/first
 * person: the player waits until the focus ends (Esc, a click on empty
 * space, or a movement key).
 */
export function createFocus({ camera, controls, player = null, onFov = () => {} }) {
  let home = null; // camera pose and control limits to return to
  let flight = null;

  const pose = () => ({ position: camera.position.clone(), target: controls.target.clone(), fov: camera.fov });

  function fly(to, onDone = null) {
    flight = { from: pose(), to: { ...to, fov: to.fov ?? camera.fov }, t: 0, onDone };
  }

  function start(to) {
    if (!home) {
      const { enabled, minDistance, maxDistance } = controls;
      home = { pose: pose(), limits: { enabled, minDistance, maxDistance }, player: !!player?.active };
      Object.assign(controls, { enabled: true, minDistance: 0.3, maxDistance: 200 });
    }
    fly(to);
  }

  function restore() {
    if (!home) return;
    Object.assign(controls, home.limits);
    home = null;
    flight = null;
  }

  /** Fly to a named view { position, target, fov }. */
  function toView(v) {
    start({ position: new THREE.Vector3(...v.position), target: new THREE.Vector3(...v.target), fov: v.fov });
  }

  /** Fly so a world-space box fills the view, seen from the current side. */
  function toBox(box) {
    const center = box.getCenter(new THREE.Vector3());
    const r = Math.max(0.15, box.getSize(new THREE.Vector3()).length() / 2);
    const vfov = THREE.MathUtils.degToRad(camera.fov);
    const fit = Math.min(vfov, 2 * Math.atan(Math.tan(vfov / 2) * camera.aspect));
    const dist = THREE.MathUtils.clamp((r / Math.sin(fit / 2)) * 1.05, 1.2, 60);
    const d = new THREE.Vector3().subVectors(camera.position, center);
    const az = Math.atan2(d.x, d.z);
    const el = THREE.MathUtils.clamp(Math.atan2(d.y, Math.hypot(d.x, d.z)), 0.12, 0.75);
    const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    const position = center.clone().addScaledVector(dir, dist);
    position.y = Math.max(position.y, groundHeight(position.x, position.z) + 0.4);
    start({ position, target: center });
  }

  /** Fly back to the pose before the focus, then hand the camera back. */
  function back() {
    if (home && !flight?.onDone) fly(home.pose, restore);
  }

  function update(dt) {
    // walking away ends the focus
    const K = player?.keys;
    if (home?.player && K && (K.f || K.b || K.l || K.r || K.jump)) back();
    if (!flight) return;
    const f = flight;
    f.t = Math.min(1, f.t + dt / DURATION);
    const k = ease(f.t);
    camera.position.lerpVectors(f.from.position, f.to.position, k);
    controls.target.lerpVectors(f.from.target, f.to.target, k);
    if (f.from.fov !== f.to.fov) {
      camera.fov = THREE.MathUtils.lerp(f.from.fov, f.to.fov, k);
      camera.updateProjectionMatrix();
    }
    if (f.t >= 1) {
      flight = null;
      if (f.from.fov !== f.to.fov) onFov();
      f.onDone?.();
    }
  }

  return {
    toView,
    toBox,
    back,
    cancel: restore, // drop the focus at once (camera mode change)
    update,
    get flying() {
      return !!flight;
    },
    /** The player is paused while the camera looks at something. */
    get holdsPlayer() {
      return !!home?.player;
    },
  };
}

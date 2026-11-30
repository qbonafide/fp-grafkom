import * as THREE from 'three';
import { CAMERA } from '../params.js';
import { createCharacter, animateCharacter } from './character.js';
import { groundHeight, FLAT } from '../village/terrain.js';
import { onPaving, PAVE_LIFT } from '../village/street.js';

/**
 * Third-person controller: WASD/arrows to move (relative to the camera),
 * Shift to run, Space to jump (hold to keep jumping). OrbitControls follows
 * the character by shifting the camera with it.
 */
const WALK = 3.2;
const RUN = 6.8;
const JUMP_V = 5.6;
const GRAVITY = 17;
const RADIUS = 0.26; // body radius for collisions
const HEIGHT = 1.7;
const STEP = 0.38; // max step height without jumping
const EYE = 1.45; // camera target height above the feet
const MAX_MOVE = 0.12; // longest move per collision step (thin walls stay solid)
const CAM_PAD = 0.2; // camera distance kept from walls
const CAM_MIN = 0.15; // never reaches the target (the view direction would be lost)

// Orbit limits outdoors and indoors (indoors: closer, and may look up at the roof)
const CAM_OUT = { minDistance: 2.2, maxDistance: 14, maxPolarAngle: Math.PI * 0.49 };
const CAM_IN = { minDistance: 1, maxDistance: 3.6, maxPolarAngle: Math.PI * 0.64 };

const KEYMAP = {
  KeyW: 'f', ArrowUp: 'f',
  KeyS: 'b', ArrowDown: 'b',
  KeyA: 'l', ArrowLeft: 'l',
  KeyD: 'r', ArrowRight: 'r',
  ShiftLeft: 'run', ShiftRight: 'run',
  Space: 'jump',
};

function groundAt(x, z) {
  return groundHeight(x, z) + (onPaving(x, z) ? PAVE_LIFT : 0);
}

function toLocal(b, x, z) {
  const c = Math.cos(b.rot);
  const s = Math.sin(b.rot);
  const dx = x - b.x;
  const dz = z - b.z;
  return [dx * c - dz * s, dx * s + dz * c];
}

/** Floor height of region f at (x, z), or null if outside. */
function floorHeight(f, x, z) {
  const [lx, lz] = toLocal(f, x, z);
  if (Math.abs(lx) > f.hx || Math.abs(lz) > f.hz) return null;
  const t = (lz + f.hz) / (2 * f.hz);
  return f.h0 + (f.h1 - f.h0) * t;
}

/**
 * Where segment p -> q enters box b grown by pad, as a fraction 0..1 (slab
 * test in the box's local space). Returns 1 on a miss or when p is inside b;
 * when p is only inside the padding, the padding is ignored.
 */
function segmentHit(b, p, q, pad) {
  const [px, pz] = toLocal(b, p.x, p.z);
  const [qx, qz] = toLocal(b, q.x, q.z);
  let t0 = -Infinity;
  let t1 = Infinity;
  const slabs = [
    [px, qx - px, -b.hx - pad, b.hx + pad],
    [p.y, q.y - p.y, b.bottom - pad, b.top + pad],
    [pz, qz - pz, -b.hz - pad, b.hz + pad],
  ];
  for (const [o, d, lo, hi] of slabs) {
    if (Math.abs(d) < 1e-9) {
      if (o < lo || o > hi) return 1;
      continue;
    }
    const a = (lo - o) / d;
    const c = (hi - o) / d;
    t0 = Math.max(t0, Math.min(a, c));
    t1 = Math.min(t1, Math.max(a, c));
  }
  if (t0 > t1 || t1 < 0) return 1;
  if (t0 < 0) return pad > 0 ? segmentHit(b, p, q, 0) : 1;
  return Math.min(1, t0);
}

/** Push circle (x, z, r) out of a rotated box. */
function resolveBox(p, b, r) {
  const c = Math.cos(b.rot);
  const s = Math.sin(b.rot);
  const dx = p.x - b.x;
  const dz = p.z - b.z;
  const lx = dx * c - dz * s;
  const lz = dx * s + dz * c;
  const qx = Math.max(-b.hx, Math.min(b.hx, lx));
  const qz = Math.max(-b.hz, Math.min(b.hz, lz));
  let ox = lx - qx;
  let oz = lz - qz;
  let d = Math.hypot(ox, oz);
  if (d >= r) return false;
  if (d < 1e-5) {
    // inside the box: exit through the nearest side
    const px = b.hx - Math.abs(lx);
    const pz = b.hz - Math.abs(lz);
    if (px < pz) {
      ox = Math.sign(lx) || 1;
      oz = 0;
      d = -px;
    } else {
      ox = 0;
      oz = Math.sign(lz) || 1;
      d = -pz;
    }
  } else {
    ox /= d;
    oz /= d;
  }
  const push = r - d;
  const nlx = lx + ox * push;
  const nlz = lz + oz * push;
  p.x = b.x + nlx * c + nlz * s;
  p.z = b.z - nlx * s + nlz * c;
  return true;
}

export class ThirdPerson {
  constructor({ scene, camera, controls, spawn, heading = 0 }) {
    this.scene = scene;
    this.camera = camera;
    this.controls = controls;
    this.character = createCharacter();
    this.character.visible = false;
    scene.add(this.character);
    this.floors = [];
    this.pos = spawn.clone();
    this.pos.y = groundAt(spawn.x, spawn.z);
    this.vel = new THREE.Vector3();
    this.heading = heading;
    this.grounded = true;
    this.boxes = [];
    this.circles = [];
    this.rooms = [];
    this.room = null; // room the player is in, null outdoors
    this.camDist = null; // current camera distance, limited by walls
    this.keys = {};
    this.active = false;
    this.time = 0;
    this.spawn = { pos: spawn.clone(), heading };

    window.addEventListener('keydown', (e) => this.onKey(e, true));
    window.addEventListener('keyup', (e) => this.onKey(e, false));
    window.addEventListener('blur', () => (this.keys = {}));
  }

  setColliders({ boxes = this.boxes, circles = this.circles, floors = this.floors, rooms = this.rooms } = {}) {
    this.rooms = rooms;
    this.boxes = boxes;
    this.circles = circles;
    this.floors = floors;
  }

  /** Highest reachable floor at (x, z) from foot height y; blocked if a step is too high. */
  floorAt(x, z, y) {
    let h = groundAt(x, z);
    let blocked = false;
    for (const f of this.floors) {
      const fh = floorHeight(f, x, z);
      if (fh === null) continue;
      if (fh <= y + STEP) h = Math.max(h, fh);
      else if (fh - y < 1.2) blocked = true;
      // floors far overhead are ignored
    }
    return { h, blocked };
  }

  onKey(e, down) {
    const k = KEYMAP[e.code];
    if (!k || !this.active) return;
    // keep Space/arrows from pressing focused panel buttons
    const el = document.activeElement;
    if (el && el !== document.body && (el.tagName === 'BUTTON' || el.tagName === 'INPUT')) el.blur();
    e.preventDefault();
    this.keys[k] = down;
  }

  enable() {
    this.active = true;
    this.character.visible = true;
    const c = this.controls;
    c.enablePan = false;
    c.autoRotate = false;
    Object.assign(c, this.room ? CAM_IN : CAM_OUT);
    this.camera.fov = 55;
    this.camera.updateProjectionMatrix();
    this.placeCameraBehind();
  }

  disable() {
    this.active = false;
    this.keys = {};
    this.character.visible = false;
    const c = this.controls;
    c.enablePan = true;
    c.minDistance = CAMERA.minDistance;
    c.maxDistance = CAMERA.maxDistance;
    c.maxPolarAngle = CAMERA.maxPolarAngle;
  }

  placeCameraBehind(dist = 6, height = 2.4) {
    const t = this.pos.clone();
    t.y += EYE;
    this.controls.target.copy(t);
    this.camera.position.set(t.x - Math.sin(this.heading) * dist, t.y + height - EYE * 0.3, t.z - Math.cos(this.heading) * dist);
    this.wantDist = null;
    this.camDist = null;
    this.controls.update();
  }

  /** Switch the camera limits when entering or leaving a house. */
  updateRoom() {
    const { x, y, z } = this.pos;
    const inside = (r) => {
      if (y < r.bottom || y > r.top) return false;
      const [lx, lz] = toLocal(r, x, z);
      return Math.abs(lx) < r.hx && Math.abs(lz) < r.hz;
    };
    const room = this.rooms.find(inside) ?? null;
    if (room === this.room) return;
    if (room) {
      this.outdoorDist = this.wantDist;
      this.wantDist = Math.min(this.wantDist ?? 3, 3);
    } else {
      this.wantDist = this.outdoorDist ?? this.wantDist;
    }
    this.room = room;
    Object.assign(this.controls, room ? CAM_IN : CAM_OUT);
  }

  respawn() {
    this.pos.copy(this.spawn.pos);
    this.pos.y = groundAt(this.pos.x, this.pos.z);
    this.vel.set(0, 0, 0);
    this.heading = this.spawn.heading;
    this.room = null;
    Object.assign(this.controls, CAM_OUT);
    this.placeCameraBehind();
  }

  update(dt) {
    if (!this.active) return;
    this.time += dt;
    const K = this.keys;

    // movement relative to the camera, projected on the ground
    const fwd = new THREE.Vector3().subVectors(this.controls.target, this.camera.position);
    fwd.y = 0;
    if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, -1);
    fwd.normalize();
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    const wish = new THREE.Vector3();
    if (K.f) wish.add(fwd);
    if (K.b) wish.sub(fwd);
    if (K.r) wish.add(right);
    if (K.l) wish.sub(right);
    const moving = wish.lengthSq() > 0;
    const speed = K.run ? RUN : WALK;
    if (moving) wish.normalize().multiplyScalar(speed);

    // smooth acceleration (slower in the air)
    const accel = this.grounded ? 14 : 4;
    const a = 1 - Math.exp(-accel * dt);
    this.vel.x += (wish.x - this.vel.x) * a;
    this.vel.z += (wish.z - this.vel.z) * a;

    if (K.jump && this.grounded) {
      this.vel.y = JUMP_V;
      this.grounded = false;
    }
    this.vel.y -= GRAVITY * dt;

    const prev = this.pos.clone();
    // move in small steps, colliding with boxes that overlap the body height
    const moveSteps = Math.max(1, Math.ceil((Math.hypot(this.vel.x, this.vel.z) * dt) / MAX_MOVE));
    const from = new THREE.Vector3();
    const to = new THREE.Vector3();
    for (let i = 0; i < moveSteps; i++) {
      from.copy(this.pos);
      this.pos.x += (this.vel.x * dt) / moveSteps;
      this.pos.z += (this.vel.z * dt) / moveSteps;
      for (const b of this.boxes) {
        if (!b.body || this.pos.y >= b.top || this.pos.y + HEIGHT <= b.bottom) continue;
        resolveBox(this.pos, b, RADIUS);
      }
      // being pushed out of one box must never carry the player across a wall
      to.copy(this.pos);
      from.y = to.y = this.pos.y + HEIGHT / 2;
      if (this.boxes.some((b) => b.cam && b.body && segmentHit(b, from, to, 0) < 1)) {
        this.pos.x = from.x;
        this.pos.z = from.z;
      }
    }
    // tree trunks
    for (const c of this.circles) {
      const dx = this.pos.x - c.x;
      const dz = this.pos.z - c.z;
      const d = Math.hypot(dx, dz);
      const min = c.r + RADIUS;
      if (d < min && d > 1e-5) {
        this.pos.x = c.x + (dx / d) * min;
        this.pos.z = c.z + (dz / d) * min;
      }
    }
    // stay inside the village valley
    this.pos.x = Math.max(FLAT.x0 + 1, Math.min(FLAT.x1 - 1, this.pos.x));
    this.pos.z = Math.max(FLAT.z0 + 1, Math.min(FLAT.z1 - 1, this.pos.z));

    // floors: ground, paving, stairs, landing, terrace; too-high steps push back
    let fl = this.floorAt(this.pos.x, this.pos.z, this.pos.y);
    if (fl.blocked) {
      this.pos.x = prev.x;
      this.pos.z = prev.z;
      fl = this.floorAt(this.pos.x, this.pos.z, this.pos.y);
    }
    const floor = fl.h;
    const wasGrounded = this.grounded;
    this.pos.y += this.vel.y * dt;
    if (this.pos.y <= floor) {
      // land, or step up onto a small step/ramp
      this.pos.y = floor;
      this.vel.y = 0;
      this.grounded = true;
    } else if (wasGrounded && this.vel.y <= 0 && this.pos.y - floor < 0.3) {
      // stick to the floor when walking down stairs
      this.pos.y = floor;
      this.vel.y = 0;
      this.grounded = true;
    } else {
      this.grounded = false;
    }

    this.updateRoom();

    // turn toward the movement direction
    const hv = Math.hypot(this.vel.x, this.vel.z);
    if (hv > 0.3) {
      const target = Math.atan2(this.vel.x, this.vel.z);
      let d = target - this.heading;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.heading += d * (1 - Math.exp(-12 * dt));
    }
    this.character.position.copy(this.pos);
    this.character.rotation.y = this.heading;
    animateCharacter(this.character, dt, hv, !this.grounded, this.time);

    // move the camera along with the character
    // (indoors the target stays below the ceiling, e.g. when jumping on furniture)
    const eyeMax = this.room ? this.room.ceiling - CAM_PAD - 0.05 : Infinity;
    const target = new THREE.Vector3(this.pos.x, Math.min(this.pos.y + EYE, eyeMax), this.pos.z);
    this.camera.position.add(target).sub(this.controls.target);
    this.controls.target.copy(target);
    // restore the player's chosen camera distance
    if (this.wantDist) {
      const dir = new THREE.Vector3().subVectors(this.camera.position, this.controls.target);
      if (dir.lengthSq() > 1e-6) this.camera.position.copy(this.controls.target).addScaledVector(dir.normalize(), this.wantDist);
    }
  }

  /** After controls.update(): keep the camera above ground and out of walls. */
  afterControls(dt) {
    if (!this.active) return;
    const cam = this.camera.position;
    const tgt = this.controls.target;
    this.wantDist = cam.distanceTo(tgt);
    let safe = 1;
    for (const b of this.boxes) if (b.cam) safe = Math.min(safe, segmentHit(b, tgt, cam, CAM_PAD));
    // pull in at once, ease back out
    const allowed = this.wantDist * safe;
    const from = this.camDist ?? allowed;
    this.camDist = Math.max(CAM_MIN, Math.min(allowed, from + (allowed - from) * (1 - Math.exp(-5 * dt))));
    if (this.camDist < this.wantDist - 1e-4) cam.lerpVectors(tgt, cam, this.camDist / this.wantDist);
    // squeezed against a wall: do not render the inside of the character's head
    this.character.visible = this.camDist > 0.6;
    const minY = groundHeight(cam.x, cam.z) + 0.35;
    if (cam.y < minY) cam.y = minY;
  }
}

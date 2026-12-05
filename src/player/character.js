import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/**
 * Player character: Toraja man in traditional dress (striped shirt and knee
 * pants, yellow sash, passapu' headcloth). Origin at the feet, facing +Z.
 * Joints: body > hips > legs/knees + torso > arms/elbows/wrists + neck > head.
 */

// --- Fabric textures ---
function canvasTex(w, h, draw, repeat = [1, 1]) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...repeat);
  t.anisotropy = 4;
  return t;
}

/** Red-orange vertically striped woven fabric. */
function stripedFabric(repeatU) {
  return canvasTex(256, 64, (g, w, h) => {
    g.fillStyle = '#b02a1b';
    g.fillRect(0, 0, w, h);
    const bands = [
      [6, '#e2632b'], [2, '#7a1a10'], [10, '#b02a1b'], [3, '#e9a54a'], [2, '#7a1a10'],
      [8, '#c63a22'], [4, '#e2632b'], [12, '#b02a1b'], [2, '#7a1a10'],
    ];
    let x = 0;
    while (x < w) {
      for (const [bw, col] of bands) {
        g.fillStyle = col;
        g.fillRect(x, 0, bw, h);
        x += bw;
      }
    }
    g.globalAlpha = 0.1;
    for (let y = 0; y < h; y += 2) {
      g.fillStyle = y % 4 ? '#000' : '#fff';
      g.fillRect(0, y, w, 1);
    }
  }, [repeatU, 1]);
}

/** Passapu' headcloth pattern. */
function headclothTex() {
  return canvasTex(128, 64, (g, w, h) => {
    g.fillStyle = '#7d4422';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#43220f';
    g.lineWidth = 2;
    for (let x = -h; x < w; x += 12) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x + h, h);
      g.stroke();
    }
    g.fillStyle = '#d1793a';
    for (let y = 6; y < h; y += 12) for (let x = 6; x < w; x += 12) g.fillRect(x - 1.5, y - 1.5, 3, 3);
  }, [3, 1]);
}

function sashTex() {
  return canvasTex(64, 16, (g, w, h) => {
    g.fillStyle = '#e3b42a';
    g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(160,110,10,0.35)';
    for (let x = 0; x < w; x += 3) g.fillRect(x, 0, 1, h);
    g.fillStyle = '#b8861a';
    g.fillRect(0, 0, w, 1.5);
    g.fillRect(0, h - 1.5, w, 1.5);
  }, [8, 1]);
}

// --- Geometry helpers ---
const mat = (o) => new THREE.MeshStandardMaterial({ metalness: 0, roughness: 0.8, ...o });

function add(parent, geo, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

/** Capsule hanging down from its pivot (limbs). */
function hanging(radius, length, radial = 12) {
  return new THREE.CapsuleGeometry(radius, length, 4, radial).translate(0, -length / 2, 0);
}

/** Lathe from a [y, r] profile. */
function lathe(profile, seg = 24) {
  return new THREE.LatheGeometry(profile.map(([y, r]) => new THREE.Vector2(r, y)), seg);
}

function profileRadius(profile, y) {
  for (let i = 1; i < profile.length; i++) {
    const [y0, r0] = profile[i - 1];
    const [y1, r1] = profile[i];
    if ((y >= y0 && y <= y1) || (y <= y0 && y >= y1)) {
      const t = y1 === y0 ? 0 : (y - y0) / (y1 - y0);
      return r0 + (r1 - r0) * t;
    }
  }
  return profile[profile.length - 1][1];
}

/** Sash band along a tilted plane, snapped onto the shirt surface. */
function sashGeometry({ profile, sx, sz, cy, tilt, width, offset = 0.01 }) {
  const n = 72;
  const pos = [];
  const uv = [];
  const idx = [];
  const P = new THREE.Vector3();
  const rot = new THREE.Matrix4().makeRotationZ(tilt);
  const wdir = new THREE.Vector3(0, 1, 0).applyMatrix4(rot).normalize();
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    P.set(Math.cos(a), 0, Math.sin(a)).applyMatrix4(rot);
    const y = cy + P.y * 0.3;
    const r = profileRadius(profile, y);
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    const k = 1 / Math.hypot(dx / (r * sx), dz / (r * sz));
    P.set(dx * k, y, dz * k);
    const out = new THREE.Vector3(dx / (r * sx * r * sx), 0, dz / (r * sz * r * sz)).normalize();
    const c = P.clone().addScaledVector(out, offset);
    for (const s of [-1, 1]) {
      const v = c.clone().addScaledVector(wdir, (s * width) / 2);
      pos.push(v.x, v.y, v.z);
      uv.push(i / n, (s + 1) / 2);
    }
    if (i > 0) {
      const b = (i - 1) * 2;
      idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Relaxed hand: palm, fingers, thumb. */
function buildHand(parent, M, side) {
  const hand = new THREE.Group();
  parent.add(hand);
  add(hand, new RoundedBoxGeometry(0.066, 0.085, 0.03, 2, 0.012), M.skin, 0, -0.05, 0);
  const fingers = new THREE.Group();
  fingers.position.set(0, -0.09, 0.004);
  fingers.rotation.x = 0.2;
  hand.add(fingers);
  for (let k = 0; k < 4; k++) {
    const len = [0.05, 0.058, 0.055, 0.045][k];
    add(fingers, hanging(0.0085, len, 6), M.skin, -0.024 + k * 0.016, 0, 0);
  }
  const thumb = add(hand, hanging(0.01, 0.04, 6), M.skin, side * -0.034, -0.03, 0.012);
  thumb.rotation.set(0.5, 0, side * 0.6);
  return hand;
}

// --- Character ---
// leg chain (m): hip joint -> knee -> ankle, ankle -> sole
const THIGH = 0.41;
const ANKLE = 0.395;
const SOLE = 0.064;
const HIP_JOINT = 0.04; // leg joint below the hips group

export function createCharacter() {
  const M = {
    skin: mat({ color: 0x8c5b3b, roughness: 0.58 }),
    shirt: mat({ map: stripedFabric(5), roughness: 0.88, side: THREE.DoubleSide }),
    pants: mat({ map: stripedFabric(2), roughness: 0.88, side: THREE.DoubleSide }),
    pocket: mat({ map: stripedFabric(1), roughness: 0.9, color: 0xdddddd }),
    sash: mat({ map: sashTex(), roughness: 0.75, side: THREE.DoubleSide }),
    cloth: mat({ map: headclothTex(), roughness: 0.85, side: THREE.DoubleSide }),
    hair: mat({ color: 0x241b15, roughness: 0.7 }),
    sandal: mat({ color: 0x3a2a1e, roughness: 0.9 }),
    eye: mat({ color: 0x0b0908, roughness: 0.25 }),
    eyeWhite: mat({ color: 0xe8e2d6, roughness: 0.4 }),
    bead: mat({ color: 0x2b201a, roughness: 0.4 }),
    silver: mat({ color: 0xbfc0c2, roughness: 0.35, metalness: 0.8 }),
    lip: mat({ color: 0x5a3326, roughness: 0.6 }),
  };

  const root = new THREE.Group();
  root.name = 'pemain';
  const body = new THREE.Group();
  root.add(body);
  const hips = new THREE.Group();
  hips.position.y = 0.92;
  body.add(hips);

  // pants waist, flattened like the torso so it stays inside the shirt
  const pelvis = add(hips, lathe([[-0.16, 0.0], [-0.16, 0.12], [-0.1, 0.16], [0.04, 0.165], [0.1, 0.16]], 24), M.pants);
  pelvis.scale.set(1.0, 1, 0.72);

  // legs: knee-length pants, bare calves, sandals
  const legs = [];
  for (const side of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(side * 0.092, -HIP_JOINT, 0);
    hips.add(leg);
    add(leg, lathe([[0.04, 0.0], [0.04, 0.085], [-0.15, 0.083], [-0.36, 0.072], [-0.42, 0.07]], 16), M.pants);
    const knee = new THREE.Group();
    knee.position.y = -THIGH;
    leg.add(knee);
    add(knee, lathe([[0.03, 0.07], [-0.11, 0.074], [-0.13, 0.0]], 16), M.pants);
    // knee joint fills the gap between the open pant tubes when the knee bends
    add(knee, new THREE.SphereGeometry(0.072, 16, 12), M.pants);
    add(knee, hanging(0.05, 0.36, 12), M.skin);
    add(knee, new THREE.SphereGeometry(0.042, 10, 8), M.skin, 0, -ANKLE, 0.01);
    // ankle joint keeps the foot flat on the floor when seated
    const ankle = new THREE.Group();
    ankle.position.set(0, -ANKLE, 0.01);
    knee.add(ankle);
    add(ankle, new RoundedBoxGeometry(0.08, 0.05, 0.19, 2, 0.02), M.skin, 0, -0.02, 0.035);
    add(ankle, new RoundedBoxGeometry(0.1, 0.022, 0.24, 1, 0.008), M.sandal, 0, -0.053, 0.035);
    legs.push({ leg, knee, ankle, side });
  }

  // torso
  const torso = new THREE.Group();
  torso.position.y = 0.02;
  hips.add(torso);
  const SHIRT = [
    [-0.17, 0.0], [-0.17, 0.188], [-0.1, 0.186], [0.02, 0.176], [0.14, 0.182], [0.25, 0.192],
    [0.33, 0.188], [0.39, 0.17], [0.44, 0.135], [0.475, 0.09], [0.49, 0.062], [0.49, 0.0],
  ];
  const shirt = add(torso, lathe(SHIRT, 32), M.shirt);
  shirt.scale.set(1.0, 1, 0.74);
  for (const s of [-1, 1]) {
    const pk = add(torso, new RoundedBoxGeometry(0.1, 0.09, 0.012, 1, 0.004), M.pocket, s * 0.095, -0.08, 0.148);
    pk.rotation.x = -0.06;
  }
  // sash: left shoulder -> right hip
  add(torso, sashGeometry({ profile: SHIRT.slice(1, -1), sx: 1.0, sz: 0.74, cy: 0.2, tilt: -0.75, width: 0.08 }), M.sash);
  // bead necklace
  const beads = new THREE.Group();
  torso.add(beads);
  for (let k = 0; k < 22; k++) {
    const a = Math.PI * 0.15 + (k / 21) * Math.PI * 0.7;
    const bx = Math.cos(a) * 0.1;
    const bz = Math.sin(a) * 0.085 + 0.02;
    const by = 0.43 - Math.sin(a) * 0.07;
    add(beads, new THREE.SphereGeometry(0.011, 6, 4), M.bead, bx, by, bz);
  }
  add(beads, new THREE.ConeGeometry(0.018, 0.04, 6).rotateX(Math.PI), M.silver, 0, 0.335, 0.115);

  // head
  const neck = new THREE.Group();
  neck.position.y = 0.5;
  torso.add(neck);
  add(neck, new THREE.CylinderGeometry(0.047, 0.055, 0.1, 12), M.skin, 0, 0.02, 0);
  const head = new THREE.Group();
  head.position.y = 0.07;
  neck.add(head);
  const skull = new THREE.SphereGeometry(0.104, 24, 18);
  skull.scale(0.9, 1.1, 1.0);
  add(head, skull, M.skin, 0, 0.1, 0.008);
  const jaw = new THREE.SphereGeometry(0.07, 16, 12);
  jaw.scale(1.0, 0.82, 0.9);
  add(head, jaw, M.skin, 0, 0.05, 0.014);
  for (const s of [-1, 1]) {
    add(head, new THREE.SphereGeometry(0.014, 10, 8), M.eyeWhite, s * 0.034, 0.108, 0.088);
    add(head, new THREE.SphereGeometry(0.0085, 8, 6), M.eye, s * 0.034, 0.108, 0.099);
    const brow = add(head, new RoundedBoxGeometry(0.03, 0.007, 0.008, 1, 0.003), M.hair, s * 0.035, 0.13, 0.096);
    brow.rotation.z = s * -0.12;
    add(head, new THREE.SphereGeometry(0.022, 8, 6).scale(0.45, 1, 0.75), M.skin, s * 0.094, 0.1, 0.0);
  }
  add(head, new THREE.ConeGeometry(0.015, 0.04, 8).rotateX(Math.PI / 2 + 0.25), M.skin, 0, 0.085, 0.108);
  add(head, new RoundedBoxGeometry(0.035, 0.008, 0.01, 1, 0.003), M.lip, 0, 0.052, 0.096);
  const hair = new THREE.SphereGeometry(0.108, 20, 10, Math.PI * 1.18, Math.PI * 0.64, Math.PI * 0.38, Math.PI * 0.27);
  hair.scale(0.93, 1.06, 1.02);
  add(head, hair, M.hair, 0, 0.105, -0.008);
  // passapu' headcloth
  const wrap = add(head, lathe([[0.142, 0.0], [0.142, 0.106], [0.16, 0.115], [0.182, 0.113], [0.205, 0.116], [0.226, 0.106], [0.23, 0.0]], 28), M.cloth, 0, 0, -0.004);
  wrap.rotation.x = -0.06;
  const crown = add(head, new THREE.SphereGeometry(0.1, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.02, 0.55, 1.05), M.cloth, 0, 0.214, -0.016);
  crown.rotation.x = -0.12;
  const fold = add(head, new THREE.ConeGeometry(0.05, 0.075, 4).scale(1.3, 1, 0.55), M.cloth, 0.015, 0.262, 0.02);
  fold.rotation.set(0.35, 0.3, -0.25);
  for (const [dx, dy, ry] of [[0.07, 0.17, 0.5], [0.085, 0.13, 0.65]]) {
    const tail = add(head, new THREE.PlaneGeometry(0.05, 0.13, 1, 3).translate(0, -0.065, 0), M.cloth, dx, dy, -0.085);
    tail.rotation.set(0.2, ry, 0.15);
  }

  // arms
  const arms = [];
  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(side * 0.212, 0.39, 0);
    torso.add(arm);
    add(arm, hanging(0.045, 0.22, 12), M.skin);
    add(arm, lathe([[0.045, 0.0], [0.04, 0.03], [0.015, 0.05], [-0.07, 0.054], [-0.15, 0.06], [-0.16, 0.0]], 18), M.shirt);
    const elbow = new THREE.Group();
    elbow.position.y = -0.285;
    arm.add(elbow);
    add(elbow, hanging(0.04, 0.2, 12), M.skin);
    const wrist = new THREE.Group();
    wrist.position.y = -0.235;
    elbow.add(wrist);
    add(wrist, new THREE.SphereGeometry(0.036, 12, 8).scale(1, 1.2, 0.85), M.skin, 0, -0.005, 0);
    buildHand(wrist, M, side);
    wrist.rotation.y = side * 1.2; // palm faces the thigh
    arms.push({ arm, elbow, wrist, side });
  }

  root.userData = {
    body, hips, torso, neck, head, legs, arms, phase: 0,
    // arm spring states: [angle, velocity]
    springs: arms.map(() => ({ sx: [0, 0], sz: [0, 0], el: [-0.03, 0] })),
  };
  return root;
}

// --- Procedural animation ---

/** Damped spring (slightly underdamped for natural follow-through). */
function spring(s, target, dt, k = 85, damp = 11) {
  // substeps keep it stable at low frame rates
  const n = Math.max(1, Math.ceil(dt / 0.012));
  const h = dt / n;
  for (let i = 0; i < n; i++) {
    s[1] += ((target - s[0]) * k - s[1] * damp) * h;
    s[0] += s[1] * h;
  }
  return s[0];
}

/**
 * Seated leg angles (feet on the floor at y = 0, hip joint at height hj):
 * two-bone IK puts the ankle at distance d in front of the hip joint, knee up.
 * Returns rotation.x for leg, knee and ankle.
 */
function seatedLeg(hj, d) {
  const toRot = (up) => -(Math.PI / 2 + up); // angle above horizontal -> rotation.x
  const ay = SOLE + 0.004;
  const D = Math.min(Math.hypot(d, hj - ay), THIGH + ANKLE - 1e-3);
  const phi = Math.atan2(ay - hj, d);
  const cosA = (THIGH * THIGH + D * D - ANKLE * ANKLE) / (2 * THIGH * D);
  // high seats: thigh stays almost level and the feet hang
  const thigh = Math.max(-0.12, phi + Math.acos(Math.max(-1, Math.min(1, cosA))));
  const kx = THIGH * Math.cos(thigh);
  const ky = hj + THIGH * Math.sin(thigh);
  const shin = Math.max(-Math.PI / 2, Math.atan2(ay - ky, d - kx));
  return [toRot(thigh), thigh - shin, Math.PI / 2 + shin]; // ankle: sole level with the floor
}

/** Animate legs, arms and body from speed and airborne state. */
export function animateCharacter(ch, dt, speed, airborne, t, seat = null) {
  const u = ch.userData;
  // sitting blends in over ~0.3 s; floor = legs stretched out on a mat
  u.sitW = (u.sitW ?? 0) + ((seat ? 1 : 0) - (u.sitW ?? 0)) * Math.min(1, dt * 7);
  if (seat) u.lastSeat = seat;
  const sw8 = u.sitW;
  const st = u.lastSeat;
  const onFloor = st?.floor;
  // hips rest on the seat (pelvis bottom 0.16 below the hips; soft seats give a little)
  const hipsY = st ? st.h + (onFloor ? 0.14 : 0.16) : 0.92;
  // on a mat the feet stay close (knees up); on furniture a little in front of the knees
  const footD = st && st.h < 0.12 ? 0.36 : THIGH + 0.12;
  const walk = Math.min(1, speed / 3.2); // 0 idle .. 1 walk
  const run = Math.max(0, Math.min(1, (speed - 3.6) / 2.8)); // 0 walk .. 1 run
  u.phase += dt * (3.6 + speed * 1.75);
  const sw = Math.sin(u.phase);
  const lerp = (a, b, f) => a + (b - a) * Math.min(1, f);
  const f = dt * 12;

  const legAmp = airborne ? 0 : 0.38 * walk + 0.32 * run;
  u.legs.forEach(({ leg, knee, ankle }, i) => {
    const s = i === 0 ? sw : -sw;
    const hip = airborne ? -0.5 + i * 0.3 : s * legAmp;
    const kn = airborne ? 0.95 - i * 0.3 : Math.max(0, -Math.cos(u.phase + (i ? Math.PI : 0))) * (legAmp * 1.4 + run * 0.6) + 0.04;
    const [sitHip, sitKnee, sitAnkle] = st ? seatedLeg(hipsY - HIP_JOINT, footD) : [0, 0, 0];
    leg.rotation.x = lerp(leg.rotation.x, hip + (sitHip - hip) * sw8, f);
    knee.rotation.x = lerp(knee.rotation.x, kn + (sitKnee - kn) * sw8, f);
    ankle.rotation.x = lerp(ankle.rotation.x, sitAnkle * sw8, f);
  });

  // arms: straight at the sides, swinging from the shoulder opposite to the legs
  u.arms.forEach(({ arm, elbow, wrist, side }, i) => {
    const sp = u.springs[i];
    const s = i === 0 ? -sw : sw;
    const idle = (1 - walk) * Math.sin(t * 1.3 + i * 1.7) * 0.02;
    let tx = s * (0.3 * walk + 0.35 * run) + idle;
    // slightly away from the body so the hands stay outside the shirt (+z swings outward on the right)
    let tz = side * 0.09;
    if (airborne) {
      tx = -0.35;
      tz = side * 0.35;
    }
    // seated: hands resting on the thighs (or on the mat behind, on the floor)
    if (sw8 > 0.01) {
      tx += ((onFloor ? 0.35 : -0.42) - tx) * sw8;
      tz += (side * (onFloor ? 0.22 : 0.12) - tz) * sw8;
    }
    arm.rotation.x = spring(sp.sx, tx, dt);
    arm.rotation.z = spring(sp.sz, tz, dt);
    elbow.rotation.x = spring(sp.el, -0.03 + ((onFloor ? -0.05 : -0.95) + 0.03) * sw8, dt, 70, 10); // straight elbow when standing
    wrist.rotation.x = lerp(wrist.rotation.x, 0, f * 0.5);
  });

  // body: bob, breathing, lean when running
  const bob = airborne ? 0 : Math.abs(Math.cos(u.phase)) * (0.04 * walk + 0.03 * run);
  const breathe = Math.sin(t * 1.8) * 0.007 * (1 - walk);
  // hips drop onto the seat (0.92 above the feet when standing)
  const sitY = hipsY - 0.92;
  u.body.position.y = lerp(u.body.position.y, bob + breathe + sitY * sw8, f);
  u.torso.rotation.x = lerp(u.torso.rotation.x, 0.04 * walk + 0.16 * run + (onFloor ? -0.12 : 0.05) * sw8, f * 0.5);
  u.torso.rotation.y = lerp(u.torso.rotation.y, sw * 0.08 * walk, f);
  u.hips.rotation.y = lerp(u.hips.rotation.y, -sw * 0.06 * walk, f);
  u.hips.rotation.z = lerp(u.hips.rotation.z, (1 - walk) * Math.sin(t * 0.6) * 0.012, f * 0.3);
  u.neck.rotation.x = lerp(u.neck.rotation.x, -u.torso.rotation.x * 0.7, f * 0.5);
  u.head.rotation.y = lerp(u.head.rotation.y, (1 - walk) * Math.sin(t * 0.37) * 0.15, f * 0.2);
}

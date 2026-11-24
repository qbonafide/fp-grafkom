import * as THREE from 'three';
import { HOUSE, COLORS } from '../params.js';
import { getMaterials, CARVING_KEYS } from '../materials.js';

/** PRNG kecil supaya variasi panel deterministik. */
function picker(seed = 7) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

/**
 * Buat satu panel dinding.
 * @param {object} opts
 */
function makePanel({
  width,
  height,
  thickness = HOUSE.wallThickness,
  material,
  x,
  y,
  z,
  rotationY = 0,
  jitter = 0,
}) {
  const geo = new THREE.BoxGeometry(width, height, thickness);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(x, y, z);
  mesh.rotation.y = rotationY;
  if (jitter) mesh.position.z += jitter;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Susun panel pada rentang horizontal [a, b] dengan tinggi [y0, y1].
 * Panel dibagi otomatis menjadi kolom selebar `maxPanelWidth`.
 */
function panelRow({
  group,
  mats,
  rand,
  from,
  to,
  y0,
  y1,
  fixed,
  axis, // 'z' -> dinding depan/belakang (normal Z), 'x' -> dinding samping
  sign,
  maxPanelWidth = 1.1,
  palette = CARVING_KEYS,
}) {
  const span = to - from;
  const cols = Math.max(1, Math.round(span / maxPanelWidth));
  const colW = span / cols;

  // dinding dibagi 2 baris vertikal supaya panel tidak terlalu jangkung
  const rowH = (y1 - y0) / 2;

  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < cols; c++) {
      const key = palette[Math.floor(rand() * palette.length)];
      const material = mats[`carve_${key}`] || mats.wallPlain;

      const centerH = from + colW * (c + 0.5);
      const centerV = y0 + rowH * (r + 0.5);

      const w = colW - 0.03;
      const h = rowH - 0.03;
      const jitter = (rand() - 0.5) * 0.012;

      if (axis === 'z') {
        const mesh = makePanel({
          width: w,
          height: h,
          material,
          x: centerH,
          y: centerV,
          z: sign * (HOUSE.halfLength) + jitter,
        });
        group.add(mesh);
      } else {
        const mesh = makePanel({
          width: w,
          height: h,
          material,
          x: sign * HOUSE.halfWidth + jitter,
          y: centerV,
          z: centerH,
          rotationY: Math.PI / 2,
        });
        group.add(mesh);
      }
    }
  }
}

/** Kusen kayu di sekeliling bukaan (pintu / jendela). */
function addFrame(group, mats, { w, h, cx, cy, z, rotationY = 0, thick = 0.09, depth = 0.1 }) {
  const bar = (bw, bh, bx, by) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, depth), mats.frame);
    m.position.set(bx, by, z);
    m.rotation.y = rotationY;
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
  };
  // atas & bawah
  bar(w + thick * 2, thick, cx, cy + h / 2 + thick / 2);
  bar(w + thick * 2, thick, cx, cy - h / 2 - thick / 2);
  // kiri & kanan
  bar(thick, h, cx - w / 2 - thick / 2, cy);
  bar(thick, h, cx + w / 2 + thick / 2, cy);
}

export function createWalls() {
  const mats = getMaterials();
  const group = new THREE.Group();
  group.name = 'walls';

  const rand = picker(2024);
  const y0 = HOUSE.floorY;
  const y1 = HOUSE.wallTop;
  const hw = HOUSE.halfWidth;
  const hl = HOUSE.halfLength;

  const { door } = HOUSE;
  const doorHalf = door.width / 2;
  const doorTop = y0 + door.height;

  // ======================= DINDING DEPAN (+Z) =======================
  // Panel kiri dan kanan pintu
  panelRow({
    group, mats, rand,
    from: -hw, to: -doorHalf,
    y0, y1,
    fixed: 0, axis: 'z', sign: 1,
    maxPanelWidth: 1.0,
  });
  panelRow({
    group, mats, rand,
    from: doorHalf, to: hw,
    y0, y1,
    fixed: 0, axis: 'z', sign: 1,
    maxPanelWidth: 1.0,
  });
  // Panel di atas pintu
  panelRow({
    group, mats, rand,
    from: -doorHalf, to: doorHalf,
    y0: doorTop, y1,
    fixed: 0, axis: 'z', sign: 1,
    maxPanelWidth: 1.0,
    palette: ['sunburstRed', 'buffaloRed', 'roosterRed'],
  });

  // Daun pintu
  const doorLeaf = new THREE.Mesh(
    new THREE.BoxGeometry(door.width - 0.06, door.height - 0.06, 0.07),
    mats.door,
  );
  doorLeaf.position.set(door.z, y0 + door.height / 2, hl + 0.02);
  doorLeaf.castShadow = true;
  doorLeaf.receiveShadow = true;
  group.add(doorLeaf);

  // Belahan pintu (Tongkonan: pintu kayu tebal berukir) — garis vertikal
  const seam = new THREE.Mesh(new THREE.BoxGeometry(0.03, door.height - 0.1, 0.08), mats.frame);
  seam.position.set(door.z, y0 + door.height / 2, hl + 0.03);
  group.add(seam);

  addFrame(group, mats, {
    w: door.width,
    h: door.height,
    cx: door.z,
    cy: y0 + door.height / 2,
    z: hl + 0.05,
    thick: 0.11,
    depth: 0.12,
  });

  // ======================= DINDING BELAKANG (-Z) =======================
  panelRow({
    group, mats, rand,
    from: -hw, to: hw,
    y0, y1,
    fixed: 0, axis: 'z', sign: -1,
    maxPanelWidth: 1.1,
  });

  // ======================= DINDING SAMPING (±X) =======================
  const { window: win } = HOUSE;
  const winCount = win.count;
  const usableLen = hl * 2 - 1.2;
  const winCenters = [];
  for (let i = 0; i < winCount; i++) {
    const t = winCount === 1 ? 0.5 : i / (winCount - 1);
    winCenters.push(-usableLen / 2 + t * usableLen);
  }

  for (const sign of [-1, 1]) {
    // Bagi dinding samping menjadi segmen di antara jendela
    const edges = [-hl, ...winCenters.flatMap((c) => [c - win.width / 2, c + win.width / 2]), hl]
      .sort((a, b) => a - b);

    for (let i = 0; i < edges.length; i += 2) {
      const from = edges[i];
      const to = edges[i + 1];
      if (to - from < 0.08) continue;
      panelRow({
        group, mats, rand,
        from, to,
        y0, y1,
        fixed: 0, axis: 'x', sign,
        maxPanelWidth: 1.2,
        palette: ['latticeWood', 'zigzagWood', 'sunburstYellow', 'zigzagWhite', 'latticeWhite'],
      });
    }

    // Jendela: bukaan gelap + kusen
    for (const c of winCenters) {
      const wy = y0 + win.sillOffset + win.height / 2;

      const hole = new THREE.Mesh(
        new THREE.BoxGeometry(win.width, win.height, 0.02),
        mats.windowDark,
      );
      hole.position.set(sign * (hw + 0.02), wy, c);
      hole.rotation.y = Math.PI / 2;
      group.add(hole);

      // kusen
      const frameBar = (bw, bh, offX, offY) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 0.1), mats.frame);
        m.position.set(sign * (hw + 0.05), wy + offY, c + offX);
        m.rotation.y = Math.PI / 2;
        m.castShadow = true;
        group.add(m);
      };
      const ft = 0.08;
      frameBar(win.width + ft * 2, ft, 0, win.height / 2 + ft / 2);
      frameBar(win.width + ft * 2, ft, 0, -win.height / 2 - ft / 2);
      frameBar(ft, win.height, -win.width / 2 - ft / 2, 0);
      frameBar(ft, win.height, win.width / 2 + ft / 2, 0);

      // palang kayu kecil (jeruji)
      for (let k = -1; k <= 1; k++) {
        const barMesh = new THREE.Mesh(new THREE.BoxGeometry(0.03, win.height, 0.03), mats.frame);
        barMesh.position.set(sign * (hw + 0.03), wy, c + k * (win.width / 4));
        group.add(barMesh);
      }
    }
  }

  // ======================= BALOK AMBANG & KEPALA DINDING =======================
  // Balok bawah (sill) dan atas (wall plate) mengelilingi badan rumah.
  const sillH = 0.16;
  const sillY = y0 + sillH / 2;

  for (const sign of [-1, 1]) {
    const b = new THREE.Mesh(
      new THREE.BoxGeometry(hw * 2 + 0.12, sillH, 0.14),
      mats.beam,
    );
    b.position.set(0, sillY, sign * hl);
    b.castShadow = true;
    b.receiveShadow = true;
    group.add(b);
  }
  for (const sign of [-1, 1]) {
    const b = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, sillH, hl * 2 + 0.12),
      mats.beam,
    );
    b.position.set(sign * hw, sillY, 0);
    b.castShadow = true;
    b.receiveShadow = true;
    group.add(b);
  }

  // Wall plate di puncak dinding — menutup celah ke atap
  const plateH = 0.2;
  const plateY = y1 - plateH / 2 + 0.02;
  for (const sign of [-1, 1]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(hw * 2 + 0.2, plateH, 0.2), mats.beam);
    b.position.set(0, plateY, sign * hl);
    b.castShadow = true;
    b.receiveShadow = true;
    group.add(b);
  }
  for (const sign of [-1, 1]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.2, plateH, hl * 2 + 0.2), mats.beam);
    b.position.set(sign * hw, plateY, 0);
    b.castShadow = true;
    b.receiveShadow = true;
    group.add(b);
  }

  // ======================= DINDING TERAS (pagar rendah) =======================
  // Pagar anyaman bambu rendah di tepi teras — terlihat di banyak foto.
  const railH = 0.75;
  const railY = y0 + railH / 2;
  const railZ = HOUSE.porchZ - 0.08;

  const frontRail = new THREE.Mesh(
    new THREE.BoxGeometry(hw * 2 + 0.1, railH, 0.06),
    mats.woven,
  );
  frontRail.position.set(0, railY, railZ);
  frontRail.castShadow = true;
  frontRail.receiveShadow = true;
  group.add(frontRail);

  for (const sign of [-1, 1]) {
    const sideRail = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, railH, HOUSE.porchDepth - 0.1),
      mats.woven,
    );
    sideRail.position.set(sign * (hw + HOUSE.floorMarginX - 0.05), railY, hl + HOUSE.porchDepth / 2);
    sideRail.castShadow = true;
    sideRail.receiveShadow = true;
    group.add(sideRail);
  }

  // tiang pagar
  for (const x of [-hw + 0.2, -hw / 2, hw / 2, hw - 0.2]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, railH + 0.12, 0.09), mats.frame);
    post.position.set(x, y0 + (railH + 0.12) / 2, railZ);
    post.castShadow = true;
    group.add(post);
  }

  // ======================= RUANG DALAM (gelap) =======================
  // Kotak dalam berwarna sangat gelap: memberi kesan interior tanpa perlu
  // memodelkan perabot. Material BackSide -> hanya terlihat dari dalam.
  const innerW = hw * 2 - 0.3;
  const innerH = HOUSE.wallHeight - 0.2;
  const innerL = hl * 2 - 0.3;
  const inner = new THREE.Mesh(
    new THREE.BoxGeometry(innerW, innerH, innerL),
    mats.interiorDark,
  );
  inner.position.set(0, y0 + innerH / 2, 0);
  group.add(inner);

  group.userData.darkness = COLORS.black;
  return group;
}

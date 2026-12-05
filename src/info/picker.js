import * as THREE from 'three';
import { interiorLayout } from '../house/interiorPlan.js';
import { lampPosition } from '../house/parts/interior.js';

/**
 * Click to identify: a ray from the camera finds the first visible surface,
 * then the hit point is classified. Houses are merged into a few meshes, so a
 * point is matched against the bounding boxes of the parts measured before
 * merging (house.userData.partBoxes) or the interior layout; the smallest box
 * that contains the point wins.
 */

const VEGETATION = { bambu: 'bambu', daunBambu: 'bambu', pisang: 'pisang', daunPisang: 'pisang', palem: 'palem', pelepah: 'palem', batangPohon: 'pohon', tajuk: 'pohon' };
const FURNITURE = { shelf: 'rakTanaman', bed: 'kasur', wardrobe: 'lemari', chest: 'laci', bench: 'bangku', stand: 'rakPajang', table: 'meja', stool: 'dingklik', jarA: 'tempayan', jarB: 'tempayan', basket: 'keranjang' };

const box = (x0, x1, y0, y1, z0, z1) => new THREE.Box3(new THREE.Vector3(Math.min(x0, x1), y0, Math.min(z0, z1)), new THREE.Vector3(Math.max(x0, x1), y1, Math.max(z0, z1)));
const around = (x, z, hx, hz, y0, y1) => box(x - hx, x + hx, y0, y1, z - hz, z + hz);

/** Interior objects as boxes in house space (cached per parameter set). */
const interiorCache = new Map();
export function interiorBoxes(P) {
  const key = JSON.stringify([P.body, P.stair, P.openings]);
  if (interiorCache.has(key)) return interiorCache.get(key);
  const L = interiorLayout(P);
  const { halfLength: hl, halfWidth: hw, wallTop } = P.derived;
  const { m, ix, iz, floor: y0, partition: pt } = L;
  const out = [];
  const add = (k, b, seat = null) => out.push({ key: k, box: b, seat });
  // seat: where to sit (house space) and which way to face; h = seat height above the floor
  const { bench: B, stool: S, bed: BD, table: TB } = L.furniture;
  const seats = {
    bench: { x: B.x, z: B.z - 0.04, h: 0.46, heading: Math.PI },
    stool: { x: S.x, z: S.z, h: S.h, heading: Math.atan2(TB.x - S.x, 0) },
    bed: { x: BD.x, z: BD.z - BD.hz + 0.32, h: BD.h, heading: Math.PI, floor: BD.h < 0.32 },
  };

  for (const [name, f] of Object.entries(L.furniture)) {
    let top = y0 + f.h + 0.05;
    let pad = 0.03;
    if (name === 'shelf') top += 0.6; // plants on top
    if (name === 'bed') {
      top += 0.15;
      pad = 0.3; // quilt hangs over the sides
    }
    add(FURNITURE[name], around(f.x, f.z, f.hx + pad, f.hz + pad, y0 - 0.05, top), seats[name] ?? null);
    if (name === 'wardrobe') out[out.length - 1].act = 'lemari';
  }
  // small objects on and around the furniture (positions as in parts/interior.js)
  const { bed, shelf, table: T, stand } = L.furniture;
  const bh = bed.h - 0.05;
  for (const s of [-1, 1]) add('bantal', around(bed.x + s * 0.4, bed.z + bed.hz - 0.26, 0.34, 0.22, y0 + bh, y0 + bh + 0.24));
  const sTop = y0 + shelf.h;
  for (const [px, size] of [[2.25, 1.1], [-2.25, 1.3], [0, 0.6]]) add('potTanaman', around(px, shelf.z, 0.3 * size + 0.1, 0.25, sTop, sTop + 0.65 * size));
  const tTop = y0 + T.h;
  add('mangkuk', around(T.x - 0.12 * m, T.z - 0.3, 0.13, 0.13, tTop, tTop + 0.1));
  add('mangkuk', around(T.x - 0.05 * m, T.z + 0.4, 0.13, 0.13, tTop, tTop + 0.1));
  add('ketel', around(T.x, T.z + 0.02, 0.13, 0.13, tTop, tTop + 0.23));
  add('nampan', around(-0.1 * m, -2.95, 0.28, 0.28, y0, y0 + 0.11));
  add('guciKecil', around(stand.x, stand.z, 0.14, 0.14, y0 + 0.63, y0 + 0.95));

  const rugZ = iz - L.furniture.shelf.hz * 2 - 0.02 - 1.25;
  add('karpet', around(0, rugZ, 1.68, 1.27, y0 - 0.05, y0 + 0.04));
  add('tikar', around(-0.85 * m, 1.35, 0.9, 0.55, y0 - 0.05, y0 + 0.05), { x: -0.85 * m, z: 1.35, h: 0.02, heading: (m * Math.PI) / 2, floor: true });
  add('tikar', around(-0.1 * m, -2.95, 1.2, 0.85, y0 - 0.05, y0 + 0.1), { x: -0.1 * m, z: -2.95 + 0.6, h: 0.02, heading: Math.PI, floor: true });
  const [lx, ly, lz] = lampPosition(P);
  add('lampu', around(lx, lz, 0.18, 0.18, ly - 0.2, wallTop + 0.05));
  add('tirai', around((pt.halfOpening + 0.45) * m, pt.z + 0.13, 0.6, 0.2, wallTop - 2.2, wallTop));
  add('gantungan', around(-ix * m, 3.55, 0.12, 0.42, y0 + 1.6, y0 + 2.45));
  add('sekat', around(0, pt.z, ix, 0.1, y0 - 0.05, wallTop));
  add('rangkaAtap', box(-hw, hw, wallTop - 0.1, 20, -hl, hl));
  add('kamar', box(-hw, hw, y0 - 0.2, wallTop, pt.z, hl));
  add('sali', box(-hw, hw, y0 - 0.2, wallTop, -hl, pt.z));
  interiorCache.set(key, out);
  return out;
}

const volume = (b) => {
  const s = b.getSize(new THREE.Vector3());
  return s.x * s.y * s.z;
};

/** Smallest box containing p (grown by eps), or null. */
function smallest(list, p, eps = 0.06) {
  let best = null;
  let bestV = Infinity;
  const tmp = new THREE.Box3();
  for (const it of list) {
    if (!tmp.copy(it.box).expandByScalar(eps).containsPoint(p)) continue;
    const v = volume(it.box);
    if (v < bestV) {
      bestV = v;
      best = it;
    }
  }
  return best;
}

/** Union of all boxes with this key. */
function unionOf(list, key) {
  const u = new THREE.Box3();
  for (const it of list) if (it.key === key) u.union(it.box);
  return u.isEmpty() ? null : u;
}

function visibleChain(o) {
  for (let p = o; p; p = p.parent) if (!p.visible) return false;
  return true;
}

export function createPicker({ camera, dom, getTargets, getMainHouse, getSpots = () => [], onPick }) {
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();

  // gold outline around the selection, drawn on top of everything
  const outline = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)),
    new THREE.LineBasicMaterial({ color: 0xf2c14e, depthTest: false, transparent: true, opacity: 0.95 }),
  );
  outline.matrixAutoUpdate = false;
  outline.renderOrder = 999;
  outline.frustumCulled = false;
  outline.visible = false;

  /** Show the outline around a box given in the space of `frame` (or world). */
  function highlight(b, frame = null) {
    if (!b) {
      outline.visible = false;
      return;
    }
    const c = b.getCenter(new THREE.Vector3());
    const s = b.getSize(new THREE.Vector3()).max(new THREE.Vector3(0.05, 0.05, 0.05));
    outline.matrix.compose(c, new THREE.Quaternion(), s);
    if (frame) outline.matrix.premultiply(frame.matrixWorld);
    outline.visible = true;
  }

  function classify(hit) {
    const o = hit.object;
    // objects that carry their own info key (lamps, character)
    for (let p = o; p; p = p.parent) {
      if (p.userData.info) return { key: p.userData.info, box: new THREE.Box3().setFromObject(p), obj: p };
    }
    if (o.isInstancedMesh && VEGETATION[o.name]) {
      const mtx = new THREE.Matrix4();
      o.getMatrixAt(hit.instanceId, mtx);
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const b = o.geometry.boundingBox.clone().applyMatrix4(mtx).applyMatrix4(o.matrixWorld);
      return { key: VEGETATION[o.name], box: b, obj: o.name + ':' + hit.instanceId };
    }
    let house = null;
    let inside = false;
    for (let p = o; p; p = p.parent) {
      if (p.name === 'isiRumah' || p.name === 'interior') inside = true;
      if (p.name === 'pintuLemari') o.userData.lemari = true;
      if (p.userData.partBoxes) {
        house = p;
        break;
      }
    }
    if (house) {
      const local = house.worldToLocal(hit.point.clone());
      const P = house.userData.params;
      const list = inside ? interiorBoxes(P) : house.userData.partBoxes;
      const found = ((o.userData.lemari && list.find((b) => b.key === 'lemari')) || smallest(list, local)) ?? (inside ? null : { key: 'tongkonan', box: new THREE.Box3().setFromObject(house).applyMatrix4(house.matrixWorld.clone().invert()) });
      if (!found) return null;
      const extra = found.key === 'tanduk' ? `Rumah ini memasang ${P.horns.pairs} pasang tanduk.` : null;
      return { key: found.key, box: found.box, frame: house, extra, seat: found.seat ?? null, act: found.act ?? null, house };
    }
    if (o.name === 'kayuBakar') {
      const s = smallest(getSpots(), hit.point, 0.15);
      if (s) return s;
    }
    for (let p = o; p; p = p.parent) if (p.name === 'jalan') return { key: 'jalan', box: null };
    return null;
  }

  function pickAt(clientX, clientY) {
    const r = dom.getBoundingClientRect();
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObjects(getTargets(), true).filter((h) => visibleChain(h.object));
    const res = hits.length ? classify(hits[0]) : null;
    highlight(res?.box, res?.frame);
    onPick(res);
  }

  // a click is a press and release without dragging (dragging turns the camera)
  let down = null;
  dom.addEventListener('pointerdown', (e) => {
    if (e.button === 0) down = { x: e.clientX, y: e.clientY };
  });
  dom.addEventListener('pointerup', (e) => {
    if (e.button !== 0 || !down) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    down = null;
    if (moved < 6) pickAt(e.clientX, e.clientY);
  });

  /** Select a component of the main house by key (from the panel). */
  function select(key) {
    const house = getMainHouse();
    if (!house) return;
    const P = house.userData.params;
    const b = unionOf(house.userData.partBoxes, key) ?? unionOf(interiorBoxes(P), key);
    highlight(b, house);
    const extra = key === 'tanduk' ? `Rumah ini memasang ${P.horns.pairs} pasang tanduk.` : null;
    onPick({ key, box: b, frame: house, extra });
  }

  /** What the screen center looks at, if within maxDist (first person F key). */
  function probe(maxDist) {
    ray.setFromCamera(ndc.set(0, 0), camera);
    ray.far = maxDist;
    const hits = ray.intersectObjects(getTargets(), true).filter((h) => visibleChain(h.object));
    ray.far = Infinity;
    return hits.length ? classify(hits[0]) : null;
  }

  return { outline, select, highlight, probe, clear: () => highlight(null) };
}

/** Bounding boxes of the named parts, in house space. Call before merging. */
export function measureParts(root) {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert();
  const out = [];
  const add = (key, obj) => {
    if (!obj) return;
    const b = new THREE.Box3().setFromObject(obj).applyMatrix4(inv);
    if (!b.isEmpty()) out.push({ key, box: b });
  };
  root.traverse((o) => {
    if (o.isGroup && /^wall_/.test(o.name)) add('passura', o);
    else if (o.name === 'gableFront' || o.name === 'gableBack') add('mukaAtap', o);
    else if (o.name === 'roofShell') add('atap', o);
    else if (o.name === 'frontOrnaments') add('kabongo', o);
    else if (o.name === 'horns') add('tanduk', o);
    else if (/^tulakSomba_/.test(o.name)) add('tulakSomba', o);
    else if (o.name === 'stair') add('tangga', o);
    else if (o.name === 'substructure') add('kolong', o);
    else if (o.name === 'doorPivot') add('pintu', o);
  });
  return out;
}

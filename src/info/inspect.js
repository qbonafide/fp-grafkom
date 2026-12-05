import * as THREE from 'three';
import { interiorBoxes } from './picker.js';
import { interiorLayout } from '../house/interiorPlan.js';

const interiorFloor = (house) => interiorLayout(house.userData.params).floor;
import { INFO } from './infoData.js';

/**
 * Walk up to an object and press F: while the player walks around (third or
 * first person), the nearest object in front of them is offered with a small
 * prompt; F opens its information card, F or Esc closes it again.
 *
 * Candidates: house parts and furniture (boxes in house space), street lamps,
 * clay jars and firewood (world boxes) and trees (trunk circles).
 */

const REACH = 2.0; // meters from the body to the object's surface
const ROOMS = new Set(['sali', 'kamar', 'rangkaAtap']); // regions, not objects

const _p = new THREE.Vector3();
const _q = new THREE.Vector3();
const _d = new THREE.Vector3();
const _inv = new THREE.Quaternion();
const _s = new THREE.Vector3();

/**
 * How well a box suits as the target: distance to its surface, plus a penalty
 * for being off to the side and a small one for size (a door beats the wall
 * it sits in). Infinity if out of reach.
 */
function score(box, p, dir, scale, look3d = false) {
  box.clampPoint(p, _q);
  _d.subVectors(_q, p);
  const dist = _d.length() * scale;
  if (dist > REACH) return Infinity;
  if (!look3d) _d.y = 0;
  const h = _d.length();
  let facing = 1;
  if (h * scale > 0.35) {
    facing = _d.divideScalar(h).dot(dir);
    if (facing < (look3d ? 0.6 : 0.3)) return Infinity; // behind or beside
  }
  // first person: what the crosshair points at matters most
  if (look3d) return dist * 0.6 + (1 - facing) * 6 + 0.05 * Math.log(Math.max(1e-3, box.getSize(_s).x * _s.y * _s.z) * scale ** 3);
  const s = box.getSize(_s);
  const vol = Math.max(1e-3, s.x * s.y * s.z) * scale ** 3;
  return dist + (1 - facing) * 1.4 + 0.12 * Math.log(vol);
}

export function createInspector({ player, camera, picker, getHouses, getSpots, getLamps, getTrees, showInfo }) {
  const prompt = document.getElementById('inspect-prompt');
  const promptName = prompt?.querySelector('.name');
  const promptInfo = prompt?.querySelector('.p-info');
  const promptSit = prompt?.querySelector('.p-sit');
  const promptSitLabel = prompt?.querySelector('.p-sit .label');
  const card = document.getElementById('inspect-card');

  let current = null; // candidate under the prompt
  let open = null; // candidate whose card is shown
  let enabled = false;

  function candidates() {
    const out = [];
    const look3d = player.view === 'first';
    const body = _p.copy(player.pos);
    body.y += 1.1;
    if (look3d) body.copy(camera.position);
    const dir = new THREE.Vector3();
    camera.getWorldDirection(dir);
    if (!look3d) dir.y = 0;
    if (dir.lengthSq() < 1e-6) dir.set(Math.sin(player.heading), 0, Math.cos(player.heading));
    dir.normalize();

    // houses: furniture when inside, outer parts when outside
    const houses = getHouses();
    const roomHouse = player.room ? houses[player.room.house] : null;
    for (const house of roomHouse ? [roomHouse] : houses) {
      if (!house?.userData.partBoxes) continue;
      house.updateWorldMatrix(true, false);
      const pos = house.getWorldPosition(new THREE.Vector3());
      if (!roomHouse && pos.distanceTo(player.pos) > 18) continue;
      const scale = house.getWorldScale(new THREE.Vector3()).x;
      const lp = house.worldToLocal(body.clone());
      const ld = dir.clone().applyQuaternion(house.getWorldQuaternion(_inv).invert());
      const list = roomHouse ? interiorBoxes(house.userData.params).filter((b) => !ROOMS.has(b.key)) : house.userData.partBoxes;
      for (const it of list) {
        const sc = score(it.box, lp, ld, scale, look3d);
        if (sc < Infinity) out.push({ key: it.key, box: it.box, frame: house, sc, house, seat: it.seat, act: it.act, extra: it.key === 'tanduk' ? `Rumah ini memasang ${house.userData.params.horns.pairs} pasang tanduk.` : null });
      }
    }
    if (roomHouse) return out;

    for (const it of getSpots()) {
      const sc = score(it.box, body, dir, 1, look3d);
      if (sc < Infinity) out.push({ key: it.key, box: it.box, frame: null, sc });
    }
    for (const g of getLamps()) {
      const b = new THREE.Box3().setFromObject(g);
      const sc = score(b, body, dir, 1, look3d);
      if (sc < Infinity) out.push({ key: g.userData.info, box: b, frame: null, sc, obj: g });
    }
    for (const t of getTrees()) {
      if (!t.kind) continue;
      const r = Math.max(t.r, 0.25);
      const y = player.pos.y;
      const b = new THREE.Box3(new THREE.Vector3(t.x - r, y - 0.5, t.z - r), new THREE.Vector3(t.x + r, y + 3, t.z + r));
      const sc = score(b, body, dir, 1);
      // trunks only: the outline would be a meaningless box around a crown
      if (sc < Infinity) out.push({ key: t.kind, box: null, frame: null, sc: sc + 0.3, reach: b, obj: t });
    }
    return out;
  }

  const same = (a, b) => !!a && !!b && a.key === b.key && (a.obj || b.obj ? a.obj === b.obj : a.box === b.box && a.frame === b.frame);

  function setPrompt(c) {
    if (!prompt) return;
    const seated = !!player.seat;
    const info = !!c && !same(c, open) && !seated;
    const act = seated || !!c?.sitC;
    prompt.hidden = !info && !act;
    promptInfo.hidden = !info;
    promptSit.hidden = !act;
    if (info) promptName.textContent = INFO[c.key]?.title ?? c.key;
    if (act) promptSitLabel.textContent = seated ? 'Berdiri' : actionLabel(c.sitC);
  }

  const wardrobeOf = (c) => c.house?.userData.interior?.userData.wardrobe;
  function actionLabel(c) {
    if (c.act === 'lemari') return wardrobeOf(c)?.open ? 'Tutup lemari' : 'Buka lemari';
    return 'Duduk';
  }
  /** E on the candidate: sit down, or open / close the wardrobe. */
  function interact(c) {
    if (c.act === 'lemari') {
      const w = wardrobeOf(c);
      if (w) w.open = !w.open;
    } else if (c.seat) sitOn(c);
  }

  /** Sit on the candidate's seat (house space -> world). */
  function sitOn(c) {
    const h = c.house;
    const st = c.seat;
    const y0 = interiorFloor(h);
    const pos = h.localToWorld(new THREE.Vector3(st.x, y0, st.z));
    const fwd = new THREE.Vector3(Math.sin(st.heading), 0, Math.cos(st.heading)).applyQuaternion(h.getWorldQuaternion(new THREE.Quaternion()));
    const scale = h.getWorldScale(new THREE.Vector3()).x;
    closeCard();
    player.sit({ pos, heading: Math.atan2(fwd.x, fwd.z), h: st.h * scale, floor: !!st.floor });
  }

  function openCard(c) {
    open = c;
    const it = INFO[c.key];
    card.querySelector('.group').textContent = it.group;
    card.querySelector('h3').textContent = it.title;
    const local = card.querySelector('.local');
    local.textContent = it.local ?? '';
    local.hidden = !it.local;
    card.querySelector('.text').textContent = it.text;
    const extra = card.querySelector('.extra');
    extra.textContent = c.extra ?? '';
    extra.hidden = !c.extra;
    card.hidden = false;
    picker.highlight(c.box, c.frame);
    showInfo({ key: c.key, extra: c.extra });
    setPrompt(current);
  }

  function closeCard() {
    if (!open) return;
    open = null;
    card.hidden = true;
    picker.clear();
    setPrompt(current);
  }

  /** Is the open object still within reach (a bit more than REACH)? */
  function stillNear(c) {
    const body = _p.copy(player.pos);
    body.y += 1.1;
    const box = c.box ?? c.reach;
    if (!box) return false;
    if (c.frame) {
      const lp = c.frame.worldToLocal(body.clone());
      return box.distanceToPoint(lp) * c.frame.getWorldScale(_s).x < REACH + 1.2;
    }
    return box.distanceToPoint(body) < REACH + 1.2;
  }

  window.addEventListener('keydown', (e) => {
    if (!enabled || e.repeat) return;
    const el = document.activeElement;
    if (el && (el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA')) return;
    if (e.code === 'KeyE') {
      e.preventDefault();
      if (player.seat) player.standUp();
      else if (current?.sitC) interact(current.sitC);
      setPrompt(current);
    } else if (e.code === 'KeyF') {
      e.preventDefault();
      if (open && (!current || same(current, open))) closeCard();
      else if (current) openCard(current);
    } else if (e.code === 'Escape') closeCard();
  });
  card?.querySelector('.close')?.addEventListener('click', closeCard);

  let t = 0;
  function update(dt) {
    const on = !!player?.active;
    if (on !== enabled) {
      enabled = on;
      if (!on) {
        current = null;
        player?.standUp();
        closeCard();
        setPrompt(null);
      }
    }
    if (!enabled) return;
    t += dt;
    if (t < 0.08) return; // ~12 checks per second is plenty
    t = 0;
    let best = null;
    let bestSeat = null;
    const list = candidates();
    // first person: the object under the crosshair wins
    if (player.view === 'first') {
      const hit = picker.probe(REACH + 0.9);
      if (hit && hit.key !== 'jalan' && INFO[hit.key] && !ROOMS.has(hit.key)) list.push({ ...hit, frame: hit.frame ?? null, sc: -Infinity });
    }
    for (const c of list) {
      if (!best || c.sc < best.sc) best = c;
      if ((c.seat || c.act) && (!bestSeat || c.sc < bestSeat.sc)) bestSeat = c;
    }
    // keep the same candidate object across frames (stable prompt and identity)
    current = best && current && same(best, current) ? current : best;
    // a seat nearby can be used even when something smaller is in focus (tray on a mat)
    if (current) current.sitC = current.seat || current.act ? current : bestSeat && bestSeat.sc < Math.max(best.sc, 0) + 1 ? bestSeat : null;
    if (open && !stillNear(open)) closeCard();
    setPrompt(current);
  }

  return { update, close: closeCard };
}

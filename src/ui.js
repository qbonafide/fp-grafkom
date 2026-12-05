import { INFO, COMPONENTS, DETAIL } from './info/infoData.js';

const $ = (id) => document.getElementById(id);

const HINTS = {
  third: '<kbd>W A S D</kbd> jalan · <kbd>Shift</kbd> lari · <kbd>Spasi</kbd> lompat',
  first: '<kbd>W A S D</kbd> jalan · <kbd>Shift</kbd> lari',
  orbit: 'Tahan klik kiri + geser mouse untuk memutar · tahan klik kanan + geser untuk memindah posisi · scroll mouse untuk zoom · klik benda untuk info',
};

/** Wires the side panel and the control dock to the scene. Returns { showInfo }. */
export function setupUI({ controls, environment, renderer, scene, setView, setQuality, quality, setMode, camMode, player, picker, music }) {
  // --- Display ---
  $('ctl-shadow')?.addEventListener('change', (e) => {
    const on = e.target.checked;
    renderer.shadowMap.enabled = on;
    environment.setShadows(on);
    scene.traverse((obj) => {
      if (!obj.isMesh) return;
      for (const m of Array.isArray(obj.material) ? obj.material : [obj.material]) if (m) m.needsUpdate = true;
    });
  });
  $('ctl-rotate')?.addEventListener('change', (e) => {
    controls.autoRotate = e.target.checked;
    controls.autoRotateSpeed = 0.55;
  });

  const musicBox = $('ctl-music');
  if (musicBox && music) {
    musicBox.checked = music.enabled;
    musicBox.addEventListener('change', (e) => music.setEnabled(e.target.checked));
  }

  // --- Sun and time of day ---
  const sunEl = $('ctl-sun');
  const showSun = (deg) => {
    if (sunEl) sunEl.value = String(Math.round(deg));
    $('val-sun').textContent = `${Math.round(deg)}°`;
  };
  sunEl?.addEventListener('input', (e) => {
    const deg = parseFloat(e.target.value);
    showSun(deg);
    environment.setSunAzimuth(deg);
  });
  showSun(environment.azimuth);

  const timeBtns = document.querySelectorAll('[data-time]');
  const markTime = (name) => timeBtns.forEach((b) => b.classList.toggle('active', b.dataset.time === name));
  timeBtns.forEach((b) =>
    b.addEventListener('click', () => {
      environment.setTimeOfDay(b.dataset.time);
      showSun(environment.azimuth);
      markTime(b.dataset.time);
    }),
  );
  markTime(environment.time ?? 'pagi');
  if (environment.studio) document.querySelector('.time-block')?.setAttribute('hidden', '');

  // --- Quality ---
  const qBtns = document.querySelectorAll('[data-quality]');
  const markQ = (lv) => qBtns.forEach((b) => b.classList.toggle('active', b.dataset.quality === lv));
  qBtns.forEach((b) =>
    b.addEventListener('click', () => {
      setQuality?.(b.dataset.quality);
      markQ(b.dataset.quality);
    }),
  );
  markQ(quality?.level ?? 'high');

  // --- Camera mode and views ---
  const viewSel = $('ctl-view');
  const markMode = (m) => {
    document.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('active', b.dataset.mode === m));
    $('crosshair').hidden = m !== 'first';
    $('hint').innerHTML = HINTS[m];
    if (m !== 'orbit' && viewSel) viewSel.value = '';
  };
  camMode.onChange = markMode;
  markMode(camMode.value);
  document.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => setMode?.(b.dataset.mode)));
  if (!player) document.querySelector('.mode-block')?.setAttribute('hidden', '');

  viewSel?.addEventListener('change', () => {
    if (viewSel.value) setView(viewSel.value);
    viewSel.blur(); // arrow keys go back to the scene
  });

  $('btn-reset')?.addEventListener('click', () => {
    if (camMode?.value !== 'orbit') player?.respawn();
    else {
      setView('hero');
      if (viewSel) viewSel.value = 'hero';
    }
  });

  // --- Component list and info card ---
  const list = $('parts');
  COMPONENTS.forEach((c, i) => {
    const it = INFO[c.key];
    const li = document.createElement('li');
    li.innerHTML = `<button type="button" data-info="${c.key}"><span class="no">${String(i + 1).padStart(2, '0')}</span><span class="name"></span><span class="local"></span></button>`;
    li.querySelector('.name').textContent = it.title;
    li.querySelector('.local').textContent = it.local && !it.local.includes(' ') ? it.local : '';
    li.querySelector('button').addEventListener('click', () => {
      picker?.select(c.key, c.view); // the camera flies to the component
      // the longer notes sit under the list: bring the card into view
      $('info').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    list.appendChild(li);
  });

  const card = $('info');
  const emptyCard = card.innerHTML;
  function showInfo(res) {
    const it = res && INFO[res.key];
    list.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.info === res?.key));
    if (!it) {
      card.classList.add('empty');
      card.innerHTML = emptyCard;
      return;
    }
    card.classList.remove('empty');
    card.innerHTML = '<p class="group"></p><h2></h2><p class="local"></p><p class="text"></p><p class="extra"></p>';
    const [group, title, local, text, extra] = card.children;
    group.textContent = it.group;
    title.textContent = it.title;
    local.textContent = it.local ?? '';
    local.hidden = !it.local;
    text.textContent = it.text;
    extra.textContent = res.extra ?? '';
    extra.hidden = !res.extra;
    const notes = DETAIL[res.key];
    if (notes) {
      const box = document.createElement('div');
      box.className = 'detail';
      for (const n of notes) {
        const h = document.createElement('h4');
        h.textContent = n.h;
        const p = document.createElement('p');
        p.textContent = n.t;
        box.append(h, p);
      }
      card.appendChild(box);
    }
    // on narrow screens the card sits below the stage
    if (window.matchMedia('(max-width: 900px)').matches) card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  return { showInfo };
}

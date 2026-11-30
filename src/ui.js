const $ = (id) => document.getElementById(id);

/** Wires the control panel to the scene. */
export function setupUI({ controls, environment, renderer, scene, setView, setQuality, quality, setMode, camMode, player }) {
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

  const sunEl = $('ctl-sun');
  const sunVal = $('val-sun');
  const showSun = (deg) => {
    if (sunEl) sunEl.value = String(Math.round(deg));
    if (sunVal) sunVal.textContent = `${Math.round(deg)}°`;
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

  const qBtns = document.querySelectorAll('[data-quality]');
  const markQ = (lv) => qBtns.forEach((b) => b.classList.toggle('active', b.dataset.quality === lv));
  qBtns.forEach((b) =>
    b.addEventListener('click', () => {
      setQuality?.(b.dataset.quality);
      markQ(b.dataset.quality);
    }),
  );
  markQ(quality?.level ?? 'high');

  document.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => setView(b.dataset.view)));
  $('btn-reset')?.addEventListener('click', () => {
    if (camMode?.value === 'third') player?.respawn();
    else setView('hero');
  });

  document.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => setMode?.(b.dataset.mode)));
  document.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('active', b.dataset.mode === camMode?.value));
  if (!player) document.querySelector('.mode-block')?.setAttribute('hidden', '');

  $('panel-toggle')?.addEventListener('click', () => $('panel')?.classList.toggle('collapsed'));
}

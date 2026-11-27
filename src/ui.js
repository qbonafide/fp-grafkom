const $ = (id) => document.getElementById(id);

/**
 * Panel kontrol -> scene: bayangan, rotasi otomatis, arah matahari,
 * preset waktu (pagi/siang/sore), preset kamera, reset kamera.
 */
export function setupUI({ controls, environment, renderer, scene, setView }) {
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

  // preset waktu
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

  // preset kamera
  document.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => setView(b.dataset.view)));
  $('btn-reset')?.addEventListener('click', () => setView('hero'));

  $('panel-toggle')?.addEventListener('click', () => $('panel')?.classList.toggle('collapsed'));
}

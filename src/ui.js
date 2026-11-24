import * as THREE from 'three';
import { setSunAzimuth } from './parts/environment.js';

const $ = (id) => document.getElementById(id);

export function setupUI({ scene, camera, controls, environment, renderer }) {
  const sun = environment.userData.sun;

  const shadowEl = $('ctl-shadow');
  shadowEl?.addEventListener('change', (e) => {
    const on = e.target.checked;
    renderer.shadowMap.enabled = on;
    sun.castShadow = on;
    scene.traverse((obj) => {
      if (obj.isMesh && obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => {
          if (m && 'needsUpdate' in m) m.needsUpdate = true;
        });
      }
    });
  });

  const rotateEl = $('ctl-rotate');
  rotateEl?.addEventListener('change', (e) => {
    controls.autoRotate = e.target.checked;
    controls.autoRotateSpeed = 0.55;
  });

  const sunEl = $('ctl-sun');
  const sunVal = $('val-sun');
  sunEl?.addEventListener('input', (e) => {
    const deg = parseFloat(e.target.value);
    if (sunVal) sunVal.textContent = `${deg.toFixed(0)}°`;
    setSunAzimuth(sun, deg);
  });

  const home = {
    pos: camera.position.clone(),
    target: controls.target.clone(),
  };

  $('btn-reset')?.addEventListener('click', () => {
    camera.position.copy(home.pos);
    controls.target.copy(home.target);
    controls.update();
  });

  const panel = $('panel');
  $('panel-toggle')?.addEventListener('click', () => {
    panel?.classList.toggle('collapsed');
  });

  setSunAzimuth(sun, 45);
  controls.autoRotateSpeed = 0.55;
}

export { THREE };

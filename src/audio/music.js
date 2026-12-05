import musicUrl from '../../reference/djovan-bamboo-wind-serenity-497194.mp3?url';

const VOLUME = 0.35;
const FADE = 1.5; // seconds
const STORE_KEY = 'tongkonan.music';

/**
 * Looping background music. Browsers block autoplay, so playback starts on
 * the first click or key press; setEnabled() turns it on and off (fading).
 */
export function createMusic() {
  const audio = new Audio(musicUrl);
  audio.loop = true;
  audio.preload = 'auto';
  audio.volume = 0;

  let enabled = true;
  try {
    enabled = localStorage.getItem(STORE_KEY) !== 'off';
  } catch {
    // storage blocked: keep the default
  }
  let fadeId = 0;

  function fadeTo(target, then) {
    const id = ++fadeId;
    const from = audio.volume;
    const t0 = performance.now();
    const step = (now) => {
      if (id !== fadeId) return; // a newer fade took over
      const k = Math.min(1, Math.max(0, (now - t0) / (FADE * 1000))); // rAF time can precede t0
      audio.volume = from + (target - from) * k;
      if (k < 1) requestAnimationFrame(step);
      else then?.();
    };
    requestAnimationFrame(step);
  }

  function play() {
    if (!enabled || document.hidden) return;
    audio.play().then(() => fadeTo(VOLUME)).catch(() => {}); // still blocked: wait for a gesture
  }

  // start on the first user gesture
  const unlock = () => {
    play();
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
  };
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);

  // silent while the tab is hidden (no fade: animation frames stop there)
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) return play();
    fadeId++;
    audio.pause();
    audio.volume = 0;
  });

  return {
    get enabled() {
      return enabled;
    },
    get playing() {
      return !audio.paused;
    },
    setEnabled(on) {
      enabled = on;
      try {
        localStorage.setItem(STORE_KEY, on ? 'on' : 'off');
      } catch {
        // not remembered, still works
      }
      if (on) play();
      else fadeTo(0, () => audio.pause());
    },
  };
}

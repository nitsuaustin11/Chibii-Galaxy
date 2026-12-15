// Puts a window at its design size and scales it to fill its box, keeping its shape.
import { on } from './client.js';

export async function mountWindow(box, def, { fit = 'contain' } = {}) {
  const [w, h] = def.size;
  if (getComputedStyle(box).position === 'static') box.style.position = 'relative';
  box.style.overflow = 'hidden';
  const stage = document.createElement('div');
  stage.className = `cg-window cg-window-${def.id}`;
  Object.assign(stage.style, { position: 'absolute', left: '50%', top: '50%', width: `${w}px`, height: `${h}px`, transformOrigin: '50% 50%' });
  box.append(stage);
  const scale = () => {
    // layout size, not on-screen size, so a scaled parent (the studio canvas) isn't counted twice
    const sx = box.clientWidth / w, sy = box.clientHeight / h;
    const s = fit === 'stretch' ? null : Math.min(sx, sy);
    stage.style.transform = s ? `translate(-50%, -50%) scale(${s})` : `translate(-50%, -50%) scale(${sx}, ${sy})`;
  };
  new ResizeObserver(scale).observe(box);
  scale();
  const mod = await def.load();
  mod.mount(stage);

  const offline = document.createElement('div');
  offline.className = 'cg-offline';
  offline.textContent = 'Waiting for the Chibi Galaxy server…';
  on('conn', (ok) => { offline.style.display = ok ? 'none' : ''; });
  stage.append(offline);
  offline.style.display = 'none';
  return stage;
}

/** ?bg=transparent|green|magenta|cream|meadow|dark */
export function applyBg(defaultBg) {
  const bg = new URLSearchParams(location.search).get('bg') || defaultBg;
  document.body.classList.add(`bg-${bg}`);
}

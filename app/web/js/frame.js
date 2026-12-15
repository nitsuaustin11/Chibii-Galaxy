// Puts a window at its design size and scales it to fill its box, keeping its shape.
import { on } from './client.js';
import { ROTATE_MS, STAGGER_MS } from './windows.js';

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
  await mountViews(stage, def);

  const offline = document.createElement('div');
  offline.className = 'cg-offline';
  offline.textContent = 'Waiting for the Chibi Galaxy server…';
  on('conn', (ok) => { offline.style.display = ok ? 'none' : ''; });
  stage.append(offline);
  offline.style.display = 'none';
  return stage;
}

/**
 * Mount every screen of a pane, stacked, and show one at a time. All screens stay live so they
 * are up to date when their turn comes. Rotation follows the clock, so separate browser windows
 * of the same pane stay in step.
 */
async function mountViews(stage, def) {
  const pin = new URLSearchParams(location.search).get('view');
  const views = def.views.filter((v) => !pin || v.id === pin);
  const layers = [];
  for (const v of views.length ? views : def.views) {
    const layer = document.createElement('div');
    layer.className = 'cg-view';
    layer.dataset.view = v.id;
    stage.append(layer);
    (await v.load()).mount(layer);
    layers.push(layer);
  }
  if (layers.length > 1) {
    const dots = document.createElement('div');
    dots.className = 'cg-dots';
    dots.innerHTML = layers.map(() => '<i></i>').join('');
    stage.append(dots);
  }
  let shown = -1;
  const tick = () => {
    const i = Math.floor((Date.now() - (def.turn || 0) * STAGGER_MS) / (def.rotateMs || ROTATE_MS)) % layers.length;
    if (i === shown) return;
    layers.forEach((l, k) => l.classList.toggle('on', k === i));
    stage.querySelectorAll('.cg-dots i').forEach((d, k) => d.classList.toggle('on', k === i));
    shown = i;
  };
  tick();
  setInterval(tick, 250);
}

/** ?bg=transparent|green|magenta|cream|meadow|dark */
export function applyBg(defaultBg) {
  const bg = new URLSearchParams(location.search).get('bg') || defaultBg;
  document.body.classList.add(`bg-${bg}`);
}

// Bars pane, screen 2: room heat, the whole room's likes per minute.
import { on } from '../client.js';
import { icon } from '../icons.js';
import { short } from '../util.js';
import { mountRate } from './rate.js';

const COLORS = ['#cdeaa8', '#ffe08a', '#ffbf8a', '#f7a3bb'];

export function mount(root) {
  const card = mountRate(root, {
    title: 'Room heat', ic: 'heat', unit: 'likes/min', colors: COLORS,
    side: `<div class="side-title">Taps right now</div>
      <div class="ps"><span class="cg-hero num">0</span><span class="unit">/sec</span></div>
      <div class="cta">${icon('like')} Tap the screen to heat up the room!</div>`,
  });
  root.insertAdjacentHTML('beforeend', `<style>
    .rate-panel .side-title { font-size: 18px; font-weight: 600; color: var(--ink-2); }
    .rate-panel .ps { display: flex; align-items: baseline; gap: 6px; margin-top: 8px; }
    .rate-panel .ps .cg-hero { font-size: 46px; -webkit-text-stroke-width: 8px; }
    .rate-panel .ps .unit { font-size: 18px; color: var(--ink-2); }
    .rate-panel .cta { margin-top: auto; font-size: 18px; font-weight: 500; line-height: 1.3; color: var(--ink-2); }
    .rate-panel .cta .cg-icon { width: 22px; height: 22px; }
  </style>`);
  const ps = root.querySelector('.ps .cg-hero');

  on('state', (s) => {
    const r = s.rates;
    if (!r) return;
    card.update({ tier: r.lpmTier, value: r.likesPerMinute, slices: r.likesPerSecond });
    // average over the last 3 finished seconds so it doesn't flicker
    const last = r.likesPerSecond.slice(-3);
    ps.textContent = short(last.reduce((a, b) => a + b, 0) / Math.max(1, last.length));
  });
}

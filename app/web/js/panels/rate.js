// Shared layout for the two "per minute" screens (sprites per minute, likes per minute):
// a header with the current tier, the live number, one tiered bar, and a 30-second sparkline.
// The right-hand column is up to each screen.
import { icon } from '../icons.js';
import { esc, short, easer, replay } from '../util.js';

/**
 * opts: { title, ic, unit, colors: [css per tier], side: html for the right column }
 * returns update({ tier: tierFor() result, value, slices: number[] })
 */
export function mountRate(root, { title, ic, unit, colors, side = '', cls = '' }) {
  root.innerHTML = `
    <div class="cg-panel rate-panel ${cls}">
      <div class="cg-head">${icon(ic)} ${title}<span class="tier-chip"></span></div>
      <div class="cols">
        <div class="left">
          <div class="value"><span class="cg-hero num v">0</span><span class="unit">${unit}</span></div>
          <div class="cg-meter tbar"><i></i></div>
          <div class="ticks"></div>
          <svg class="spark" viewBox="0 0 300 60" preserveAspectRatio="none"><path class="area"/><path class="line"/></svg>
        </div>
        <div class="right">${side}</div>
      </div>
    </div>
    <style>
      .rate-panel .cg-head { padding-top: 18px; }
      .rate-panel .tier-chip { margin-left: auto; font-size: 19px; font-weight: 600; padding: 5px 14px; border-radius: 999px; transition: background .4s; }
      .rate-panel .tier-chip.bump { animation: cg-bump .4s ease-out; }
      .rate-panel .cols { flex: 1; min-height: 0; display: flex; gap: 22px; padding: 4px 24px 20px; }
      .rate-panel .left { flex: 1; min-width: 0; display: flex; flex-direction: column; }
      .rate-panel .value { display: flex; align-items: baseline; gap: 8px; }
      .rate-panel .value .v { font-size: 52px; -webkit-text-stroke-width: 9px; }
      .rate-panel .value .unit { font-size: 20px; font-weight: 500; color: var(--ink-2); }
      .rate-panel .tbar { height: 22px; margin-top: 12px; }
      .rate-panel .tbar > i { transition: background .4s; }
      .rate-panel .ticks { position: relative; height: 22px; margin-top: 5px; font-size: 14px; font-weight: 500; color: var(--ink-3); }
      .rate-panel .ticks span { position: absolute; top: 0; transform: translateX(-50%); white-space: nowrap; transition: color .3s; }
      .rate-panel .ticks span.on { color: var(--ink); font-weight: 600; }
      .rate-panel .spark { flex: 1; min-height: 30px; width: 100%; margin-top: 4px; overflow: visible; }
      .rate-panel .spark .line { fill: none; stroke: var(--ink-2); stroke-width: 2.5; stroke-linejoin: round; vector-effect: non-scaling-stroke; }
      .rate-panel .right { width: 250px; flex: none; border-left: 2px solid var(--line); padding-left: 22px; display: flex; flex-direction: column; }
    </style>`;

  const panel = root.querySelector('.rate-panel');
  const chip = root.querySelector('.tier-chip');
  const vEl = root.querySelector('.v');
  const fill = root.querySelector('.tbar > i');
  const meter = root.querySelector('.tbar');
  const ticks = root.querySelector('.ticks');
  const area = root.querySelector('.area');
  const line = root.querySelector('.line');
  let tiers = null, lastTier = -1;

  const num = easer((v) => { vEl.textContent = short(v); }, 0.08);
  // bar position: tier index + progress inside it, each tier an equal slice
  const bar = easer((pos) => { fill.style.width = `${Math.min(100, (pos / tiers.length) * 100)}%`; }, 0.05);

  return {
    panel,
    update({ tier, value, slices }) {
      if (!tiers) {
        tiers = tier.tiers;
        // boundary marks between tiers, tier names centered in their slice
        meter.insertAdjacentHTML('beforeend', tiers.slice(1).map((_, i) => `<b style="left:${((i + 1) / tiers.length) * 100}%"></b>`).join(''));
        ticks.innerHTML = tiers.map((t, i) => `<span style="left:${((i + 0.5) / tiers.length) * 100}%">${esc(t.name)}</span>`).join('');
      }
      num.set(value);
      bar.set(tier.index + tier.progress);
      const col = colors[tier.index] || colors[0];
      fill.style.background = col;
      chip.style.background = col;
      chip.textContent = tier.name;
      if (tier.index !== lastTier) {
        if (lastTier >= 0) replay(chip);
        lastTier = tier.index;
        [...ticks.children].forEach((s, i) => s.classList.toggle('on', i === tier.index));
      }
      // sparkline of the last 30 seconds (square root so quiet seconds still show)
      const max = Math.max(1, ...slices);
      const pts = slices.map((v, i) => [(i / Math.max(1, slices.length - 1)) * 300, 58 - Math.sqrt(v / max) * 54]);
      const d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join('');
      line.setAttribute('d', d);
      area.setAttribute('d', `${d}L300,60L0,60Z`);
      area.style.fill = col;
      area.style.opacity = '0.45';
    },
  };
}

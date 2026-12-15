// Stream-wide sprite counter with sprites/sec and "+XXX" popups.
import { on } from '../client.js';
import { icon } from '../assets.js';
import { counter, short } from '../util.js';

export function mount(root) {
  root.innerHTML = `
    <div class="cg-panel counter-panel">
      <div class="row">
        <div class="ico">${icon('sprite')}</div>
        <div class="main">
          <div class="label">Community sprites</div>
          <div class="big num">0</div>
        </div>
        <div class="pops"></div>
      </div>
      <div class="stats">
        <span class="cg-chip"><b class="sps num">0</b>/sec</span>
        <span class="cg-chip">+<b class="sess num">0</b> this stream</span>
        <span class="cg-chip"><b class="players num">0</b> keepers</span>
      </div>
    </div>
    <style>
      .counter-panel { padding: 16px 24px; justify-content: center; gap: 10px; }
      .counter-panel .row { display: flex; align-items: center; gap: 16px; position: relative; }
      .counter-panel .ico { font-size: 76px; line-height: 0; animation: cg-wiggle 3s ease-in-out infinite; }
      .counter-panel .label { font-size: 22px; font-weight: 600; color: var(--cg-ink-soft); }
      .counter-panel .big { font-size: 72px; font-weight: 700; line-height: 1; letter-spacing: 1px; }
      .counter-panel .stats { display: flex; gap: 10px; flex-wrap: wrap; }
      .counter-panel .pops { position: absolute; right: 10px; top: 30px; width: 1px; height: 1px; }
      .counter-panel .pop { position: absolute; font-weight: 700; font-size: 30px; color: #fff; -webkit-text-stroke: 5px var(--cg-ink); paint-order: stroke fill; animation: cg-float-up 1.3s ease-out forwards; white-space: nowrap; }
    </style>`;
  const big = counter(root.querySelector('.big'));
  const sess = counter(root.querySelector('.sess'), short);
  const sps = root.querySelector('.sps');
  const players = root.querySelector('.players');
  const pops = root.querySelector('.pops');
  let first = true;
  on('state', (s) => {
    big.set(s.community.totalSprites, first);
    sess.set(s.community.sessionSprites, first);
    first = false;
    sps.textContent = short(s.community.spritesPerSecond);
    players.textContent = short(s.community.players);
  });
  let pending = 0, t = 0;
  on('fx', (f) => {
    if (f.kind !== 'gain') return;
    pending += f.amount;
    if (t) return;
    t = setTimeout(() => {
      const el = document.createElement('div');
      el.className = 'pop';
      el.textContent = `+${short(pending)}`;
      el.style.left = `${-80 - Math.random() * 60}px`;
      pops.append(el);
      setTimeout(() => el.remove(), 1300);
      pending = 0; t = 0;
    }, 350);
  });
}

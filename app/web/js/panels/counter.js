// The collective counter: every viewer's sprites added together, with "+XXX" popups.
import { on } from '../client.js';
import { icon } from '../assets.js';
import { counter, short, replay } from '../util.js';

export function mount(root) {
  root.innerHTML = `
    <div class="cg-panel counter-panel">
      <div class="cg-title sun">${icon('sprite')} Community sprites</div>
      <div class="row">
        <div class="ico">${icon('sprite')}</div>
        <div class="big cg-num">0</div>
        <div class="pops"></div>
      </div>
      <div class="stats">
        <span class="cg-chip">+<b class="sess num">0</b> this stream</span>
        <span class="cg-chip"><b class="players num">0</b> keepers</span>
      </div>
    </div>
    <style>
      .counter-panel { align-items: center; gap: 2px; }
      .counter-panel .cg-title { margin: 10px 0 0; font-size: 22px; padding: 4px 20px 6px; }
      .counter-panel .row { display: flex; align-items: center; justify-content: center; gap: 10px; position: relative; width: 100%; }
      .counter-panel .ico { font-size: 70px; line-height: 0; animation: cg-wiggle 2s ease-in-out infinite; }
      .counter-panel .ico.spin { animation: cg-bump .35s ease-out; }
      .counter-panel .big { font-size: 80px; line-height: 1.1; letter-spacing: 1px; transform-origin: 50% 60%; }
      .counter-panel .stats { display: flex; gap: 8px; }
      .counter-panel .cg-chip { font-size: 17px; padding: 2px 12px; }
      .counter-panel .pops { position: absolute; right: 120px; top: 20px; width: 1px; height: 1px; }
      .counter-panel .pop { position: absolute; font-weight: 700; font-size: 30px; color: #ffe27a; -webkit-text-stroke: 6px var(--cg-ink); paint-order: stroke fill; animation: cg-float-up 1.3s ease-out forwards; white-space: nowrap; }
    </style>`;
  const bigEl = root.querySelector('.big');
  const big = counter(bigEl);
  const sess = counter(root.querySelector('.sess'), short);
  const players = root.querySelector('.players');
  const pops = root.querySelector('.pops');
  const ico = root.querySelector('.ico');
  let first = true, last = 0;
  on('state', (s) => {
    big.set(s.community.totalSprites, first);
    sess.set(s.community.sessionSprites, first);
    if (!first && s.community.totalSprites > last) replay(bigEl);
    last = s.community.totalSprites;
    first = false;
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
      el.style.left = `${-60 - Math.random() * 80}px`;
      pops.append(el);
      replay(ico, 'spin');
      setTimeout(() => el.remove(), 1300);
      pending = 0; t = 0;
    }, 350);
  });
}

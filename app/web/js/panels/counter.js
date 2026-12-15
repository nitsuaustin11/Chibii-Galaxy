// Total sprites: every viewer's sprites added together. The number counts up as sprites land,
// and the line on the right says who just added some, so taps visibly turn into this number.
import { on } from '../client.js';
import { icon } from '../icons.js';
import { counter, esc, short, replay } from '../util.js';

const QUIET_MS = 20_000;

export function mount(root) {
  root.innerHTML = `
    <div class="cg-panel counter-panel">
      <div class="main">
        <div class="ico">${icon('sprite')}</div>
        <div>
          <div class="big cg-hero num">0</div>
          <div class="lbl">sprites collected by everyone</div>
        </div>
      </div>
      <div class="side">
        <div><b class="sess num">+0</b> <span class="muted">this stream</span></div>
        <div><b class="players num">0</b> <span class="muted">keepers</span></div>
        <div class="who"></div>
      </div>
    </div>
    <style>
      .counter-panel { flex-direction: row; align-items: center; padding: 0 30px 0 26px; gap: 20px; }
      .counter-panel .main { flex: 1; min-width: 0; display: flex; align-items: center; gap: 18px; }
      .counter-panel .ico .cg-icon { width: 78px; height: 78px; }
      .counter-panel .ico.bump { animation: cg-bump .32s ease-out; }
      .counter-panel .big { font-size: 74px; -webkit-text-stroke-width: 10px; }
      .counter-panel .lbl { font-size: 20px; font-weight: 500; color: var(--ink-2); margin-top: 8px; transition: color .3s; }
      .counter-panel .lbl.nudge { color: var(--ink); font-weight: 600; }
      .counter-panel .side { width: 250px; flex: none; display: grid; gap: 6px; font-size: 21px; padding-left: 22px; border-left: 2px solid var(--line); }
      .counter-panel .side b { font-weight: 600; }
      .counter-panel .who { height: 34px; margin-top: 2px; }
      .counter-panel .who .cg-chip { max-width: 100%; font-size: 17px; animation: cg-rise .3s ease-out; }
      .counter-panel .who .cg-chip b { overflow: hidden; text-overflow: ellipsis; font-weight: 600; }
      .counter-panel .who .amt { color: #c98714; font-weight: 700; }
    </style>`;
  const bigEl = root.querySelector('.big');
  const big = counter(bigEl);
  const sess = counter(root.querySelector('.sess'), (n) => `+${short(n)}`);
  const players = root.querySelector('.players');
  const ico = root.querySelector('.ico');
  const lbl = root.querySelector('.lbl');
  const who = root.querySelector('.who');
  let first = true, lastGain = 0;

  on('state', (s) => {
    big.set(s.community.totalSprites, first);
    sess.set(s.community.sessionSprites, first);
    players.textContent = short(s.community.players);
    first = false;
  });

  // latest contributor, batched so a flood of taps reads as one line
  let pend = null, timer = 0;
  on('fx', (f) => {
    if (f.kind !== 'gain' || !f.user) return;
    lastGain = Date.now();
    if (pend && pend.id === f.user.id) pend.amount += f.amount;
    else pend = { id: f.user.id, name: f.user.nickname, amount: f.amount };
    if (timer) return;
    timer = setTimeout(() => {
      who.innerHTML = `<span class="cg-chip"><b>${esc(pend.name)}</b><span class="amt">+${short(pend.amount)}</span>${icon('sprite')}</span>`;
      replay(ico);
      pend = null; timer = 0;
    }, 400);
  });

  // when nobody has tapped for a while, the label becomes the call to action
  setInterval(() => {
    const quiet = Date.now() - lastGain > QUIET_MS;
    lbl.classList.toggle('nudge', quiet);
    lbl.textContent = quiet ? 'Tap the screen to add sprites!' : 'sprites collected by everyone';
    if (quiet) who.innerHTML = '';
  }, 1000);
}

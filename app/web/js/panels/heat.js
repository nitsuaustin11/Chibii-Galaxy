// Room heat: stream-wide likes per minute and its named stage.
import { on } from '../client.js';
import { icon } from '../assets.js';
import { short } from '../util.js';

export function mount(root) {
  root.innerHTML = `
    <div class="cg-panel heat-panel">
      <div class="top"><span class="name"></span><span class="lpm num"></span></div>
      <div class="meter"><div class="seg"></div><div class="seg"></div><div class="seg"></div><div class="seg"></div></div>
      <div class="cg-muted hint">${icon('like')} Tap tap tap to heat up the room!</div>
    </div>
    <style>
      .heat-panel { padding: 16px 22px; justify-content: center; gap: 10px; }
      .heat-panel .top { display: flex; justify-content: space-between; align-items: baseline; }
      .heat-panel .name { font-size: 34px; font-weight: 700; }
      .heat-panel .lpm { font-size: 22px; font-weight: 600; }
      .heat-panel .meter { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
      .heat-panel .seg { height: 30px; border: 4px solid var(--cg-ink); border-radius: 12px; background: #f1dfb8; transition: background .4s; }
      .heat-panel .seg.on:nth-child(1) { background: #bfe59b; } .heat-panel .seg.on:nth-child(2) { background: #ffe27a; }
      .heat-panel .seg.on:nth-child(3) { background: #ffb37a; } .heat-panel .seg.on:nth-child(4) { background: #f58aa6; animation: cg-wiggle .5s infinite; }
      .heat-panel .hint { font-size: 17px; font-weight: 600; }
    </style>`;
  const name = root.querySelector('.name');
  const lpm = root.querySelector('.lpm');
  const segs = [...root.querySelectorAll('.seg')];
  on('state', (s) => {
    name.textContent = s.community.heat.name;
    lpm.textContent = `${short(s.community.likesPerMinute)} likes/min`;
    segs.forEach((el, i) => el.classList.toggle('on', i <= s.community.heat.index));
  });
}

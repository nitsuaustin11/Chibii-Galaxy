// Bars pane, screen 1: sprites per minute (everyone together), and who is earning the most right now.
import { on } from '../client.js';
import { icon } from '../icons.js';
import { buddyImg } from '../three/portrait.js';
import { esc, short } from '../util.js';
import { mountRate } from './rate.js';

const COLORS = ['#cdeaa8', '#a9dcef', '#ffd66b', '#f7b6c8', '#cfb4f2'];

export function mount(root) {
  const card = mountRate(root, {
    title: 'Sprites per minute', ic: 'sprite', unit: '/min', colors: COLORS,
    side: `<div class="side-title">Top earners now</div><ol class="top"></ol><div class="none hint">Tap the screen to get on here!</div>`,
  });
  root.insertAdjacentHTML('beforeend', `<style>
    .rate-panel .side-title { font-size: 18px; font-weight: 600; color: var(--ink-2); margin-bottom: 6px; }
    .rate-panel .top { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; }
    .rate-panel .top li { display: grid; grid-template-columns: 50px 1fr auto; align-items: center; gap: 8px; height: 56px; animation: cg-rise .35s ease-out; }
    .rate-panel .top .buddy { width: 50px; height: 50px; }
    .rate-panel .top .nm { min-width: 0; font-size: 18px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .rate-panel .top .amt { font-size: 18px; font-weight: 600; color: var(--ink-2); }
    .rate-panel .none { font-size: 17px; margin-top: 10px; }
  </style>`);
  const top = root.querySelector('.top');
  const none = root.querySelector('.none');
  const rows = new Map();

  on('state', (s) => {
    const r = s.rates;
    if (!r) return;
    card.update({ tier: r.spmTier, value: r.spritesPerMinute, slices: r.spritesPerSecond });
    const list = r.topSpm.slice(0, 3);
    none.style.display = list.length ? 'none' : '';
    const keep = new Set(list.map((p) => p.id));
    for (const [id, li] of rows) if (!keep.has(id)) { li.remove(); rows.delete(id); }
    list.forEach((p, i) => {
      let li = rows.get(p.id);
      if (!li) {
        li = document.createElement('li');
        li.innerHTML = `${buddyImg(p.id, 50, 'buddy', p.lv)}<span class="nm">${esc(p.nickname)}</span><span class="amt num"></span>`;
        rows.set(p.id, li);
      }
      if (top.children[i] !== li) top.insertBefore(li, top.children[i] || null);
      li.querySelector('.amt').textContent = short(p.spm);
    });
  });
}

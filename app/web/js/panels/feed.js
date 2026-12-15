import { on } from '../client.js';
import { icon } from '../assets.js';
import { esc } from '../util.js';

const ICON = { gift: 'gift', follow: 'follow', share: 'share', combo: 'combo', milestone: 'upgrade-stone', upgrade: 'upgrade-stone', evolve: 'evolution-stone', power: 'power-rare', stage: 'sprite', info: 'comment', system: 'comment', achievement: 'trophy' };

export function mount(root) {
  root.innerHTML = `
    <div class="cg-panel feed-panel">
      <div class="cg-title sky">What's happening</div>
      <div class="cg-body"><ul class="list"></ul></div>
    </div>
    <style>
      .feed-panel .cg-body { overflow: hidden; -webkit-mask-image: linear-gradient(#000 80%, transparent); mask-image: linear-gradient(#000 80%, transparent); }
      .feed-panel .list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
      .feed-panel li { display: flex; gap: 10px; align-items: flex-start; padding: 8px 12px; background: #fff; border: 3px solid var(--cg-ink); border-radius: 16px; font-size: 18px; line-height: 1.25; animation: cg-pop-in .4s ease-out; box-shadow: 0 3px 0 rgba(90,58,34,.2); }
      .feed-panel li .cg-icon { width: 28px; height: 28px; flex: none; }
      .feed-panel li b { font-weight: 700; }
      .feed-panel li.evolve, .feed-panel li.stage { background: #f3eaff; }
      .feed-panel li.gift { background: #ffeef2; }
      .feed-panel li.achievement { background: #fff6d2; }
    </style>`;
  const list = root.querySelector('.list');
  const seen = new Set();
  const row = (e) => `<li class="${e.kind}">${icon(ICON[e.kind] || 'sprite')}<span>${e.user ? `<b>${esc(e.user.nickname)}</b> ` : ''}${esc(e.text)}</span></li>`;
  on('state', (s) => {
    // add new entries on top, keep the list short
    const fresh = s.feed.filter((e) => !seen.has(`${e.ts}|${e.text}`)).reverse();
    for (const e of fresh) {
      seen.add(`${e.ts}|${e.text}`);
      list.insertAdjacentHTML('afterbegin', row(e));
    }
    while (list.children.length > 14) list.lastElementChild.remove();
    if (seen.size > 500) seen.clear();
  });
  on('fx', (f) => {
    if (f.kind !== 'achievement') return;
    list.insertAdjacentHTML('afterbegin', row({ kind: 'achievement', user: f.user, text: `unlocked "${f.name}" +1 stone` }));
  });
}

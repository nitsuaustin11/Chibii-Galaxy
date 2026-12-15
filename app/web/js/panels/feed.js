import { on } from '../client.js';
import { icon } from '../assets.js';
import { esc } from '../util.js';

const ICON = { gift: 'gift', follow: 'follow', share: 'share', combo: 'combo', milestone: 'upgrade-stone', upgrade: 'upgrade-stone', evolve: 'evolution-stone', power: 'power-rare', stage: 'sprite', info: 'comment', system: 'comment', achievement: 'trophy' };

/** opts.max: how many moments to keep on screen (default 14). */
export function mount(root, opts = {}) {
  root.innerHTML = `
    <div class="cg-panel feed-panel">
      <div class="cg-title sky">Big moments</div>
      <div class="cg-body"><ul class="list"></ul><div class="empty cg-muted">Gifts, follows, shares and evolutions show up here!</div></div>
    </div>
    <style>
      .feed-panel .cg-body { overflow: hidden; -webkit-mask-image: linear-gradient(#000 80%, transparent); mask-image: linear-gradient(#000 80%, transparent); }
      .feed-panel .list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
      .feed-panel li { display: flex; gap: 12px; align-items: center; padding: 12px 14px; background: #fff; border: 3px solid var(--cg-ink); border-radius: 16px; font-size: 20px; line-height: 1.25; animation: cg-pop-in .4s ease-out; box-shadow: 0 3px 0 rgba(90,58,34,.2); }
      .feed-panel li .cg-icon { width: 34px; height: 34px; flex: none; }
      .feed-panel li b { font-weight: 700; }
      .feed-panel .empty { margin: 40px 20px; text-align: center; font-size: 24px; font-weight: 700; }
      .feed-panel li.evolve, .feed-panel li.stage { background: #f3eaff; }
      .feed-panel li.gift { background: #ffeef2; }
      .feed-panel li.achievement { background: #fff6d2; }
    </style>`;
  const list = root.querySelector('.list');
  const empty = root.querySelector('.empty');
  const seen = new Set();
  // only the big moments, so hundreds of taps don't bury everything
  const SHOW = new Set(['gift', 'follow', 'evolve', 'stage', 'share', 'upgrade']);
  const row = (e) => `<li class="${e.kind}">${icon(ICON[e.kind] || 'sprite')}<span>${e.user ? `<b>${esc(e.user.nickname)}</b> ` : ''}${esc(e.text)}</span></li>`;
  on('state', (s) => {
    // add new entries on top, keep the list short
    const fresh = s.feed.filter((e) => SHOW.has(e.kind) && !seen.has(`${e.ts}|${e.text}`)).reverse();
    for (const e of fresh) {
      seen.add(`${e.ts}|${e.text}`);
      list.insertAdjacentHTML('afterbegin', row(e));
      empty.style.display = 'none';
    }
    while (list.children.length > (opts.max || 14)) list.lastElementChild.remove();
    if (seen.size > 500) seen.clear();
  });
}

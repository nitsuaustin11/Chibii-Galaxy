import { on } from '../client.js';
import { icon, buddyUrl } from '../assets.js';
import { esc, short, initial } from '../util.js';

/** A viewer's picture: their chibi buddy when friend art exists, else their TikTok picture, else a letter. */
export const avatar = (u) => buddyUrl(u.id)
  ? `<img class="cg-avatar buddy" src="${buddyUrl(u.id)}" alt="">`
  : u.avatar
  ? `<img class="cg-avatar" src="${esc(u.avatar)}" alt="" referrerpolicy="no-referrer" onerror="this.replaceWith(Object.assign(document.createElement('div'),{className:'cg-avatar',textContent:'${esc(initial(u.nickname))}'}))">`
  : `<div class="cg-avatar">${esc(initial(u.nickname))}</div>`;

/** opts.rows: how many rows to show (default 10). */
export function mount(root, opts = {}) {
  root.innerHTML = `
    <div class="cg-panel lb-panel">
      <div class="cg-title">${icon('trophy')} Top Keepers</div>
      <div class="cg-body"><ol class="list"></ol><div class="empty cg-muted">Tap the screen to join!</div></div>
    </div>
    <style>
      .lb-panel .list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 9px; }
      .lb-panel li { display: flex; align-items: center; gap: 10px; padding: 6px 14px 6px 8px; box-shadow: 0 4px 0 rgba(90,58,34,.2); background: #fff; border: 3px solid var(--cg-ink); border-radius: 18px; }
      .lb-panel li.r1 { background: #fff3c4; } .lb-panel li.r2 { background: #f1f3f6; } .lb-panel li.r3 { background: #fbe3cf; }
      .lb-panel .rank { width: 34px; text-align: center; font-weight: 700; font-size: 22px; flex: none; }
      .lb-panel .rank .cg-icon { width: 32px; height: 32px; }
      .lb-panel .cg-avatar { width: 50px; height: 50px; font-size: 20px; }
      .lb-panel .name { flex: 1; min-width: 0; font-weight: 700; font-size: 22px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .lb-panel .evo { font-size: 14px; color: var(--cg-ink-soft); margin-left: 4px; }
      .lb-panel .pts { font-weight: 700; font-size: 22px; white-space: nowrap; }
      .lb-panel .empty { text-align: center; margin-top: 30px; font-size: 22px; font-weight: 600; }
    </style>`;
  const list = root.querySelector('.list');
  const empty = root.querySelector('.empty');
  let last = '';
  on('state', (s) => {
    const rows = s.leaderboard.slice(0, opts.rows || 10);
    empty.style.display = rows.length ? 'none' : '';
    const html = rows.map((r) => `
      <li class="r${r.rank}">
        <span class="rank">${r.rank <= 3 ? icon(`crown-${r.rank}`) : r.rank}</span>
        ${avatar(r)}
        <span class="name">${esc(r.nickname)}${r.evolutionCount ? `<span class="evo">★${r.evolutionCount}</span>` : ''}</span>
        <span class="pts num">${icon('sprite')} ${short(r.lifetimeSprites)}</span>
      </li>`).join('');
    if (html !== last) { list.innerHTML = html; last = html; }
  });
}

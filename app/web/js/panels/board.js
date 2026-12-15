// Leaderboard on top, big moments underneath, sharing one screen.
import { mount as mountLeaderboard } from './leaderboard.js';
import { mount as mountFeed } from './feed.js';

export function mount(root) {
  root.innerHTML = `<div class="board"><div class="top"></div><div class="bottom"></div></div>
    <style>
      .board { position: absolute; inset: 0; display: grid; grid-template-rows: minmax(0,1fr) minmax(0,1fr); grid-template-columns: minmax(0,1fr); gap: 14px; }
      .board > div > * { min-width: 0; }
      .board > div { position: relative; min-height: 0; }
      .board .lb-panel .cg-title, .board .feed-panel .cg-title { margin: 10px 0 6px; font-size: 24px; padding: 4px 22px 7px; }
      .board .lb-panel .list { gap: 7px; }
      .board .lb-panel li { padding: 4px 14px 4px 8px; }
      .board .lb-panel .cg-avatar { width: 44px; height: 44px; }
      .board .feed-panel li { overflow-wrap: anywhere; }
      .board .feed-panel .empty { margin: 20px; font-size: 21px; }
    </style>`;
  mountLeaderboard(root.querySelector('.top'), { rows: 5 });
  mountFeed(root.querySelector('.bottom'), { max: 4 });
}

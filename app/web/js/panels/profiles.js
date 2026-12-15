// Keeper cards: during its 15-second turn this screen shows 3 random recent viewers, 5 seconds each.
// If someone types #profile, their card is pinned for a moment first.
import { on } from '../client.js';
import { icon, buddyUrl } from '../assets.js';
import { esc, short, initial, replay } from '../util.js';

const SWITCH_MS = 5000;
const TIERS = ['generic', 'common', 'rare', 'epic', 'legendary'];
// shrink long names so the whole name fits the card (about 380px of room)
const nameSize = (name) => Math.max(20, Math.min(46, Math.floor(620 / Math.max(1, [...String(name)].length))));

export function mount(root) {
  root.innerHTML = `<div class="cg-panel pf-panel"><div class="cg-title lilac">${icon('trophy')} Keeper card</div><div class="card"></div></div>
    <style>
      .pf-panel { align-items: center; }
      .pf-panel .card { flex: 1; width: 100%; display: flex; flex-direction: column; align-items: center; justify-content: space-evenly; padding: 4px 22px 26px; gap: 12px; }
      .pf-panel .card.pop { animation: cg-pop-in .45s ease-out; }
      .pf-panel .pic { width: 250px; height: 250px; position: relative; margin-top: 4px; }
      .pf-panel .pic img { width: 100%; height: 100%; object-fit: contain; animation: cg-bob 2.2s ease-in-out infinite; transform-origin: 50% 100%; filter: drop-shadow(0 6px 0 rgba(90,58,34,.2)); }
      .pf-panel .pic .letter { width: 100%; height: 100%; border-radius: 50%; border: 5px solid var(--cg-ink); background: var(--cg-butter); display: grid; place-items: center; font-size: 90px; font-weight: 700; }
      .pf-panel .rank { position: absolute; right: -10px; top: 6px; background: var(--cg-sun); border: 4px solid var(--cg-ink); border-radius: 999px; padding: 2px 14px; font-weight: 700; font-size: 28px; transform: rotate(8deg); }
      .pf-panel .nick { font-size: 46px; line-height: 1.25; padding: 4px 10px; text-align: center; max-width: 100%; white-space: nowrap; -webkit-text-stroke-width: 7px; }
      .pf-panel .sub { font-size: 20px; font-weight: 600; color: var(--cg-ink-soft); }
      .pf-panel .grid { width: 100%; display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
      .pf-panel .stat { background: #fff; border: 4px solid var(--cg-ink); border-radius: 18px; padding: 10px 12px; display: flex; align-items: center; gap: 10px; box-shadow: 0 4px 0 rgba(90,58,34,.2); }
      .pf-panel .stat .cg-icon { width: 50px; height: 50px; flex: none; }
      .pf-panel .stat b { display: block; font-size: 32px; line-height: 1; }
      .pf-panel .stat small { font-size: 15px; font-weight: 600; color: var(--cg-ink-soft); }
      .pf-panel .stat.on { background: #e6f7d9; }
      .pf-panel .cg-bar { width: 100%; height: 40px; }
      .pf-panel .cg-bar span { font-size: 17px; }
      .pf-panel .power { display: flex; gap: 14px; font-weight: 700; font-size: 24px; }
      .pf-panel .empty { flex: 1; display: grid; place-items: center; text-align: center; font-size: 26px; font-weight: 700; color: var(--cg-ink-soft); padding: 30px; }
    </style>`;
  const card = root.querySelector('.card');
  let state = null, current = null, lastSlot = -1, lastHtml = '';

  const pick = () => {
    const now = Date.now();
    const pinned = state.spotlight && state.spotlightHoldUntil > now ? state.spotlight : null;
    if (pinned) return pinned;
    const cards = state.cards || [];
    if (!cards.length) return null;
    // switch on the clock so a new card lands exactly when this screen's turn starts
    const slot = Math.floor(now / SWITCH_MS);
    if (slot === lastSlot && current) return cards.find((c) => c.id === current.id) || current;
    lastSlot = slot;
    const others = cards.filter((c) => c.id !== current?.id);
    return (others.length ? others : cards)[Math.floor(Math.random() * (others.length || cards.length))];
  };

  const render = () => {
    if (!state) return;
    const v = pick();
    if (!v) { card.innerHTML = `<div class="empty">Tap, chat or type <b>#profile</b> to show your keeper card!</div>`; current = null; return; }
    const changed = v.id !== current?.id;
    current = v;
    const pic = buddyUrl(v.id) ? `<img src="${buddyUrl(v.id)}" alt="">` : `<div class="letter">${esc(initial(v.nickname))}</div>`;
    const html = `
      <div class="pic">${pic}<span class="rank">#${v.rank || '?'}</span></div>
      <div class="nick cg-num" style="font-size:${nameSize(v.nickname)}px">${esc(v.nickname)}</div>
      <div class="sub">${v.evolutionCount ? `Evolved ×${v.evolutionCount}` : 'Not evolved yet'} · ${v.achievements} badges${v.following ? ' · follower' : ''}</div>
      <div class="grid">
        <div class="stat">${icon('sprite')}<div><b>${short(v.sprites)}</b><small>sprites</small></div></div>
        <div class="stat">${icon('upgrade-stone')}<div><b>${short(v.upgradeStones)}</b><small>upgrade stones</small></div></div>
        <div class="stat">${icon('like')}<div><b>${v.likeMult}x</b><small>like power</small></div></div>
        <div class="stat ${v.combo > 1 ? 'on' : ''}">${icon('combo')}<div><b>${v.combo}x</b><small>combo</small></div></div>
        <div class="stat">${icon('idle')}<div><b>${v.idleMult}x</b><small>idle</small></div></div>
        <div class="stat ${v.shareActive ? 'on' : ''}">${icon('share')}<div><b>${v.shareMult}x</b><small>share boost</small></div></div>
      </div>
      <div class="cg-bar pink"><i style="width:${(v.evolveProgress * 100).toFixed(1)}%"></i><span>${v.canEvolve ? 'Ready! Type #evolve' : `Evolution ${Math.floor(v.evolveProgress * 100)}%`}</span></div>
      <div class="power">${TIERS.filter((t) => v.power[t]).map((t) => `<span>${icon(`power-${t}`)} ${short(v.power[t])}</span>`).join('') || '<span class="cg-muted">No power stones yet</span>'}</div>`;
    if (html !== lastHtml) { card.innerHTML = html; lastHtml = html; }
    if (changed) replay(card, 'pop');
  };
  on('state', (s) => { state = s; render(); });
  setInterval(render, 500);
}

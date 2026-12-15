// Viewer card: the most recently active viewer, or whoever typed #profile.
import { on } from '../client.js';
import { icon } from '../assets.js';
import { esc, short } from '../util.js';
import { avatar } from './leaderboard.js';

const TIERS = ['generic', 'common', 'rare', 'epic', 'legendary'];

export function mount(root) {
  root.innerHTML = `<div class="cg-panel sp-panel"><div class="inner"></div></div>
    <style>
      .sp-panel { padding: 16px 20px; }
      .sp-panel .head { display: flex; align-items: center; gap: 14px; }
      .sp-panel .cg-avatar { width: 70px; height: 70px; font-size: 32px; }
      .sp-panel .who { flex: 1; min-width: 0; }
      .sp-panel .nick { font-size: 30px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .sp-panel .sub { font-size: 17px; color: var(--cg-ink-soft); font-weight: 600; }
      .sp-panel .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin: 12px 0 10px; }
      .sp-panel .stat { background: #fff; border: 3px solid var(--cg-ink); border-radius: 14px; padding: 4px 8px; text-align: center; }
      .sp-panel .stat b { display: block; font-size: 22px; }
      .sp-panel .stat small { font-size: 13px; color: var(--cg-ink-soft); font-weight: 600; }
      .sp-panel .stat.on { background: #e6f7d9; }
      .sp-panel .power { display: flex; gap: 10px; justify-content: center; font-weight: 700; font-size: 17px; margin-top: 8px; }
      .sp-panel .empty { text-align: center; padding-top: 90px; font-size: 22px; font-weight: 600; color: var(--cg-ink-soft); }
      .sp-panel .inner.pop { animation: cg-pop-in .4s ease-out; }
    </style>`;
  const inner = root.querySelector('.inner');
  let lastId = null;
  on('state', (s) => {
    const v = s.spotlight;
    if (!v) { inner.innerHTML = `<div class="empty">Type <b>#profile</b> to see your chibi stats!</div>`; lastId = null; return; }
    inner.innerHTML = `
      <div class="head">${avatar(v)}
        <div class="who"><div class="nick">${esc(v.nickname)}</div>
        <div class="sub">#${v.rank || '?'} of ${short(v.players)} · ${v.evolutionCount ? `Evolved ×${v.evolutionCount}` : 'Not evolved yet'}${v.following ? ' · 💗' : ''}</div></div>
        <span class="cg-chip">${icon('upgrade-stone')} ${short(v.upgradeStones)}</span>
      </div>
      <div class="grid">
        <div class="stat"><b>${short(v.sprites)}</b><small>${icon('sprite')} sprites</small></div>
        <div class="stat"><b>${v.likeMult}x</b><small>${icon('like')} likes</small></div>
        <div class="stat ${v.combo > 1 ? 'on' : ''}"><b>${v.combo}x</b><small>${icon('combo')} combo</small></div>
        <div class="stat"><b>${v.idleMult}x</b><small>${icon('idle')} idle</small></div>
        <div class="stat ${v.shareActive ? 'on' : ''}"><b>${v.shareMult}x</b><small>${icon('share')} share</small></div>
        <div class="stat"><b>${v.achievements}</b><small>${icon('trophy')} badges</small></div>
      </div>
      <div class="cg-bar pink"><i style="width:${(v.evolveProgress * 100).toFixed(1)}%"></i><span>${v.canEvolve ? 'Ready! #evolve' : `Evolve ${Math.floor(v.evolveProgress * 100)}%`}</span></div>
      <div class="power">${TIERS.filter((t) => v.power[t]).map((t) => `<span>${icon(`power-${t}`)} ${short(v.power[t])}</span>`).join('') || '<span class="cg-muted">No power stones yet</span>'}</div>`;
    if (v.id !== lastId) { inner.classList.remove('pop'); void inner.offsetWidth; inner.classList.add('pop'); lastId = v.id; }
  });
}

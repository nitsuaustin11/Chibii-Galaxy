// Viewers pane, screen 2: a keeper card. During its turn it shows recent viewers, 5 seconds each.
// Typing #profile pins your own card for a moment first.
import { on } from '../client.js';
import { icon } from '../icons.js';
import { buddyImg } from '../three/portrait.js';
import { levelUnlock } from '../three/parts.js';
import { esc, short, replay, spmMeter } from '../util.js';

const SWITCH_MS = 5000;
const TIERS = ['generic', 'common', 'rare', 'epic', 'legendary'];
// shrink long names so the whole name fits (about 380px of room)
const nameSize = (name) => Math.max(22, Math.min(44, Math.floor(600 / Math.max(1, [...String(name)].length))));

export function mount(root) {
  root.innerHTML = `
    <div class="cg-panel pf-panel">
      <div class="cg-head">${icon('star')} Keeper card<span class="meta rank"></span></div>
      <div class="card"></div>
      <div class="foot hint">Type <b>#profile</b> to show your card</div>
    </div>
    <style>
      .pf-panel .card, .pf-panel .body { display: flex; flex-direction: column; align-items: center; gap: 11px; }
      .pf-panel .card { flex: 1; padding: 0 26px; justify-content: center; }
      .pf-panel .body { width: 100%; }
      .pf-panel .card.pop { animation: cg-rise .45s ease-out; }
      .pf-panel .pic { width: 172px; height: 172px; margin-top: 4px; border-radius: 50%; background: radial-gradient(circle at 50% 60%, #fff3d3 0 58%, transparent 59%); display: grid; place-items: center; }
      .pf-panel .pic .buddy { width: 168px; height: 168px; }
      .pf-panel .rate { width: 100%; display: grid; gap: 6px; background: var(--paper-2); border-radius: 22px; padding: 8px 16px 10px; }
      .pf-panel .rate .r1 { display: flex; align-items: baseline; gap: 6px; font-size: 17px; font-weight: 600; color: var(--ink-2); }
      .pf-panel .rate .r1 b { font-size: 26px; color: var(--ink); }
      .pf-panel .rate .r1 .cg-icon { width: 20px; height: 20px; align-self: center; }
      .pf-panel .rate .r1 small { margin-left: auto; font-size: 15px; font-weight: 500; }
      .pf-panel .lvl { width: 100%; display: grid; grid-template-columns: auto 1fr 74px; align-items: center; gap: 12px; background: var(--paper-2); border-radius: 22px; padding: 8px 10px 8px 16px; }
      .pf-panel .lvl .now { font-size: 30px; line-height: 1; }
      .pf-panel .lvl .now small { display: block; font: 600 15px var(--font); color: var(--ink-2); -webkit-text-stroke: 0; letter-spacing: 0; }
      .pf-panel .lvl .mid { min-width: 0; display: flex; flex-direction: column; gap: 6px; font-size: 17px; font-weight: 600; }
      .pf-panel .lvl .mid span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: var(--ink-2); font-weight: 500; }
      .pf-panel .lvl .mid span b { color: var(--ink); font-weight: 600; }
      .pf-panel .lvl .cg-meter { height: 16px; }
      .pf-panel .lvl .cg-meter > i { background: var(--leaf); }
      .pf-panel .lvl .next { position: relative; width: 74px; height: 74px; border-radius: 50%; background: #fff; border: 3px dashed var(--ink-3); display: grid; place-items: center; }
      .pf-panel .lvl .next .buddy { width: 70px; height: 70px; }
      .pf-panel .lvl .next em { position: absolute; bottom: -8px; left: 50%; transform: translateX(-50%); font: 700 13px var(--font); font-style: normal; background: var(--ink); color: #fff; border-radius: 999px; padding: 1px 8px; white-space: nowrap; }
      .pf-panel .nick { line-height: 1.15; text-align: center; max-width: 100%; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-weight: 700; }
      .pf-panel .tags { display: flex; flex-wrap: wrap; justify-content: center; gap: 6px; margin-top: -6px; }
      .pf-panel .total { display: flex; align-items: center; gap: 10px; font-size: 48px; margin-top: 2px; }
      .pf-panel .total .cg-icon { width: 44px; height: 44px; }
      .pf-panel .total small { font: 500 19px var(--font); color: var(--ink-2); -webkit-text-stroke: 0; }
      .pf-panel .evo { width: 100%; }
      .pf-panel .evo .lbl { display: flex; justify-content: space-between; font-size: 18px; font-weight: 600; margin-bottom: 6px; }
      .pf-panel .evo .lbl span { color: var(--ink-2); font-weight: 500; }
      .pf-panel .evo .cg-meter { height: 20px; }
      .pf-panel .evo .cg-meter > i { background: #f7b6c2; }
      .pf-panel .evo.ready .cg-meter > i { background: var(--lilac); }
      .pf-panel .boosts { width: 100%; display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
      .pf-panel .boosts .cg-chip { justify-content: flex-start; font-size: 18px; padding: 8px 12px; border-radius: 16px; }
      .pf-panel .boosts .cg-chip .cg-icon { width: 24px; height: 24px; }
      .pf-panel .boosts .cg-chip span { color: var(--ink-2); font-weight: 500; }
      .pf-panel .power { display: flex; gap: 14px; font-size: 20px; font-weight: 600; align-items: center; min-height: 30px; }
      .pf-panel .power .cg-icon { width: 26px; height: 26px; }
      .pf-panel .foot { text-align: center; font-size: 17px; padding: 10px 0 22px; }
      .pf-panel .foot b { color: var(--ink-2); }
      .pf-panel .empty { margin: auto; text-align: center; font-size: 24px; font-weight: 600; color: var(--ink-2); padding: 30px; }
    </style>`;
  const card = root.querySelector('.card');
  const rankEl = root.querySelector('.rank');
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
    if (!v) {
      rankEl.textContent = '';
      card.innerHTML = `<div class="empty">Tap or chat to get your own keeper card!</div>`;
      current = null; lastHtml = '';
      return;
    }
    const changed = v.id !== current?.id || v.lv !== current?.lv;
    current = v;
    rankEl.textContent = v.rank ? `#${v.rank} of ${short(v.players || 0)}` : '';
    const tags = [
      v.evolutionCount ? `<span class="cg-chip">${icon('evo')} evolved ×${v.evolutionCount}</span>` : '',
      v.following ? `<span class="cg-chip">${icon('follow')} follower</span>` : '',
      v.achievements ? `<span class="cg-chip">${icon('trophy')} ${v.achievements} badges</span>` : '',
    ].join('');
    const power = TIERS.filter((t) => v.power?.[t]).map((t) => `<span>${icon(`power-${t}`)} ${short(v.power[t])}</span>`).join('');
    const lv = v.lv || 1;
    const html = `
      <div class="nick" style="font-size:${nameSize(v.nickname)}px">${esc(v.nickname)}</div>
      ${tags ? `<div class="tags">${tags}</div>` : ''}
      <div class="total cg-hero">${icon('sprite')}<span class="num">${short(v.lifetimeSprites)}</span><small>sprites added<br>to the chibi</small></div>
      <div class="rate"><div class="r1">${icon('combo')}<b>${short(v.spm || 0)}</b> a minute right now<small>${short(Math.round((v.spm || 0) / 60))} a second</small></div>${spmMeter(v.spmTier)}</div>
      <div class="lvl">
        <div class="now cg-hero"><small>Level</small>${lv}</div>
        <div class="mid"><span>Next: <b>${esc(levelUnlock(v.id, lv + 1))}</b></span>
          <div class="cg-meter"><i style="width:${((v.levelProgress || 0) * 100).toFixed(1)}%"></i></div></div>
        <div class="next">${buddyImg(v.id, 70, 'buddy', lv + 1)}<em>Lv ${lv + 1}</em></div>
      </div>
      <div class="evo ${v.canEvolve ? 'ready' : ''}">
        <div class="lbl">${v.canEvolve ? 'Ready to evolve!' : 'Evolution'}<span>${v.canEvolve ? 'type #evolve' : `${short(v.sprites)} sprites · ${Math.floor(v.evolveProgress * 100)}%`}</span></div>
        <div class="cg-meter"><i style="width:${(v.evolveProgress * 100).toFixed(1)}%"></i></div>
      </div>
      <div class="boosts">
        <span class="cg-chip">${icon('like')} ${v.likeMult}× <span>per tap</span></span>
        <span class="cg-chip ${v.combo > 1 ? 'on' : ''}">${icon('combo')} ${v.combo}× <span>combo</span></span>
        <span class="cg-chip ${v.shareActive ? 'on' : ''}">${icon('share')} ${v.shareMult}× <span>share</span></span>
        <span class="cg-chip">${icon('idle')} ${v.idleMult ? `${v.idleMult}× <span>idle</span>` : '<span>idle off</span>'}</span>
      </div>
      <div class="power">${power || '<span class="hint">No power stones yet</span>'}</div>`;
    // the picture only changes with the viewer; the numbers update in place
    if (changed || !card.querySelector('.body')) {
      card.innerHTML = `<div class="pic">${buddyImg(v.id, 196, 'buddy', v.lv || 1)}</div><div class="body"></div>`;
      lastHtml = '';
    }
    if (html !== lastHtml) { card.querySelector('.body').innerHTML = html; lastHtml = html; }
    if (changed) replay(card, 'pop');
  };
  on('state', (s) => { state = s; render(); });
  setInterval(render, 500);
}

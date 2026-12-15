// Sprites per minute: a 5-tier bar (rolling 60-second sum, eased so it glides), and beside it
// three vertical bars for the viewers earning the most sprites per minute right now.
import { on } from '../client.js';
import { icon } from '../assets.js';
import { esc, short, easer, replay } from '../util.js';
import { avatar } from './leaderboard.js';

const TIER_COLORS = ['#bfe59b', '#8fd3e8', '#ffd66b', '#f7a6c0', '#c59bef'];

export function mount(root) {
  root.innerHTML = `
    <div class="cg-panel spm-panel">
      <div class="left">
        <div class="cg-title sky">Sprites / min</div>
        <div class="tier"><span class="tname"></span><span class="val cg-num">0</span></div>
        <div class="tbar">${TIER_COLORS.map(() => '<div class="seg"><i></i></div>').join('')}</div>
        <div class="tlabels"></div>
        <div class="slices"></div>
      </div>
      <div class="right">
        <div class="rtitle">Top earners</div>
        <div class="cols">${[0, 1, 2].map((i) => `<div class="col c${i}"><div class="amt">–</div><div class="tube"><i></i></div><div class="who"></div></div>`).join('')}</div>
      </div>
    </div>
    <style>
      .spm-panel { flex-direction: row; padding: 10px 14px 16px; gap: 12px; }
      .spm-panel .left { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 6px; }
      .spm-panel .cg-title { margin: 0; align-self: flex-start; font-size: 21px; padding: 3px 16px 5px; }
      .spm-panel .tier { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
      .spm-panel .tname { font-weight: 700; font-size: 24px; transition: color .4s; }
      .spm-panel .val { font-size: 34px; -webkit-text-stroke-width: 7px; }
      .spm-panel .tbar { display: grid; grid-template-columns: repeat(5, 1fr); gap: 4px; }
      .spm-panel .seg { position: relative; height: 30px; border: 4px solid var(--cg-ink); border-radius: 10px; background: #f1dfb8; overflow: hidden; }
      .spm-panel .seg i { position: absolute; inset: 0 auto 0 0; width: 0; background-image: linear-gradient(rgba(255,255,255,.55), rgba(255,255,255,0) 50%), repeating-linear-gradient(-45deg, rgba(255,255,255,.3) 0 8px, transparent 8px 16px); background-size: 100% 100%, 22px 22px; animation: cg-stripes 1s linear infinite; }
      .spm-panel .seg.full { animation: cg-pulse-glow 1.6s ease-in-out infinite; }
      .spm-panel .tlabels { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 4px; font-size: 11px; font-weight: 700; color: var(--cg-ink-soft); text-align: center; }
      .spm-panel .slices { flex: 1; min-height: 40px; display: flex; align-items: flex-end; gap: 2px; padding: 4px 6px 0; background: rgba(255,255,255,.6); border: 3px solid var(--cg-ink); border-radius: 12px; }
      .spm-panel .slices b { flex: 1; min-height: 3px; border-radius: 4px 4px 1px 1px; background: #8fd3e8; transition: height .9s cubic-bezier(.3,1.4,.5,1); }
      .spm-panel .right { width: 168px; flex: none; display: flex; flex-direction: column; }
      .spm-panel .rtitle { text-align: center; font-weight: 700; font-size: 16px; margin-bottom: 4px; }
      .spm-panel .cols { flex: 1; display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
      .spm-panel .col { display: flex; flex-direction: column; align-items: center; gap: 3px; min-width: 0; }
      .spm-panel .amt { font-weight: 700; font-size: 14px; white-space: nowrap; }
      .spm-panel .tube { position: relative; flex: 1; width: 34px; border: 4px solid var(--cg-ink); border-radius: 14px; background: #f1dfb8; overflow: hidden; }
      .spm-panel .tube i { position: absolute; left: 0; right: 0; bottom: 0; height: 0; border-top: 3px solid var(--cg-ink);
        background-image: linear-gradient(90deg, rgba(255,255,255,.5), rgba(255,255,255,0) 60%), repeating-linear-gradient(45deg, rgba(255,255,255,.3) 0 8px, transparent 8px 16px); background-size: 100% 100%, 22px 22px; animation: cg-stripes 1s linear infinite; }
      .spm-panel .c0 .tube i { background-color: #ffd35c; } .spm-panel .c1 .tube i { background-color: #c9d3df; } .spm-panel .c2 .tube i { background-color: #e8b07c; }
      .spm-panel .who { display: flex; flex-direction: column; align-items: center; width: 100%; }
      .spm-panel .who .cg-avatar { width: 34px; height: 34px; font-size: 15px; }
      .spm-panel .who span { font-size: 12px; font-weight: 700; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    </style>`;

  const segs = [...root.querySelectorAll('.seg')];
  segs.forEach((s, i) => { s.querySelector('i').style.backgroundColor = TIER_COLORS[i]; });
  const tname = root.querySelector('.tname');
  const valEl = root.querySelector('.val');
  const labels = root.querySelector('.tlabels');
  const slices = root.querySelector('.slices');
  const cols = [...root.querySelectorAll('.col')];
  let tiers = null, lastTier = -1;

  // position along the 5 segments: tier index + progress inside it, eased slowly
  const bar = easer((pos) => {
    segs.forEach((s, i) => {
      const fill = Math.max(0, Math.min(1, pos - i));
      s.querySelector('i').style.width = `${fill * 100}%`;
      s.classList.toggle('full', fill >= 1);
    });
  }, 0.04);
  const num = easer((v) => { valEl.textContent = short(v); }, 0.06);
  const tubes = cols.map((c) => easer((v) => { c.querySelector('.tube i').style.height = `${v * 100}%`; }, 0.05));

  on('state', (s) => {
    const r = s.rates;
    if (!r) return;
    if (!tiers) {
      tiers = r.spmTier.tiers;
      labels.innerHTML = tiers.map((t) => `<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(t.name)}</span>`).join('');
    }
    const t = r.spmTier;
    bar.set(t.index + t.progress);
    num.set(r.spritesPerMinute);
    tname.textContent = t.name;
    tname.style.color = ['#5f9a45', '#3f8fae', '#c4881c', '#d0577c', '#8a5cc8'][t.index] || '';
    if (t.index !== lastTier) { if (lastTier >= 0) replay(tname); lastTier = t.index; }

    // one column per finished second, oldest on the left
    const max = Math.max(1, ...r.spritesPerSecond);
    if (slices.children.length !== r.spritesPerSecond.length) slices.innerHTML = r.spritesPerSecond.map(() => '<b></b>').join('');
    r.spritesPerSecond.forEach((v, i) => {
      const b = slices.children[i];
      b.style.height = `${Math.max(4, Math.sqrt(v / max) * 100)}%`; // sqrt so small seconds still show
      let ti = 0;
      tiers.forEach((tt, k) => { if (v * 60 >= tt.at) ti = k; });
      b.style.background = TIER_COLORS[ti];
    });

    const top = r.topSpm;
    const best = Math.max(1, top[0]?.spm || 1);
    cols.forEach((c, i) => {
      const p = top[i];
      tubes[i].set(p ? p.spm / best : 0);
      c.querySelector('.amt').textContent = p ? short(p.spm) : '–';
      const who = c.querySelector('.who');
      const key = p ? p.id : '';
      if (who.dataset.id !== key) {
        who.dataset.id = key;
        who.innerHTML = p ? `${avatar(p)}<span>${esc(p.nickname)}</span>` : `<div class="cg-avatar">?</div><span>&nbsp;</span>`;
        if (p) replay(who);
      }
    });
  });
}

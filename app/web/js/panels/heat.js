// Likes per minute ("room heat"). The bar glides slowly toward the live number, and each finished
// second adds a slice to the history underneath so you can watch the taps rise and fall.
import { on } from '../client.js';
import { icon } from '../assets.js';
import { short, easer, replay } from '../util.js';

const COLORS = ['#bfe59b', '#ffe27a', '#ffb37a', '#f58aa6'];

export function mount(root) {
  root.innerHTML = `
    <div class="cg-panel heat-panel">
      <div class="top">
        <div class="cg-title pink">${icon('like')} Room heat</div>
        <div class="name"></div>
      </div>
      <div class="meter">${COLORS.map(() => '<div class="seg"><i></i></div>').join('')}</div>
      <div class="row2">
        <div class="lpm"><span class="v cg-num">0</span> likes/min</div>
        <div class="now cg-chip">${icon('like')} <b class="ps">0</b>/sec</div>
      </div>
      <div class="slices"></div>
    </div>
    <style>
      .heat-panel { padding: 12px 20px 16px; gap: 8px; }
      .heat-panel .top { display: flex; align-items: center; justify-content: space-between; }
      .heat-panel .cg-title { margin: 0; font-size: 24px; padding: 3px 18px 6px; }
      .heat-panel .name { font-size: 34px; margin-right: 40px; font-weight: 700; padding-right: 4px; transform-origin: right center; }
      .heat-panel .meter { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; }
      .heat-panel .seg { position: relative; height: 40px; border: 4px solid var(--cg-ink); border-radius: 10px; background: #f1dfb8; overflow: hidden; }
      .heat-panel .seg i { position: absolute; inset: 0 auto 0 0; width: 0; background-image: linear-gradient(rgba(255,255,255,.55), rgba(255,255,255,0) 50%), repeating-linear-gradient(-45deg, rgba(255,255,255,.3) 0 8px, transparent 8px 16px); background-size: 100% 100%, 22px 22px; animation: cg-stripes .8s linear infinite; }
      .heat-panel .seg.full { animation: cg-pulse-glow 1.4s ease-in-out infinite; }
      .heat-panel .seg.full:nth-child(4) { animation: cg-pulse-glow 1s ease-in-out infinite, cg-wiggle .5s infinite; }
      .heat-panel .row2 { display: flex; justify-content: space-between; align-items: center; font-weight: 700; font-size: 20px; }
      .heat-panel .lpm .v { font-size: 40px; -webkit-text-stroke-width: 7px; }
      .heat-panel .cg-chip { font-size: 18px; padding: 3px 12px; }
      .heat-panel .slices { flex: 1; min-height: 30px; display: flex; align-items: flex-end; gap: 2px; padding: 4px 6px 0; background: rgba(255,255,255,.6); border: 3px solid var(--cg-ink); border-radius: 12px; }
      .heat-panel .slices b { flex: 1; min-height: 3px; border-radius: 4px 4px 1px 1px; transition: height .9s cubic-bezier(.3,1.4,.5,1), background-color .9s; }
    </style>`;
  const segs = [...root.querySelectorAll('.seg')];
  segs.forEach((s, i) => { s.querySelector('i').style.backgroundColor = COLORS[i]; });
  const name = root.querySelector('.name');
  const vEl = root.querySelector('.v');
  const ps = root.querySelector('.ps');
  const slices = root.querySelector('.slices');
  let lastName = '';

  // slow glide: the bar drifts toward the live value instead of jumping
  const bar = easer((pos) => {
    segs.forEach((s, i) => {
      const fill = Math.max(0, Math.min(1, pos - i));
      s.querySelector('i').style.width = `${fill * 100}%`;
      s.classList.toggle('full', fill >= 1);
    });
  }, 0.03);
  const num = easer((v) => { vEl.textContent = short(v); }, 0.05);

  on('state', (s) => {
    const r = s.rates;
    if (!r) return;
    bar.set(r.lpmTier.index + r.lpmTier.progress);
    num.set(r.likesPerMinute);
    ps.textContent = short(r.likesPerSecond[r.likesPerSecond.length - 1] || 0);
    if (r.lpmTier.name !== lastName) { name.textContent = r.lpmTier.name; if (lastName) replay(name); lastName = r.lpmTier.name; }
    name.style.color = ['#5f9a45', '#c4881c', '#e07a3a', '#d0577c'][r.lpmTier.index] || '';
    const max = Math.max(5, ...r.likesPerSecond);
    if (slices.children.length !== r.likesPerSecond.length) slices.innerHTML = r.likesPerSecond.map(() => '<b></b>').join('');
    r.likesPerSecond.forEach((v, i) => {
      const b = slices.children[i];
      b.style.height = `${Math.max(4, Math.sqrt(v / max) * 100)}%`; // sqrt so small seconds still show
      // color each slice by the heat tier that second would be at for a whole minute
      const perMin = v * 60;
      let ti = 0;
      r.lpmTier.tiers.forEach((t, k) => { if (perMin >= t.at) ti = k; });
      b.style.backgroundColor = COLORS[Math.min(COLORS.length - 1, ti)];
    });
  });
}

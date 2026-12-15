// Viewers pane, screen 1: the top keepers, and underneath the last few big moments.
// Flat rows, one portrait each, numbers right-aligned: nothing moves unless something changed.
import { on } from '../client.js';
import { icon } from '../icons.js';
import { buddyImg } from '../three/portrait.js';
import { esc, short } from '../util.js';

const ROWS = 6;
const MOMENTS = 4;

/** One short line per big moment (structured fields from the engine, old text as a fallback). */
export function momentLine(e) {
  const n = e.user ? `<b>${esc(e.user.nickname)}</b> ` : '';
  switch (e.kind) {
    case 'gift': return { ic: 'gift', html: `${n}sent ${esc(e.giftName || 'a gift')}` };
    case 'follow': return { ic: 'follow', html: `${n}followed <span class="muted">· 2× idle</span>` };
    case 'share': return { ic: 'share', html: `${n}shared <span class="muted">· ${e.mult || 2}× taps</span>` };
    case 'evolve': return { ic: 'evo', html: `${n}evolved${e.choice ? ` into <b>${esc(e.choice)}</b>` : ''}` };
    case 'stage': return { ic: 'trophy', html: `<b>${esc(e.prev || 'The villain')}</b> was defeated! <b>${esc(e.name || '')}</b> is next` };
    case 'upgrade': return { ic: 'stone', html: `${n}${esc(e.label || 'upgrade')} <span class="muted">→ level ${e.level ?? ''}</span>` };
    case 'achievement': return { ic: 'trophy', html: `${n}${esc(e.text)}` };
    default: return { ic: 'sprite', html: `${n}${esc(e.text)}` };
  }
}

export function mount(root) {
  root.innerHTML = `
    <div class="cg-panel board-panel">
      <div class="cg-head">${icon('trophy')} Top keepers<span class="meta">all-time sprites</span></div>
      <ol class="lb"></ol>
      <div class="lb-empty hint">Tap the screen to join!</div>
      <div class="cg-head moments-head">${icon('star')} Just now</div>
      <ul class="moments"></ul>
      <div class="mo-empty hint">Gifts, follows and shares show up here</div>
    </div>
    <style>
      .board-panel .lb { list-style: none; margin: 6px 0 0; padding: 0 16px; display: grid; gap: 4px; }
      .board-panel .lb li { display: grid; grid-template-columns: 34px 58px 1fr auto; align-items: center; gap: 8px; height: 68px; padding: 0 12px 0 6px; border-radius: 20px; animation: cg-rise .35s ease-out; }
      .board-panel .lb li.r1 { background: #fff2c2; }
      .board-panel .lb .rk { text-align: center; font-size: 22px; font-weight: 600; color: var(--ink-2); }
      .board-panel .lb .rk .cg-icon { width: 32px; height: 32px; }
      .board-panel .lb .buddy { width: 58px; height: 58px; }
      .board-panel .lb .nm { min-width: 0; font-size: 22px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .board-panel .lb .nm small { font-size: 15px; font-weight: 500; color: var(--ink-2); margin-left: 4px; }
      .board-panel .lb .pts { font-size: 22px; font-weight: 600; white-space: nowrap; display: flex; align-items: center; gap: 5px; }
      .board-panel .lb .pts .cg-icon { width: 18px; height: 18px; }
      .board-panel .lb-empty, .board-panel .mo-empty { text-align: center; font-size: 19px; padding: 18px 24px; }
      .board-panel .moments-head { margin-top: auto; border-top: 2px solid var(--line); padding-top: 18px; }
      .board-panel .moments { list-style: none; margin: 4px 0 0; padding: 0 22px 20px; display: grid; gap: 0; min-height: 216px; align-content: start; }
      .board-panel .moments li { display: flex; align-items: center; gap: 12px; min-height: 54px; font-size: 19px; line-height: 1.2; animation: cg-rise .4s ease-out; }
      .board-panel .moments li .cg-icon { width: 30px; height: 30px; }
      .board-panel .moments li > span { min-width: 0; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
      .board-panel .moments b { font-weight: 600; }
    </style>`;

  const lb = root.querySelector('.lb');
  const lbEmpty = root.querySelector('.lb-empty');
  const moments = root.querySelector('.moments');
  const moEmpty = root.querySelector('.mo-empty');
  const SHOW = new Set(['gift', 'follow', 'evolve', 'stage', 'share', 'upgrade']);
  const seen = new Set();
  const rows = new Map(); // viewer id -> <li>, so rows that didn't change keep their picture

  on('state', (s) => {
    // ---- top keepers ----
    const top = s.leaderboard.slice(0, ROWS);
    lbEmpty.style.display = top.length ? 'none' : '';
    const keep = new Set(top.map((r) => r.id));
    for (const [id, li] of rows) if (!keep.has(id)) { li.remove(); rows.delete(id); }
    top.forEach((r, i) => {
      let li = rows.get(r.id);
      if (!li) {
        li = document.createElement('li');
        li.innerHTML = `<span class="rk"></span>${buddyImg(r.id, 58, 'buddy', r.lv)}<span class="nm"></span><span class="pts num"></span>`;
        rows.set(r.id, li);
      }
      // a level up changes the viewer's chibi, so the picture follows
      if (li.dataset.lv !== String(r.lv)) {
        if (li.dataset.lv) li.querySelector('.buddy').outerHTML = buddyImg(r.id, 58, 'buddy', r.lv);
        li.dataset.lv = r.lv;
      }
      if (lb.children[i] !== li) lb.insertBefore(li, lb.children[i] || null);
      li.className = `r${r.rank}`;
      const rk = r.rank <= 3 ? icon(`crown-${r.rank}`) : String(r.rank);
      if (li.dataset.rk !== rk) { li.dataset.rk = rk; li.querySelector('.rk').innerHTML = rk; }
      const nm = `${esc(r.nickname)}<small>Lv ${r.lv || 1}</small>${r.evolutionCount ? `<small>★${r.evolutionCount}</small>` : ''}`;
      if (li.dataset.nm !== nm) { li.dataset.nm = nm; li.querySelector('.nm').innerHTML = nm; }
      const pts = `${short(r.lifetimeSprites)}${icon('sprite')}`;
      if (li.dataset.pts !== pts) { li.dataset.pts = pts; li.querySelector('.pts').innerHTML = pts; }
    });

    // ---- big moments, newest on top ----
    const key = (e) => `${e.ts}|${e.kind}|${e.user?.id}|${e.text}`;
    const fresh = s.feed.filter((e) => SHOW.has(e.kind) && !seen.has(key(e))).reverse();
    for (const e of fresh) {
      seen.add(key(e));
      const m = momentLine(e);
      moments.insertAdjacentHTML('afterbegin', `<li>${icon(m.ic)}<span>${m.html}</span></li>`);
    }
    while (moments.children.length > MOMENTS) moments.lastElementChild.remove();
    moEmpty.style.display = moments.children.length ? 'none' : '';
    // the feed is a sliding window: forget entries that slid out (they can't come back)
    const live = new Set(s.feed.map(key));
    for (const k of seen) if (!live.has(k)) seen.delete(k);
  });
}

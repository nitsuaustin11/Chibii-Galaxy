// Pop-up alerts: achievements, evolutions, big gifts, combos, chibi stage-ups.
// Transparent when nothing is showing, so it can sit on top of the stream.
import { on } from '../client.js';
import { icon, buddyUrl } from '../assets.js';
import { esc, short } from '../util.js';

const MESSAGE = {
  achievement: (f) => ({ ic: 'trophy', title: 'Achievement!', text: `<b>${esc(f.user.nickname)}</b> unlocked “${esc(f.name)}”`, cls: 'gold', ms: 2600 }),
  evolve: (f) => ({ ic: 'evolution-stone', title: 'EVOLUTION!', text: `<b>${esc(f.user.nickname)}</b> evolved (×${f.count}) into ${esc(f.choice)}`, cls: 'lilac', ms: 4000, prio: 3 }),
  stage: (f) => ({ ic: 'sprite', title: 'The chibi grew!', text: `It's now a <b>${esc(f.name)}</b>!`, cls: 'leaf', ms: 4500, prio: 4 }),
  gift: (f) => ({ ic: 'gift', title: 'Thank you!', text: `<b>${esc(f.user.nickname)}</b> sent ${esc(f.giftName)} · ${short(f.diamonds)} 💎`, cls: 'pink', ms: 3000, prio: 2 }),
  combo: (f) => (f.mult >= 2.5 ? { ic: 'combo', title: `${f.mult}x COMBO`, text: `<b>${esc(f.user.nickname)}</b> is on fire!`, cls: 'sun', ms: 2000 } : null),
  follow: (f) => ({ ic: 'follow', title: 'New friend!', text: `<b>${esc(f.user.nickname)}</b> followed`, cls: 'pink', ms: 2200 }),
};

/** opts.kinds: only these alert kinds show (default: all). */
export function mount(root, opts = {}) {
  root.innerHTML = `<div class="cg-panel clear toast-panel"></div>
    <style>
      .toast-panel { display: grid; place-items: center; }
      .toast-panel .t { display: flex; align-items: center; gap: 16px; padding: 12px 26px 12px 16px; max-width: 96%;
        background: var(--cg-cream); border: 5px solid var(--cg-ink); border-radius: 30px; box-shadow: var(--cg-shadow); animation: cg-pop-in .45s ease-out; }
      .toast-panel .t.out { transition: opacity .3s, transform .3s; opacity: 0; transform: translateY(16px) scale(.95); }
      .toast-panel .t .cg-icon { width: 54px; height: 54px; flex: none; animation: cg-wiggle 1s ease-in-out infinite; }
      .toast-panel .t h3 { margin: 0; font-size: 28px; line-height: 1.05; }
      .toast-panel .t p { margin: 2px 0 0; font-size: 19px; font-weight: 500; }
      .toast-panel .pic { position: relative; width: 84px; height: 84px; flex: none; margin: -14px 0 -10px; }
      .toast-panel .pic .buddy { width: 100%; height: 100%; object-fit: contain; animation: cg-hop .8s ease-out infinite; transform-origin: 50% 100%; }
      .toast-panel .pic .cg-icon { position: absolute; right: -8px; bottom: -2px; width: 40px; height: 40px; }
      .toast-panel .gold { background: #fff3c4; } .toast-panel .lilac { background: #efe4ff; } .toast-panel .leaf { background: #e3f5d3; }
      .toast-panel .pink { background: #ffe6ec; } .toast-panel .sun { background: #ffe9b8; }
    </style>`;
  const panel = root.querySelector('.toast-panel');
  const queue = [];
  let busy = false;
  const next = () => {
    if (!queue.length) { busy = false; return; }
    busy = true;
    queue.sort((a, b) => (b.prio || 0) - (a.prio || 0));
    const m = queue.shift();
    const pic = m.user && buddyUrl(m.user.id) ? `<span class="pic"><img class="buddy" src="${buddyUrl(m.user.id)}" alt="">${icon(m.ic)}</span>` : icon(m.ic);
    panel.innerHTML = `<div class="t ${m.cls}">${pic}<div><h3>${m.title}</h3><p>${m.text}</p></div></div>`;
    const el = panel.firstElementChild;
    setTimeout(() => { el.classList.add('out'); setTimeout(() => { panel.innerHTML = ''; next(); }, 320); }, queue.length > 4 ? 1200 : m.ms);
  };
  on('fx', (f) => {
    if (opts.kinds && !opts.kinds.includes(f.kind)) return;
    if (opts.minDiamonds && f.kind === 'gift' && f.diamonds < opts.minDiamonds) return;
    const m = MESSAGE[f.kind]?.(f);
    if (!m) return;
    m.user = f.user;
    const cap = opts.maxQueue || 12;
    if (queue.length >= cap) queue.splice(0, queue.length - cap + 1);
    queue.push(m);
    if (!busy) next();
  });
}

// Chibi world pane: the 3D meadow with the central chibi and the buddies of active viewers.
// On top, kept small: the growth bar, a name chip over whoever just helped, one banner at a time
// for big moments, and the how-to-play sheet that slides up now and then.
import { on } from '../client.js';
import { icon } from '../icons.js';
import { esc, short } from '../util.js';
import { HOW_TO_PLAY } from '../windows.js';
import { ChibiWorld } from '../three/world.js';
import { buddyImg } from '../three/portrait.js';

const W = 600, H = 880;

export function mount(root) {
  root.innerHTML = `
    <div class="cg-panel world-panel">
      <canvas class="world"></canvas>
      <div class="hud">
        <div class="stage cg-hero"></div>
        <div class="cg-meter grow"><i></i></div>
        <div class="sub"></div>
      </div>
      <div class="banner"></div>
      <div class="tags"></div>
      <div class="howto">
        <div class="ht-title">How to play</div>
        <div class="ht-rows">
          <div>${icon('like')}<b>Tap the screen</b><span>+1 ${icon('sprite')} per tap</span></div>
          <div>${icon('comment')}<b>Chat</b><span>+10 ${icon('sprite')}</span></div>
          <div>${icon('share')}<b>Share</b><span>2× taps for 10s</span></div>
          <div>${icon('gift')}<b>Send a gift</b><span>+100 ${icon('sprite')} per coin</span></div>
          <div>${icon('follow')}<b>Follow</b><span>2× idle sprites</span></div>
        </div>
        <div class="ht-cmds"><code>#usemulti 1</code><code>#useidle 1</code><code>#useshare 1</code><code>#profile</code><code>#evolve</code></div>
        <div class="ht-foot">Everyone's sprites grow the chibi together</div>
      </div>
      <div class="nogl">This pane needs 3D (WebGL). Try Chrome or Safari.</div>
    </div>
    <style>
      .world-panel { background: linear-gradient(#cfeaf6 0%, #e8f5f3 38%, #fff4df 70%, #fde9cf 100%); }
      .world-panel .world { position: absolute; inset: 0; width: 100%; height: 100%; }
      .world-panel .hud { position: absolute; left: 0; right: 0; top: 26px; display: flex; flex-direction: column; align-items: center; gap: 10px; z-index: 3; pointer-events: none; }
      .world-panel .stage { font-size: 46px; -webkit-text-stroke-width: 10px; }
      .world-panel .grow { width: 320px; height: 20px; }
      .world-panel .grow > i { background: linear-gradient(90deg, #ffd25e, #ffbf5e); }
      .world-panel .sub { font-size: 19px; font-weight: 600; color: var(--ink); background: rgba(255, 250, 240, 0.85); padding: 3px 14px; border-radius: 999px; }
      .world-panel .sub .cg-icon { width: 18px; height: 18px; }
      .world-panel .banner { position: absolute; left: 24px; right: 24px; top: 170px; z-index: 6; pointer-events: none; display: grid; justify-items: center; }
      .world-panel .bn { display: flex; align-items: center; gap: 14px; padding: 12px 24px 12px 12px; max-width: 100%;
        background: var(--paper); border: 3px solid var(--ink); border-radius: 26px; box-shadow: var(--lift); animation: cg-drop .5s cubic-bezier(.3,1.4,.5,1); }
      .world-panel .bn.out { transition: opacity .35s, transform .35s; opacity: 0; transform: translateY(-14px); }
      .world-panel .bn .buddy { width: 76px; height: 76px; margin: -10px 0; }
      .world-panel .bn > .cg-icon { width: 58px; height: 58px; }
      .world-panel .bn h3 { margin: 0; font-size: 27px; line-height: 1.1; }
      .world-panel .bn p { margin: 2px 0 0; font-size: 19px; font-weight: 500; color: var(--ink-2); }
      .world-panel .bn p b { color: var(--ink); font-weight: 600; }
      .world-panel .bn .big { font-size: 34px; font-weight: 700; display: flex; align-items: center; gap: 6px; color: var(--ink); }
      .world-panel .bn .big .cg-icon { width: 32px; height: 32px; }
      @keyframes cg-drop { 0% { transform: translateY(-30px) scale(.9); opacity: 0; } 100% { transform: none; opacity: 1; } }
      .world-panel .tags { position: absolute; inset: 0; z-index: 4; pointer-events: none; }
      .world-panel .tag { position: absolute; left: 0; top: 0; display: flex; align-items: center; gap: 5px; padding: 3px 10px 3px 12px; white-space: nowrap;
        background: rgba(255, 250, 240, 0.95); border: 2.5px solid var(--ink); border-radius: 999px; font-size: 17px; font-weight: 600;
        transition: opacity .3s; will-change: transform; }
      .world-panel .tag b { max-width: 150px; overflow: hidden; text-overflow: ellipsis; font-weight: 600; }
      .world-panel .tag .amt { color: #c98714; font-weight: 700; }
      .world-panel .tag .cg-icon { width: 16px; height: 16px; }
      .world-panel .tag.hide { opacity: 0; }
      .world-panel .howto { position: absolute; left: 18px; right: 18px; bottom: 18px; z-index: 8; padding: 20px 24px 18px;
        background: var(--paper); border: 3px solid var(--ink); border-radius: 26px; box-shadow: var(--lift);
        transform: translateY(120%); transition: transform .6s cubic-bezier(.3,1.25,.5,1); }
      .world-panel .howto.show { transform: none; }
      .world-panel .ht-title { font-size: 28px; font-weight: 700; margin-bottom: 10px; }
      .world-panel .ht-rows { display: grid; gap: 9px; }
      .world-panel .ht-rows div { display: grid; grid-template-columns: 38px 1fr auto; align-items: center; gap: 10px; font-size: 21px; }
      .world-panel .ht-rows .cg-icon { width: 34px; height: 34px; }
      .world-panel .ht-rows b { font-weight: 600; }
      .world-panel .ht-rows span { color: var(--ink-2); font-weight: 500; }
      .world-panel .ht-rows span .cg-icon { width: 18px; height: 18px; }
      .world-panel .ht-cmds { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 14px; }
      .world-panel .ht-cmds code { font: 600 16px var(--font); background: var(--paper-2); border-radius: 10px; padding: 3px 9px; }
      .world-panel .ht-foot { margin-top: 12px; font-size: 16px; color: var(--ink-2); }
      .world-panel .nogl { display: none; position: absolute; inset: auto 30px 40% 30px; text-align: center; font-size: 22px; font-weight: 600; }
    </style>`;

  const panel = root.querySelector('.world-panel');
  const canvas = root.querySelector('.world');
  let world;
  try {
    world = new ChibiWorld(canvas, { width: W, height: H });
  } catch (e) {
    console.error('[chibi world]', e);
    root.querySelector('.nogl').style.display = 'block';
    return;
  }

  // render at the size the pane is actually shown, so it stays crisp when scaled up
  const sharpen = () => {
    const rect = panel.getBoundingClientRect();
    if (rect.width) world.setPixelRatio((rect.width / W) * (window.devicePixelRatio || 1));
  };
  sharpen();
  addEventListener('resize', sharpen);
  setInterval(sharpen, 2000);

  // ---- growth bar ----
  const stageEl = root.querySelector('.stage');
  const meter = root.querySelector('.grow');
  const bar = meter.querySelector('i');
  const sub = root.querySelector('.sub');
  // flying sprites aim at the end of the bar's fill
  const aim = (progress) => {
    const pr = panel.getBoundingClientRect(), mr = meter.getBoundingClientRect();
    if (!pr.width) return;
    const k = W / pr.width;
    world.setSpriteTarget((mr.left - pr.left) * k + Math.max(10, mr.width * k * progress), (mr.top - pr.top + mr.height / 2) * k);
  };
  on('state', (s) => {
    const st = s.community.stage;
    world.setStage(st.index);
    stageEl.textContent = st.name;
    bar.style.width = `${(st.progress * 100).toFixed(1)}%`;
    aim(st.progress);
    sub.innerHTML = st.nextAt
      ? `${icon('sprite')} <b class="num">${short(s.community.totalSprites)}</b> / ${short(st.nextAt)} to grow into <b>${esc(st.nextName)}</b>`
      : `${icon('sprite')} <b class="num">${short(s.community.totalSprites)}</b> · fully grown!`;
    world.syncBuddies(s.rates?.active || []);
  });

  // ---- name chips: who just helped, and how much ----
  const tagsEl = root.querySelector('.tags');
  const tags = new Map(); // viewer id -> { el, amount, until }
  const MAX_TAGS = 4;
  const showTag = (user, amount) => {
    let t = tags.get(user.id);
    if (!t) {
      if (tags.size >= MAX_TAGS) {
        const oldest = [...tags.entries()].sort((a, b) => a[1].until - b[1].until)[0];
        oldest[1].el.remove();
        tags.delete(oldest[0]);
      }
      const el = document.createElement('div');
      el.className = 'tag hide';
      el.innerHTML = `<b></b><span class="amt"></span>${icon('sprite')}`;
      el.querySelector('b').textContent = user.nickname;
      tagsEl.append(el);
      t = { el, amount: 0, until: 0 };
      tags.set(user.id, t);
    }
    t.amount += amount;
    t.until = performance.now() + 1800;
    t.el.querySelector('.amt').textContent = `+${short(t.amount)}`;
    t.w = 0; // re-measure for edge clamping
  };
  const TOP_SAFE = 196; // chips stay below the growth bar
  let arrived = 0, bump = 0;
  world.onFrame = () => {
    const now = performance.now();
    for (const [id, t] of tags) {
      if (now > t.until + 400) { t.el.remove(); tags.delete(id); continue; }
      const p = world.headOf(id);
      if (!p) { t.el.classList.add('hide'); continue; }
      t.el.classList.toggle('hide', now > t.until);
      if (!t.w) t.w = t.el.offsetWidth || 120;
      const x = Math.min(W - 10 - t.w / 2, Math.max(10 + t.w / 2, p.x));
      const y = Math.min(H - 10, Math.max(TOP_SAFE, p.y));
      t.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
    }
    // the bar gives a little bounce as sprites land in it
    const got = world.sprites.arrived - arrived;
    arrived = world.sprites.arrived;
    bump = Math.min(1, bump * 0.86 + got * 0.22);
    meter.style.transform = bump > 0.01 ? `scale(${(1 + bump * 0.045).toFixed(4)})` : '';
  };

  // ---- one banner at a time, for big moments only ----
  const bannerEl = root.querySelector('.banner');
  const queue = [];
  let busy = false;
  const BANNERS = {
    gift: (f) => ({ who: f.user, title: 'Thank you!', text: `<b>${esc(f.user.nickname)}</b> sent ${esc(f.giftName)}${f.sprites ? ` · +${short(f.sprites)} ${icon('sprite')}` : ''}`, ms: 3200, prio: 2 }),
    evolve: (f) => ({ who: f.user, title: 'Evolution!', text: `<b>${esc(f.user.nickname)}</b> evolved ×${f.count} · ${esc(f.choice)}`, ms: 4000, prio: 3 }),
    stage: (f) => ({ ic: 'sprite', title: 'The chibi grew!', text: `It's a <b>${esc(f.name)}</b> now`, ms: 4500, prio: 4 }),
    likeShout: (f) => ({ who: f.user, big: `+${short(f.sprites)} ${icon('sprite')}`, text: `<b>${esc(f.user.nickname)}</b> · ${short(f.likes)} taps!`, ms: 3000, prio: 1 }),
  };
  const nextBanner = () => {
    if (!queue.length) { busy = false; return; }
    busy = true;
    queue.sort((a, b) => b.prio - a.prio);
    const m = queue.shift();
    const pic = m.who ? buddyImg(m.who.id, 76) : icon(m.ic);
    bannerEl.innerHTML = `<div class="bn">${pic}<div>${m.big ? `<div class="big">${m.big}</div>` : `<h3>${m.title}</h3>`}<p>${m.text}</p></div></div>`;
    const el = bannerEl.firstElementChild;
    setTimeout(() => { el.classList.add('out'); setTimeout(() => { bannerEl.innerHTML = ''; nextBanner(); }, 360); }, queue.length > 3 ? 1600 : m.ms);
  };

  const giftGain = new Map(); // the engine sends a gift's sprites just before the gift itself
  on('fx', (f) => {
    world.fx(f);
    if (f.kind === 'gain' && f.user) showTag(f.user, f.amount);
    if (f.kind === 'gain' && f.reason === 'gift') giftGain.set(f.user.id, f.amount);
    if (f.kind === 'gift') { f = { ...f, sprites: giftGain.get(f.user.id) }; giftGain.delete(f.user.id); }
    const b = BANNERS[f.kind]?.(f);
    if (b) {
      if (queue.length >= 4) queue.pop();
      queue.push(b);
      if (!busy) nextBanner();
    }
  });

  // ---- how to play: slides up on the clock so every window agrees ----
  const howto = root.querySelector('.howto');
  setInterval(() => {
    const t = (Date.now() - HOW_TO_PLAY.offsetMs) % HOW_TO_PLAY.everyMs;
    howto.classList.toggle('show', t >= 0 && t < HOW_TO_PLAY.showMs);
  }, 250);
}

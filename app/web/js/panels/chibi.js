// Chibi world pane: the 3D meadow with the central chibi and the buddies of active viewers.
// On top, kept small: the growth bar, a name chip over whoever just helped, one banner at a time
// for big moments, and the how-to-play sheet that slides up now and then.
import { on } from '../client.js';
import { icon } from '../icons.js';
import { esc, short } from '../util.js';
import { HOW_TO_PLAY } from '../windows.js';
import { ChibiWorld } from '../three/world.js';
import { buddyImg, centralPortrait } from '../three/portrait.js';

const W = 600, H = 880;
const replayClass = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };

export function mount(root) {
  root.innerHTML = `
    <div class="cg-panel world-panel">
      <canvas class="world"></canvas>
      <div class="hud">
        <div class="stage cg-hero"></div>
        <div class="cg-meter grow"><i></i></div>
        <div class="sub"></div>
      </div>
      <div class="evowin"><div class="ew-pics"><span class="ew-now"></span><i></i><span class="ew-next"></span></div><div class="ew-lbl"></div></div>
      <div class="banner"></div>
      <div class="hello"></div>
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
      /* the chibi now, and what it turns into next */
      .world-panel .evowin { position: absolute; left: 14px; top: 14px; z-index: 3; width: 128px; padding: 6px 6px 7px; background: rgba(255, 250, 240, 0.92);
        border: 3px solid var(--ink); border-radius: 20px; box-shadow: var(--lift); text-align: center; pointer-events: none; }
      .world-panel .ew-pics { display: flex; align-items: center; justify-content: center; gap: 2px; }
      .world-panel .ew-pics img { width: 52px; height: 52px; display: block; }
      .world-panel .ew-next img { opacity: .9; filter: saturate(.85); }
      .world-panel .ew-pics i { width: 0; height: 0; border: 7px solid transparent; border-left: 9px solid var(--ink-3); margin-right: -6px; }
      .world-panel .ew-lbl { font-size: 14px; font-weight: 600; color: var(--ink-2); line-height: 1.1; }
      .world-panel .ew-lbl b { color: var(--ink); }
      .world-panel .evowin.pop { animation: cg-ew .7s cubic-bezier(.3,1.6,.5,1); }
      @keyframes cg-ew { 0% { transform: scale(.7); } 100% { transform: none; } }
      /* welcome card: a viewer's first like this stream */
      .world-panel .hello { position: absolute; left: 0; right: 0; bottom: 34px; z-index: 7; display: grid; justify-items: center; pointer-events: none; }
      .world-panel .hl { display: flex; align-items: center; gap: 14px; padding: 10px 26px 10px 10px; max-width: 92%;
        background: var(--paper); border: 3px solid var(--ink); border-radius: 30px; box-shadow: var(--lift); animation: cg-up .55s cubic-bezier(.3,1.4,.5,1); }
      .world-panel .hl.out { transition: opacity .3s, transform .3s; opacity: 0; transform: translateY(16px) scale(.96); }
      .world-panel .hl-pic { width: 128px; height: 128px; flex: none; border-radius: 50%; background: radial-gradient(circle at 50% 58%, #fff3d3 0 60%, transparent 61%); display: grid; place-items: center; }
      .world-panel .hl-pic .buddy { width: 124px; height: 124px; }
      .world-panel .hl-pic.gone .buddy { visibility: hidden; }
      .world-panel .hl-k { font-size: 18px; font-weight: 600; color: #c98714; }
      .world-panel .hl-n { font-size: 32px; font-weight: 700; line-height: 1.1; max-width: 300px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .world-panel .hl-l { margin-top: 6px; display: flex; gap: 6px; align-items: center; }
      .world-panel .hl-l .cg-chip { font-size: 17px; background: #e4f5d8; }
      .world-panel .hl-l span { font-size: 16px; color: var(--ink-2); }
      .world-panel .flyer { position: absolute; left: 0; top: 0; z-index: 9; width: 124px; height: 124px; pointer-events: none; }
      @keyframes cg-up { 0% { transform: translateY(40px) scale(.9); opacity: 0; } 100% { transform: none; opacity: 1; } }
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
  const evowin = root.querySelector('.evowin');
  let evoShown = -1;
  const showEvolution = (st) => {
    if (st.index === evoShown) return;
    const first = evoShown < 0;
    evoShown = st.index;
    const img = (i) => { const u = centralPortrait(i, 104); return u ? `<img src="${u}" alt="">` : ''; };
    evowin.querySelector('.ew-now').innerHTML = img(st.index);
    evowin.querySelector('.ew-next').innerHTML = img(st.index + 1);
    evowin.querySelector('.ew-lbl').innerHTML = `<b>${st.step + 1}</b>/${st.count}${st.round ? ` · round ${st.round + 1}` : ''}`;
    if (!first) replayClass(evowin, 'pop');
  };
  on('state', (s) => {
    const st = s.community.stage;
    world.setStage(st.index);
    stageEl.textContent = st.name;
    bar.style.width = `${(st.progress * 100).toFixed(1)}%`;
    aim(st.progress);
    sub.innerHTML = `${icon('sprite')} <b class="num">${short(s.community.totalSprites)}</b> / ${short(st.nextAt)} to <b>${esc(st.nextName)}</b>`;
    showEvolution(st);
    world.syncBuddies(s.rates?.active || []);
  });

  // ---- name chips: who just helped, and how much ----
  const tagsEl = root.querySelector('.tags');
  const tags = new Map(); // viewer id -> { el, amount, until }
  const MAX_TAGS = 4;
  const showTag = (user, amount, label = '') => {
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
    const now = performance.now();
    if (label) { t.label = label; t.labelUntil = now + 2600; }
    t.until = Math.max(t.until, now + (label ? 2600 : 1800));
    t.el.querySelector('.amt').textContent = t.labelUntil > now ? t.label : `+${short(t.amount)}`;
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
    stage: (f) => (f.step === 0
      ? { ic: 'sprite', title: 'A new egg!', text: `Round <b>${(f.round || 0) + 1}</b> begins`, ms: 4500, prio: 4 }
      : { ic: 'sprite', title: 'The chibi evolved!', text: `It's <b>${esc(f.name)}</b> now`, ms: 4500, prio: 4 }),
    likeShout: (f) => ({ who: f.user, big: `+${short(f.sprites)} ${icon('sprite')}`, text: `<b>${esc(f.user.nickname)}</b> · ${short(f.likes)} taps!`, ms: 3000, prio: 1 }),
  };
  const nextBanner = () => {
    if (!queue.length) { busy = false; return; }
    busy = true;
    queue.sort((a, b) => b.prio - a.prio);
    const m = queue.shift();
    const pic = m.who ? buddyImg(m.who.id, 76, 'buddy', m.who.lv) : icon(m.ic);
    bannerEl.innerHTML = `<div class="bn">${pic}<div>${m.big ? `<div class="big">${m.big}</div>` : `<h3>${m.title}</h3>`}<p>${m.text}</p></div></div>`;
    const el = bannerEl.firstElementChild;
    setTimeout(() => { el.classList.add('out'); setTimeout(() => { bannerEl.innerHTML = ''; nextBanner(); }, 360); }, queue.length > 3 ? 1600 : m.ms);
  };

  const giftGain = new Map(); // the engine sends a gift's sprites just before the gift itself
  on('fx', (f) => {
    world.fx(f);
    if (f.kind === 'gain' && f.user) showTag(f.user, f.amount);
    if (f.kind === 'levelup' && f.user) showTag(f.user, 0, `Lv ${f.level}!`);
    if (f.kind === 'hello' && f.user) welcome(f);
    if (f.kind === 'gain' && f.reason === 'gift') giftGain.set(f.user.id, f.amount);
    if (f.kind === 'gift') { f = { ...f, sprites: giftGain.get(f.user.id) }; giftGain.delete(f.user.id); }
    const b = BANNERS[f.kind]?.(f);
    if (b) {
      if (queue.length >= 4) queue.pop();
      queue.push(b);
      if (!busy) nextBanner();
    }
  });

  // ---- welcome card: a viewer's first like this stream shows who they are, then their chibi jumps in ----
  // One card at a time. When many people arrive at once, cards get shorter, and past a few waiting the
  // oldest just land without a card, so the screen never fills up with them.
  const helloEl = root.querySelector('.hello');
  const hellos = [];
  let helloBusy = false;
  const MAX_WAITING = 5;
  function welcome(f) {
    const held = world.hold(f.user);
    hellos.push({ ...f, held });
    while (hellos.length > MAX_WAITING) { const old = hellos.shift(); if (old.held) world.release(old.user.id); }
    if (!helloBusy) nextHello();
  }
  const paneXY = (el) => {
    const pr = panel.getBoundingClientRect(), r = el.getBoundingClientRect(), k = W / pr.width;
    return { x: (r.left - pr.left) * k, y: (r.top - pr.top) * k, w: r.width * k };
  };
  function nextHello() {
    if (!hellos.length) { helloBusy = false; return; }
    helloBusy = true;
    if (howto.classList.contains('show')) { setTimeout(nextHello, 400); return; } // wait for the how-to sheet
    const h = hellos.shift();
    const u = h.user, lv = u.lv || 1;
    helloEl.innerHTML = `<div class="hl"><div class="hl-pic">${buddyImg(u.id, 124, 'buddy', lv)}</div><div>
      <div class="hl-k">${h.isNew ? 'A new keeper joined!' : 'Welcome back!'}</div>
      <div class="hl-n"></div>
      <div class="hl-l"><span class="cg-chip">${icon('star')} Level ${lv}</span>${h.isNew ? '<span>here is your chibi</span>' : ''}</div></div></div>`;
    helloEl.querySelector('.hl-n').textContent = u.nickname;
    const card = helloEl.firstElementChild;
    const showMs = hellos.length >= 2 ? 1500 : 2600;
    setTimeout(() => {
      const pic = card.querySelector('.hl-pic');
      const img = pic.querySelector('.buddy');
      if (h.held && img && img.tagName === 'IMG') {
        // the picture jumps from the card to its spot on the island, then the 3D chibi lands there
        const from = paneXY(img), spot = world.landingSpot();
        const fly = img.cloneNode();
        fly.className = 'flyer';
        panel.append(fly);
        pic.classList.add('gone');
        const size = from.w, x1 = spot.screen.x - size / 2, y1 = spot.screen.y - size * 0.8;
        const peak = Math.min(from.y, y1) - 120;
        fly.animate([
          { transform: `translate(${from.x}px, ${from.y}px) scale(1)` },
          { transform: `translate(${(from.x + x1) / 2}px, ${peak}px) scale(.75)`, offset: 0.45 },
          { transform: `translate(${x1}px, ${y1}px) scale(.3)`, opacity: 0.6 },
        ], { duration: 650, easing: 'cubic-bezier(.4,0,.7,1)' }).finished.then(() => { fly.remove(); world.release(u.id, spot); });
      } else if (h.held) world.release(u.id);
      card.classList.add('out');
      setTimeout(() => { helloEl.innerHTML = ''; nextHello(); }, hellos.length ? 350 : 700);
    }, showMs);
  }

  // ---- how to play: slides up on the clock so every window agrees ----
  const howto = root.querySelector('.howto');
  setInterval(() => {
    const t = (Date.now() - HOW_TO_PLAY.offsetMs) % HOW_TO_PLAY.everyMs;
    howto.classList.toggle('show', t >= 0 && t < HOW_TO_PLAY.showMs);
  }, 250);
}

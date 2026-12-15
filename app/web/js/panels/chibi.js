// Chibi world pane: the 3D meadow with a villain in the middle and the buddies of active viewers.
// Everyone's sprites hit the villain; when its HP is gone there's a K.O., it goes poof, and the next
// villain arrives after a 5 second wait. On top, kept small: the villain's HP bar, a small name over every buddy (a bigger chip with +sprites over
// whoever just helped), one banner at a time for big moments, the how-to-play sheet that slides up now
// and then, and the spotlight: every 15s the camera follows one viewer's buddy for 5s with their stats.
import { on } from '../client.js';
import { icon } from '../icons.js';
import { esc, short, spmMeter } from '../util.js';
import { HOW_TO_PLAY, SPOTLIGHT } from '../windows.js';
import { ChibiWorld } from '../three/world.js';
import { buddyImg, centralPortrait } from '../three/portrait.js';
import { play, soundFor, soundChip } from '../sfx.js'; // the game's sound effects play from this pane only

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
      <div class="evowin"><div class="ew-pics"><span class="ew-now"></span></div><div class="ew-lbl"></div></div>
      <div class="dmg"></div>
      <div class="ko"><div class="ko-big"></div><div class="ko-sub"></div></div>
      <div class="banner"></div>
      <div class="hello"></div>
      <div class="names"></div>
      <div class="tags"></div>
      <div class="spot">
        <div class="sp-head"><div class="sp-k">${icon('star')} Spotlight</div><div class="sp-n"><b></b><span class="cg-chip"></span></div>
          <div class="sp-rate"></div></div>
        <div class="sp-card sp-power"></div>
        <div class="sp-card sp-stones"></div>
        <div class="sp-ups"></div>
      </div>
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
        <div class="ht-foot">Every sprite hits the villain. Beat it together!</div>
      </div>
      <div class="nogl">This pane needs 3D (WebGL). Try Chrome or Safari.</div>
    </div>
    <style>
      .world-panel { background: linear-gradient(#cfeaf6 0%, #e8f5f3 38%, #fff4df 70%, #fde9cf 100%); }
      .world-panel .world { position: absolute; inset: 0; width: 100%; height: 100%; }
      .world-panel .hud { position: absolute; left: 0; right: 0; top: 26px; display: flex; flex-direction: column; align-items: center; gap: 10px; z-index: 3; pointer-events: none; }
      .world-panel .stage { font-size: 46px; -webkit-text-stroke-width: 10px; color: #f3e6ff; }
      .world-panel .grow { width: 320px; height: 22px; }
      .world-panel .grow > i { background: linear-gradient(90deg, #ff6f7d, #ff9d82); transition: width .25s; }
      .world-panel .grow.low > i { animation: cg-low .7s ease-in-out infinite alternate; }
      @keyframes cg-low { to { filter: brightness(1.25); } }
      /* damage numbers popping off the villain */
      .world-panel .dmg { position: absolute; inset: 0; z-index: 4; pointer-events: none; }
      .world-panel .dn { position: absolute; left: 0; top: 0; font: 700 26px var(--font); color: #ff5a6e; -webkit-text-stroke: 5px var(--paper); paint-order: stroke;
        animation: cg-dmg .9s ease-out forwards; white-space: nowrap; }
      @keyframes cg-dmg { 0% { opacity: 0; translate: 0 6px; scale: .6; } 15% { opacity: 1; scale: 1.15; } 100% { opacity: 0; translate: 0 -54px; scale: 1; } }
      /* K.O. and "a new enemy is arriving" */
      .world-panel .ko { position: absolute; left: 0; right: 0; top: 300px; z-index: 7; display: grid; justify-items: center; gap: 8px; pointer-events: none; opacity: 0; transition: opacity .3s; }
      .world-panel .ko.show { opacity: 1; }
      .world-panel .ko-big { font: 800 96px var(--font); line-height: 1; color: #ffd25e; -webkit-text-stroke: 14px var(--ink); paint-order: stroke; letter-spacing: 2px; }
      .world-panel .ko.arrive { top: 250px; }
      .world-panel .ko.arrive .ko-big { font-size: 84px; color: #f3e6ff; }
      .world-panel .ko.appear .ko-big { font-size: 50px; color: #f3e6ff; -webkit-text-stroke-width: 10px; }
      .world-panel .ko-big.pop { animation: cg-ko .6s cubic-bezier(.3,1.8,.5,1); }
      @keyframes cg-ko { 0% { transform: scale(.3) rotate(-8deg); } 100% { transform: none; } }
      .world-panel .ko-sub { font-size: 24px; font-weight: 700; color: var(--ink); background: rgba(255, 250, 240, 0.94); padding: 6px 20px; border: 3px solid var(--ink); border-radius: 999px; box-shadow: var(--lift); }
      .world-panel .ko-sub:empty { display: none; }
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
      .world-panel .tags { position: absolute; inset: 0; z-index: 5; pointer-events: none; }
      /* everyone's name, always: small, so 100 of them still leave the chibis visible */
      .world-panel .names { position: absolute; inset: 0; z-index: 4; pointer-events: none; --nm: 15px; transition: opacity .3s; }
      .world-panel .names.off { opacity: 0; }
      .world-panel .nm { position: absolute; left: 0; top: 0; padding: 0 6px; max-width: 104px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
        font-size: var(--nm); font-weight: 600; line-height: 1.4; color: var(--ink); background: rgba(255, 250, 240, 0.8);
        border: 1.5px solid rgba(74, 52, 40, 0.45); border-radius: 999px; will-change: transform; }
      .world-panel .nm.hide { display: none; }
      /* spotlight: one viewer up close with their numbers */
      .world-panel .spot { position: absolute; inset: 0; z-index: 5; pointer-events: none; opacity: 0; transition: opacity .35s; }
      .world-panel .spot.show { opacity: 1; }
      .world-panel .sp-head { position: absolute; left: 0; top: 0; display: grid; justify-items: center; gap: 6px; will-change: transform; }
      .world-panel .sp-k { font-size: 16px; font-weight: 700; color: #c98714; display: flex; align-items: center; gap: 4px; background: rgba(255, 250, 240, 0.92); padding: 1px 10px; border-radius: 999px; }
      .world-panel .sp-k .cg-icon { width: 16px; height: 16px; }
      .world-panel .sp-n { display: flex; align-items: center; gap: 8px; padding: 5px 8px 5px 16px; background: var(--paper); border: 3px solid var(--ink); border-radius: 999px; box-shadow: var(--lift); }
      .world-panel .sp-n b { font-size: 26px; font-weight: 700; max-width: 300px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .world-panel .sp-n .cg-chip { font-size: 16px; background: #e4f5d8; }
      .world-panel .sp-rate { display: grid; gap: 4px; width: 300px; padding: 5px 14px 7px; background: rgba(255, 250, 240, 0.95); border: 2.5px solid var(--ink); border-radius: 18px; box-shadow: var(--lift); }
      .world-panel .sp-r1 { display: flex; align-items: baseline; justify-content: center; gap: 6px; font-size: 17px; font-weight: 600; color: var(--ink-2); }
      .world-panel .sp-r1 .num { font-size: 30px; font-weight: 700; color: var(--ink); line-height: 1.1; }
      .world-panel .sp-r1 .cg-icon { width: 22px; height: 22px; align-self: center; }
      .world-panel .sp-r1 small { font-size: 14px; }
      .world-panel .sp-tot { text-align: center; font-size: 15px; font-weight: 500; color: var(--ink-2); }
      .world-panel .sp-tot b { color: var(--ink); font-weight: 700; }
      .world-panel .sp-card { position: absolute; top: 0; width: 150px; padding: 9px 12px 10px; background: rgba(255, 250, 240, 0.95); border: 2.5px solid var(--ink); border-radius: 18px; box-shadow: var(--lift); }
      .world-panel .sp-power { left: 14px; }
      .world-panel .sp-stones { right: 14px; }
      .world-panel .sp-card h4 { margin: 0 0 5px; font-size: 17px; font-weight: 700; display: flex; align-items: center; gap: 5px; }
      .world-panel .sp-card h4 .cg-icon { width: 20px; height: 20px; }
      .world-panel .sp-card div { display: flex; align-items: center; gap: 5px; font-size: 16px; font-weight: 500; color: var(--ink-2); line-height: 1.5; }
      .world-panel .sp-card div b { color: var(--ink); font-weight: 700; }
      .world-panel .sp-card div.on b { color: #2f8f3a; }
      .world-panel .sp-card .cg-icon { width: 17px; height: 17px; }
      .world-panel .sp-ups { position: absolute; left: 14px; right: 14px; bottom: 26px; display: flex; flex-wrap: wrap; justify-content: center; gap: 7px; }
      .world-panel .sp-ups .cg-chip { font-size: 17px; background: rgba(255, 250, 240, 0.95); border: 2px solid var(--ink); }
      .world-panel .sp-ups .cg-chip .cg-icon { width: 18px; height: 18px; }
      .world-panel .sp-ups .cg-chip.on { background: #e4f5d8; }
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
      /* the villain now, and which one of the 20 it is */
      .world-panel .evowin { position: absolute; left: 14px; top: 14px; z-index: 3; width: 92px; padding: 6px 6px 7px; background: rgba(255, 250, 240, 0.92);
        border: 3px solid var(--ink); border-radius: 20px; box-shadow: var(--lift); text-align: center; pointer-events: none; }
      .world-panel .ew-pics { display: flex; align-items: center; justify-content: center; gap: 2px; }
      .world-panel .ew-pics img { width: 64px; height: 64px; display: block; }
      .world-panel .evowin.gone .ew-pics img { filter: brightness(0) opacity(.45); }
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
  soundChip(root.querySelector('.world-panel')); // until this window is clicked once, the browser keeps it silent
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
  let cards = new Map(); // recent viewers' cards from the server (sprites/min, power, stones, upgrades)
  let spotId = null;
  const evowin = root.querySelector('.evowin');
  let evoShown = -1;
  const showEvolution = (st) => {
    if (st.index === evoShown) return;
    const first = evoShown < 0;
    evoShown = st.index;
    const u = centralPortrait(st.index, 128);
    evowin.querySelector('.ew-now').innerHTML = u ? `<img src="${u}" alt="">` : '';
    evowin.querySelector('.ew-lbl').innerHTML = `Enemy <b>${st.step + 1}</b>/${st.count}${st.round ? `<br>round ${st.round + 1}` : ''}`;
    if (!first) replayClass(evowin, 'pop');
  };
  // the villain's HP (1K for the first 5, then 5K, then 10K: server config hpTiers), counting down as everyone's sprites hit it
  let shown = null; // the villain the HUD shows (it keeps showing the beaten one during the K.O.)
  let lastSt = null;
  let koPhase = null, koCount = -1, koHide = 0; // the K.O. show (declared before the first state arrives)
  const showVillain = (st) => {
    const per = st.nextAt - st.at;
    const left = Math.max(0, Math.round(per * (1 - st.progress)));
    stageEl.textContent = st.name;
    bar.style.width = `${((1 - st.progress) * 100).toFixed(1)}%`;
    meter.classList.toggle('low', st.progress > 0.75);
    sub.innerHTML = `${icon('heart')} <b class="num">${short(left)}</b> / ${short(per)} HP`;
    world.setHp(1 - st.progress);
    aim(1 - st.progress);
    showEvolution(st);
    shown = st;
  };
  on('state', (s) => {
    const st = s.community.stage;
    const beaten = lastSt && st.index > lastSt.index;
    const defeated = beaten ? lastSt.name : null;
    lastSt = st;
    world.setStage(st.index);
    if (beaten && koPhase === null) startKoHud(defeated);
    if (koPhase === null) showVillain(st);
    world.syncBuddies(s.rates?.active || []);
    cards = new Map((s.cards || []).map((v) => [v.id, v]));
    if (spotId) fillSpot(cards.get(spotId));
  });

  // ---- K.O. -> poof -> "a new enemy is arriving" (5s) -> the new one appears ----
  const koEl = root.querySelector('.ko');
  const koBig = koEl.querySelector('.ko-big'), koSub = koEl.querySelector('.ko-sub');
  const koShow = (cls, big, subHtml) => {
    clearTimeout(koHide);
    koEl.className = `ko show ${cls}`;
    koBig.textContent = big;
    koSub.innerHTML = subHtml;
    replayClass(koBig, 'pop');
  };
  function startKoHud(name) {
    koPhase = 'ko';
    if (spotId) endSpot(); // everyone should see the K.O.
    stageEl.textContent = name;
    bar.style.width = '0%';
    sub.innerHTML = `${icon('heart')} <b class="num">0</b> HP`;
    koShow('', 'K.O.!', `<b>${esc(name)}</b> is defeated!`);
    play('ko');
  }
  world.onKo = (phase, left) => {
    if (phase === 'ko') { if (koPhase === null) startKoHud(shown?.name || ''); return; }
    if (phase === 'poof') { play('poof'); return; }
    if (phase === 'arrive') {
      const n = Math.ceil(left);
      if (koPhase !== 'arrive') {
        koPhase = 'arrive';
        stageEl.textContent = '???';
        bar.style.width = '0%';
        sub.textContent = 'A new enemy is arriving…';
        evowin.classList.add('gone');
      }
      if (n !== koCount && n > 0) { koCount = n; koShow('arrive', String(n), 'A new enemy is arriving…'); if (n <= 3) play('tick'); }
      return;
    }
    if (phase === 'appear') {
      koPhase = null; koCount = -1;
      evowin.classList.remove('gone');
      if (lastSt) showVillain(lastSt);
      play('appear');
      koShow('appear', `${lastSt?.name || ''} appears!`, lastSt ? `Enemy <b>${lastSt.step + 1}</b> of ${lastSt.count} · attack it with your taps!` : '');
      koHide = setTimeout(() => koEl.classList.remove('show'), 2200);
    }
  };

  // ---- damage numbers: everyone's sprites add up and pop off the villain a few times a second ----
  const dmgEl = root.querySelector('.dmg');
  let dmg = 0;
  setInterval(() => {
    if (!dmg) return;
    const n = dmg; dmg = 0;
    if (koPhase !== null || world.spot.w > 0 || document.hidden) return;
    const p = world.centralHead();
    if (!p || !p.visible) return;
    const el = document.createElement('div');
    el.className = 'dn';
    el.textContent = `-${short(n)}`;
    el.style.left = `${(p.x - 30 + (Math.random() - 0.5) * 140).toFixed(0)}px`;
    el.style.top = `${(p.y + 20 + Math.random() * 60).toFixed(0)}px`;
    dmgEl.append(el);
    setTimeout(() => el.remove(), 950);
    while (dmgEl.childElementCount > 8) dmgEl.firstElementChild.remove();
  }, 320);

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
  const namesEl = root.querySelector('.names');
  const names = new Map(); // viewer id -> its small name tag
  let nmSize = 15;
  let arrived = 0, bump = 0;
  world.onFrame = () => {
    const now = performance.now();
    const spotOn = world.spot.w > 0.05;
    for (const [id, t] of tags) {
      if (now > t.until + 400) { t.el.remove(); tags.delete(id); continue; }
      const p = world.headOf(id);
      if (!p || spotOn) { t.el.classList.add('hide'); continue; }
      t.el.classList.toggle('hide', now > t.until);
      if (!t.w) t.w = t.el.offsetWidth || 120;
      const x = Math.min(W - 10 - t.w / 2, Math.max(10 + t.w / 2, p.x));
      const y = Math.min(H - 10, Math.max(TOP_SAFE, p.y));
      t.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
    }
    // every buddy's name, just above its head (hidden while its +sprites chip shows, and during the spotlight)
    namesEl.classList.toggle('off', spotOn);
    if (!spotOn) {
      const fs = Math.round(15 - Math.min(3, (world.field.k - 1) * 3));
      if (fs !== nmSize) { nmSize = fs; namesEl.style.setProperty('--nm', `${fs}px`); }
      const seen = new Set();
      // In a crowd, names that would sit on top of each other take turns: whoever helped most recently
      // goes first, and a name that would mostly cover one already placed waits (its +sprites chip still shows).
      const placed = [];
      const field = world.onField().sort((a, b) => b.active - a.active);
      for (const u of field) {
        seen.add(u.id);
        let el = names.get(u.id);
        if (!el) { el = document.createElement('div'); el.className = 'nm'; namesEl.append(el); names.set(u.id, el); }
        if (el.textContent !== u.nickname) { el.textContent = u.nickname; el._w = 0; }
        const tag = tags.get(u.id);
        let show = u.y >= 120 && !(tag && now < tag.until);
        if (show) {
          if (!el._w || el._fs !== nmSize) { el.classList.remove('hide'); el._w = el.offsetWidth || 80; el._h = el.offsetHeight || 20; el._fs = nmSize; }
          const r = { l: u.x - el._w / 2, r: u.x + el._w / 2, t: u.y - 3 - el._h, b: u.y - 3 };
          const area = (r.r - r.l) * (r.b - r.t);
          show = !placed.some((o) => Math.max(0, Math.min(r.r, o.r) - Math.max(r.l, o.l)) * Math.max(0, Math.min(r.b, o.b) - Math.max(r.t, o.t)) > area * 0.2);
          if (show) placed.push(r);
        }
        el.classList.toggle('hide', !show);
        if (!show) continue;
        el.style.transform = `translate(${u.x.toFixed(1)}px, ${(u.y - 3).toFixed(1)}px) translate(-50%, -100%)`;
        el.style.zIndex = Math.round(u.y); // nearer buddies' names on top
      }
      for (const [id, el] of names) if (!seen.has(id)) { el.remove(); names.delete(id); }
    }
    if (spotId) placeSpot();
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
    const snd = soundFor(f);
    if (snd) play(snd);
    if (f.kind === 'gain') dmg += f.amount || 0;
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
  let helloCut = null;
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
    if (howto.classList.contains('show') || world.spot.w > 0) { setTimeout(nextHello, 400); return; } // wait for the how-to sheet / spotlight
    const h = hellos.shift();
    const u = h.user, lv = u.lv || 1;
    helloEl.innerHTML = `<div class="hl"><div class="hl-pic">${buddyImg(u.id, 124, 'buddy', lv)}</div><div>
      <div class="hl-k">${h.isNew ? 'A new keeper joined!' : 'Welcome back!'}</div>
      <div class="hl-n"></div>
      <div class="hl-l"><span class="cg-chip">${icon('star')} Level ${lv}</span>${h.isNew ? '<span>here is your chibi</span>' : ''}</div></div></div>`;
    helloEl.querySelector('.hl-n').textContent = u.nickname;
    const card = helloEl.firstElementChild;
    if (h.held) { // their first sprites pop out of the picture on the card
      const im = card.querySelector('.buddy');
      if (im) requestAnimationFrame(() => { if (!helloEl.contains(card)) return; const r = paneXY(im); world.setCardSpot(u.id, { x: r.x + r.w / 2, y: r.y + r.w * 0.35 }); });
    }
    const showMs = hellos.length >= 2 ? 1500 : 2600;
    const finish = (quick = false) => {
      helloCut = null;
      world.setCardSpot(u.id, null);
      const pic = card.querySelector('.hl-pic');
      const img = pic.querySelector('.buddy');
      if (h.held && !quick && img && img.tagName === 'IMG') {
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
    };
    const timer = setTimeout(finish, showMs);
    helloCut = () => { clearTimeout(timer); finish(true); }; // the spotlight is starting: land now, no fly-in
  }

  // ---- spotlight: every 15s the camera follows one viewer's buddy for 5s, with their numbers ----
  // It picks someone on the island who helped recently, taking turns (whoever had it longest ago goes next).
  const spotted = new Map(); // viewer id -> when they last had the spotlight
  const spotEl = root.querySelector('.spot');
  const spHead = spotEl.querySelector('.sp-head');
  const spCards = [spotEl.querySelector('.sp-power'), spotEl.querySelector('.sp-stones')];
  const pickSpot = () => {
    const can = world.spotCandidates().filter((id) => cards.has(id));
    if (!can.length) return null;
    can.sort((a, b) => (spotted.get(a) || 0) - (spotted.get(b) || 0) || (cards.get(b).spm || 0) - (cards.get(a).spm || 0));
    return can[0];
  };
  const POWER_TIERS = ['generic', 'common', 'rare', 'epic', 'legendary'];
  const fillSpot = (v) => {
    if (!v) return;
    spHead.querySelector('.sp-n b').textContent = v.nickname;
    spHead.querySelector('.sp-n .cg-chip').innerHTML = `${icon('star')} Lv ${v.lv || 1}`;
    const spm = v.spm || 0;
    const rate = `<div class="sp-r1">${icon('sprite')}<span class="num">${short(spm)}</span> a minute <small>· ${short(Math.round(spm / 60))} a second</small></div>
      ${spmMeter(v.spmTier)}
      <div class="sp-tot"><b>${short(v.lifetimeSprites || 0)}</b> sprites thrown at villains in total</div>`;
    const rateEl = spHead.querySelector('.sp-rate');
    if (rateEl.innerHTML !== rate) rateEl.innerHTML = rate;
    const lv = v.levels || {};
    const html = [
      `<h4>${icon('like')} Power</h4>
       <div>1 tap = <b>${short(v.tapPower ?? v.likeMult)}</b> ${icon('sprite')}</div>
       <div class="${v.combo > 1 ? 'on' : ''}">${icon('combo')} combo <b>${v.combo}×</b></div>
       <div class="${v.shareActive ? 'on' : ''}">${icon('share')} share <b>${v.shareMult}×</b></div>
       <div>${icon('idle')} idle <b>${v.idlePerMin ? `${short(v.idlePerMin)}/min` : 'off'}</b></div>`,
      `<h4>${icon('stone')} Stones</h4>
       <div><b>${short(v.upgradeStones || 0)}</b> upgrade</div>
       ${POWER_TIERS.filter((t) => v.power?.[t]).map((t) => `<div>${icon(`power-${t}`)} <b>${short(v.power[t])}</b> ${t}</div>`).join('') || '<div>no power stones yet</div>'}`,
    ];
    spCards.forEach((el, i) => { if (el.innerHTML !== html[i]) el.innerHTML = html[i]; });
    const ups = `
      <span class="cg-chip">${icon('like')} Taps Lv ${lv.like || 0}</span>
      <span class="cg-chip">${icon('idle')} Idle Lv ${lv.idle || 0}</span>
      <span class="cg-chip">${icon('share')} Share Lv ${lv.share || 0}</span>
      ${v.following ? `<span class="cg-chip on">${icon('follow')} follower</span>` : ''}
      ${v.evolutionCount ? `<span class="cg-chip on">${icon('evo')} evolved ×${v.evolutionCount}</span>` : ''}`;
    const upsEl = spotEl.querySelector('.sp-ups');
    if (upsEl.innerHTML !== ups) upsEl.innerHTML = ups;
  };
  // the name and rate sit above the buddy's head; the two cards flank it
  const placeSpot = () => {
    const p = world.headOf(spotId);
    if (!p) return;
    const w = spHead.offsetWidth || 260, h = spHead.offsetHeight || 120;
    const x = Math.min(W - 10 - w / 2, Math.max(10 + w / 2, p.x));
    const y = Math.max(282, p.y - h - 6); // below the banner spot, so a big moment never covers the name
    spHead.style.transform = `translate(${(x - w / 2).toFixed(1)}px, ${y.toFixed(1)}px)`;
    const cy = Math.min(H - 330, Math.max(y + h + 14, p.y + 40));
    for (const el of spCards) el.style.transform = `translateY(${cy.toFixed(1)}px)`;
  };
  const endSpot = () => {
    spotId = null;
    world.focus(null);
    spotEl.classList.remove('show');
  };
  setInterval(() => {
    const t = (Date.now() - SPOTLIGHT.offsetMs) % SPOTLIGHT.everyMs;
    const due = t >= 0 && t < SPOTLIGHT.showMs;
    if (spotId && (!due || world.spot.id !== spotId)) endSpot();
    else if (!spotId && due && t < 1000 && !howto.classList.contains('show') && koPhase === null) {
      const id = pickSpot();
      if (id && world.focus(id)) {
        helloCut?.();
        spotId = id;
        spotted.set(id, Date.now());
        fillSpot(cards.get(id));
        spotEl.classList.add('show');
      }
    }
  }, 250);

  // ---- how to play: slides up on the clock so every window agrees ----
  const howto = root.querySelector('.howto');
  setInterval(() => {
    const t = (Date.now() - HOW_TO_PLAY.offsetMs) % HOW_TO_PLAY.everyMs;
    howto.classList.toggle('show', t >= 0 && t < HOW_TO_PLAY.showMs && !spotId && world.spot.w === 0 && koPhase === null); // never over the spotlight or a K.O.
  }, 250);
}

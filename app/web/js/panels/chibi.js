// The central chibi: grows through stages from everyone's sprites combined.
import { on } from '../client.js';
import { art, chibiPlaceholder, assetUrl, icon, buddyUrl } from '../assets.js';
import { esc, short } from '../util.js';
import { mount as mountAlerts } from './toast.js';
import { HOW_TO_PLAY } from '../windows.js';

export function mount(root) {
  const bg = assetUrl('backgrounds/chibi-scene');
  root.innerHTML = `
    <div class="cg-panel chibi-panel">
      <div class="scene" style="${bg ? `background-image:url(${bg})` : ''}">
        ${bg ? '' : `<div class="sun"></div><div class="cloud c1"></div><div class="cloud c2"></div><div class="hill"></div>`}
        <div class="stage-name cg-title leaf"></div>
        <div class="chibi-wrap"><div class="chibi"></div><div class="shadow"></div></div>
        <div class="alerts"></div>
        <div class="friends"></div>
        <div class="sparkles"></div>
        <div class="howto">
          <div class="ways">${[['like', 'Tap'], ['comment', 'Chat'], ['share', 'Share'], ['follow', 'Follow'], ['gift', 'Gift']].map(([i, t]) => `<span>${icon(i)}${t}</span>`).join('')}<b>= ${icon('sprite')} sprites!</b></div>
          <div class="cmds">${[['#usemulti 1', 'boost likes'], ['#useidle 1', 'idle earning'], ['#useshare 1', 'share boost'], ['#profile', 'your card'], ['#evolve like', 'at 1M sprites']].map(([c, t]) => `<span><code>${c}</code> ${t}</span>`).join('')}</div>
        </div>
      </div>
      <div class="foot">
        <div class="cg-bar leaf"><i></i><span></span></div>
        <div class="next cg-muted"></div>
      </div>
    </div>
    <style>
      .chibi-panel .scene { position: relative; flex: 1; background: linear-gradient(#ffd99a 0%, #ffe9bf 40%, #cfe9a8 62%, #a9d483 100%); background-size: cover; background-position: center 70%; overflow: hidden; }
      .chibi-panel .sun { position: absolute; right: 60px; top: 70px; width: 90px; height: 90px; border-radius: 50%; background: #ffe27a; box-shadow: 0 0 0 14px rgba(255,226,122,.35); }
      .chibi-panel .cloud { position: absolute; height: 36px; background: #fff; border-radius: 40px; opacity: .9; }
      .chibi-panel .cloud.c1 { width: 120px; left: 40px; top: 90px; } .chibi-panel .cloud.c2 { width: 90px; right: 150px; top: 150px; }
      .chibi-panel .hill { position: absolute; left: -10%; right: -10%; bottom: -120px; height: 260px; background: #9fd07a; border-radius: 50%; border-top: 5px solid #7fb35d; }
      .chibi-panel .stage-name { position: absolute; left: 50%; top: 6px; translate: -50% 0; z-index: 3; font-size: 32px; }
      .chibi-panel .alerts { position: absolute; left: 12px; right: 12px; top: 74px; height: 130px; z-index: 6; pointer-events: none; }
      .chibi-panel .chibi-wrap { position: absolute; left: 50%; bottom: 90px; width: 380px; transform: translateX(-50%); z-index: 2; filter: drop-shadow(0 6px 0 rgba(90,58,34,.18)); }
      .chibi-panel .fly { position: absolute; width: 40px; height: 40px; animation: cg-heart 1.6s ease-out forwards; }
      .chibi-panel .fly .cg-icon { width: 100%; height: 100%; }
      .chibi-panel .shout { position: absolute; left: 50%; bottom: 330px; z-index: 7; display: flex; align-items: center; gap: 10px; padding: 6px 18px 6px 8px;
        background: #fff6e0; border: 4px solid var(--cg-ink); border-radius: 999px; box-shadow: 0 5px 0 rgba(90,58,34,.3); white-space: nowrap;
        animation: cg-shout 3.2s ease-out forwards; }
      .chibi-panel .shout .who-pic { width: 58px; height: 58px; flex: none; }
      .chibi-panel .shout .who-pic img, .chibi-panel .shout .who-pic .cg-icon { width: 100%; height: 100%; object-fit: contain; }
      .chibi-panel .shout .amt { display: flex; align-items: center; gap: 4px; font-size: 38px; font-weight: 700; line-height: 1; color: #fff;
        -webkit-text-stroke: 6px var(--cg-ink); paint-order: stroke fill; }
      .chibi-panel .shout .amt .cg-icon { width: 34px; height: 34px; }
      .chibi-panel .shout .who { font-size: 20px; font-weight: 700; max-width: 330px; overflow: hidden; text-overflow: ellipsis; }
      .chibi-panel .shout .why { font-size: 14px; font-weight: 600; opacity: .75; }
      @keyframes cg-shout { 0% { transform: translate(-50%, 40px) scale(.5); opacity: 0; } 12% { transform: translate(-50%, 0) scale(1.08); opacity: 1; }
        20% { transform: translate(-50%, -6px) scale(1); } 80% { opacity: 1; } 100% { transform: translate(-50%, -150px) scale(.95); opacity: 0; } }
      .chibi-panel .foot .cg-bar { height: 32px; }
      .chibi-panel .foot .cg-bar span { font-size: 17px; }
      .chibi-panel .chibi { animation: cg-bob 2.6s ease-in-out infinite; transform-origin: 50% 100%; }
      .chibi-panel .chibi.hop { animation: cg-hop .6s ease-out; }
      .chibi-panel .chibi img, .chibi-panel .chibi svg { width: 100%; display: block; }
      .chibi-panel .shadow { width: 60%; height: 22px; margin: -14px auto 0; border-radius: 50%; background: rgba(60,90,30,.28); }
      .chibi-panel .sparkles { position: absolute; inset: 0; pointer-events: none; z-index: 4; }
      .chibi-panel .sparkle { position: absolute; width: 26px; height: 26px; animation: cg-twinkle 1s ease-out forwards; }
      .chibi-panel .gain { position: absolute; font-weight: 700; font-size: 34px; color: #fff; -webkit-text-stroke: 5px var(--cg-ink); paint-order: stroke fill; animation: cg-float-up 1.4s ease-out forwards; white-space: nowrap; }
      .chibi-panel .friends { position: absolute; inset: 0; pointer-events: none; z-index: 3; }
      .chibi-panel .friend { position: absolute; width: 92px; transition: left 3s linear, opacity .5s; animation: cg-pop-in .5s ease-out; }
      .chibi-panel .friend .body { transform-origin: 50% 100%; }
      .chibi-panel .friend.walk .body { animation: cg-waddle .45s ease-in-out infinite; }
      .chibi-panel .friend.hop .body { animation: cg-hop .55s ease-out; }
      .chibi-panel .friend img { width: 100%; display: block; filter: drop-shadow(0 4px 0 rgba(60,90,30,.3)); transition: transform .2s; }
      .chibi-panel .friend.left img { transform: scaleX(-1); }
      .chibi-panel .friend .tag { position: absolute; left: 50%; bottom: 100%; translate: -50% 4px; white-space: nowrap; max-width: 140px; overflow: hidden; text-overflow: ellipsis;
        font-size: 16px; font-weight: 700; color: #fff; -webkit-text-stroke: 4px var(--cg-ink); paint-order: stroke fill; }
      .chibi-panel .friend.gone { opacity: 0; }
      @keyframes cg-waddle { 0%, 100% { transform: rotate(-5deg) translateY(0); } 50% { transform: rotate(5deg) translateY(-5px); } }
      .chibi-panel .howto { position: absolute; left: 10px; right: 10px; bottom: 8px; z-index: 8; padding: 8px 14px 10px;
        background: rgba(255, 246, 224, .96); border: 4px solid var(--cg-ink); border-radius: 22px; box-shadow: 0 5px 0 rgba(90,58,34,.3);
        transform: translateY(130%); transition: transform .6s cubic-bezier(.3,1.3,.5,1); }
      .chibi-panel .howto.show { transform: translateY(0); }
      .chibi-panel .howto .ways { display: flex; align-items: center; justify-content: space-between; font-weight: 700; font-size: 15px; }
      .chibi-panel .howto .ways span { display: flex; flex-direction: column; align-items: center; }
      .chibi-panel .howto .ways .cg-icon { width: 34px; height: 34px; }
      .chibi-panel .howto .ways b { font-size: 18px; }
      .chibi-panel .howto .cmds { display: grid; grid-template-columns: 1fr 1fr; gap: 3px 10px; margin-top: 6px; font-size: 14px; font-weight: 600; }
      .chibi-panel .howto code { font-family: inherit; font-weight: 700; background: #fff; border: 3px solid var(--cg-ink); border-radius: 9px; padding: 0 6px; }
      .chibi-panel .foot { padding: 12px 22px 18px; background: var(--cg-cream); border-top: 5px solid var(--cg-ink); }
      .chibi-panel .next { margin-top: 6px; text-align: center; font-size: 18px; font-weight: 600; }
    </style>`;

  // only the big moments pop up here (evolutions, the chibi growing, gifts), one at a time
  mountAlerts(root.querySelector('.alerts'), { kinds: ['evolve', 'stage', 'gift'], maxQueue: 3 });

  // "How to play" slides up from the bottom now and then, on the clock so every window agrees
  const howto = root.querySelector('.howto');
  setInterval(() => {
    const t = (Date.now() - HOW_TO_PLAY.offsetMs) % HOW_TO_PLAY.everyMs;
    howto.classList.toggle('show', t >= 0 && t < HOW_TO_PLAY.showMs);
  }, 250);

  const chibi = root.querySelector('.chibi');
  const nameEl = root.querySelector('.stage-name');
  const bar = root.querySelector('.cg-bar i');
  const barLabel = root.querySelector('.cg-bar span');
  const next = root.querySelector('.next');
  const sparkles = root.querySelector('.sparkles');
  let stageShown = -1;
  let mood = 'calm';

  const draw = (stage) => {
    const slot = mood === 'happy' && assetUrl(`chibi/stage-${stage}-happy`) ? `chibi/stage-${stage}-happy` : `chibi/stage-${stage}`;
    chibi.innerHTML = art(slot, chibiPlaceholder(stage, mood));
  };

  on('state', (s) => {
    const st = s.community.stage;
    if (st.index !== stageShown) { stageShown = st.index; draw(st.index); }
    nameEl.textContent = st.name;
    bar.style.width = `${(st.progress * 100).toFixed(1)}%`;
    barLabel.textContent = st.nextAt ? `${short(s.community.totalSprites)} / ${short(st.nextAt)}` : `${short(s.community.totalSprites)} · max stage`;
    next.innerHTML = st.nextName ? `Next: <b>${esc(st.nextName)}</b> ${icon('sprite')}` : 'Fully grown!';
  });

  // ---- meadow friends: recently active viewers' chibi buddies wander around ----
  const friendsEl = root.querySelector('.friends');
  const friends = new Map();
  const wander = (f) => {
    clearTimeout(f.timer);
    const nx = 4 + Math.random() * 78;
    const dist = Math.abs(nx - f.x);
    f.el.classList.toggle('left', nx < f.x);
    f.el.classList.add('walk');
    f.el.style.transitionDuration = `${0.4 + dist / 12}s, .5s`;
    f.el.style.left = `${nx}%`;
    f.x = nx;
    f.timer = setTimeout(() => {
      f.el.classList.remove('walk');
      f.timer = setTimeout(() => wander(f), 1500 + Math.random() * 4000);
    }, (0.4 + dist / 12) * 1000);
  };
  const syncFriends = (list) => {
    if (!buddyUrl('x')) return;
    const ids = new Set(list.map((u) => u.id));
    for (const [id, f] of friends) {
      if (ids.has(id)) continue;
      clearTimeout(f.timer);
      f.el.classList.add('gone');
      setTimeout(() => f.el.remove(), 500);
      friends.delete(id);
    }
    list.forEach((u, i) => {
      if (friends.has(u.id)) return;
      const el = document.createElement('div');
      el.className = 'friend';
      el.innerHTML = `<div class="tag"></div><div class="body"><img src="${buddyUrl(u.id)}" alt=""></div>`;
      el.querySelector('.tag').textContent = u.nickname;
      const x = 4 + Math.random() * 78;
      el.style.left = `${x}%`;
      el.style.bottom = `${8 + (i % 4) * 16}px`;
      el.style.zIndex = String(10 - (i % 4));
      friendsEl.append(el);
      const f = { el, x, timer: 0 };
      friends.set(u.id, f);
      setTimeout(() => wander(f), 300 + Math.random() * 1500);
    });
  };
  on('state', (s) => syncFriends(s.rates?.active || []));
  const friendHop = (id) => {
    const f = friends.get(id);
    if (!f || f.el.classList.contains('hop')) return;
    f.el.classList.add('hop');
    setTimeout(() => f.el.classList.remove('hop'), 560);
  };

  let lastHop = 0;
  const hop = (happy = true) => {
    const now = performance.now();
    if (now - lastHop < 700) return;
    lastHop = now;
    if (happy && mood !== 'happy') { mood = 'happy'; draw(stageShown); setTimeout(() => { mood = 'calm'; draw(stageShown); }, 1600); }
    chibi.classList.remove('hop'); void chibi.offsetWidth; chibi.classList.add('hop');
  };
  const sparkle = () => {
    const el = document.createElement('div');
    el.className = 'sparkle';
    el.innerHTML = icon('sprite');
    el.style.left = `${15 + Math.random() * 70}%`;
    el.style.top = `${15 + Math.random() * 55}%`;
    sparkles.append(el);
    setTimeout(() => el.remove(), 1000);
  };
  const floatText = (text) => {
    const el = document.createElement('div');
    el.className = 'gain';
    el.textContent = text;
    el.style.left = `${30 + Math.random() * 40}%`;
    el.style.top = `${30 + Math.random() * 20}%`;
    sparkles.append(el);
    setTimeout(() => el.remove(), 1400);
  };

  // taps float little sprites up off the chibi (tapping the chibi earns sprites)
  let lastFly = 0;
  const flySprite = () => {
    const now = performance.now();
    if (now - lastFly < 120) return;
    lastFly = now;
    const el = document.createElement('div');
    el.className = 'fly';
    el.innerHTML = icon('sprite');
    el.style.left = `${35 + Math.random() * 30}%`;
    el.style.bottom = `${400 + Math.random() * 40}px`;
    el.style.setProperty('--dx', `${(Math.random() - 0.5) * 160}px`);
    el.style.setProperty('--rot', `${(Math.random() - 0.5) * 60}deg`);
    sparkles.append(el);
    setTimeout(() => el.remove(), 1600);
  };

  // like shout-outs: "+12.3K sprites, username" floats up off the chibi, one at a time
  const shoutQueue = [];
  let shouting = false;
  const nextShout = () => {
    const f = shoutQueue.shift();
    if (!f) { shouting = false; return; }
    shouting = true;
    const el = document.createElement('div');
    el.className = 'shout';
    const pic = buddyUrl(f.user.id);
    el.innerHTML = `<div class="who-pic">${pic ? `<img src="${pic}" alt="">` : icon('like')}</div>
      <div><div class="amt">+${short(f.sprites)} ${icon('sprite')}</div><div class="who"></div><div class="why">${short(f.likes)} taps!</div></div>`;
    el.querySelector('.who').textContent = f.user.nickname;
    sparkles.append(el);
    hop(true);
    for (let i = 0; i < 6; i++) setTimeout(sparkle, i * 80);
    setTimeout(() => el.remove(), 3200);
    setTimeout(nextShout, 2600);
  };
  const shout = (f) => {
    if (shoutQueue.length >= 4) shoutQueue.shift();
    shoutQueue.push(f);
    if (!shouting) nextShout();
  };

  let pending = 0, flushT = 0;
  on('fx', (f) => {
    if (f.user) friendHop(f.user.id);
    if (f.kind === 'gain') {
      pending += f.amount;
      if (f.reason === 'like') flySprite();
      else if (Math.random() < 0.6) sparkle();
      if (!flushT) flushT = setTimeout(() => { floatText(`+${short(pending)}`); pending = 0; flushT = 0; }, 500);
    }
    if (f.kind === 'likeShout') shout(f);
    if (['gift', 'follow', 'share', 'evolve', 'combo', 'stage'].includes(f.kind)) hop(true);
    if (f.kind === 'stage') for (let i = 0; i < 14; i++) setTimeout(sparkle, i * 60);
  });
}

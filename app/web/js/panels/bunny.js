// Pip, the AI helper bunny, as a full-screen overlay. austin puts this window on top of the whole LIVE and keys
// out the green, so Pip appears IN FRONT of every panel. Now and then Pip pops in from an edge of the screen
// (hops in from the left or right, peeks up from the bottom, drops in from the top), hops around the whole screen,
// answers the chat in a speech bubble with a chirpy voice, then leaves the same playful way. Chat brings Pip
// straight back. The server picks who to answer (one viewer every 5 seconds at most), see server/bunny.js.
//
// Green-screen safe: no shadow under Pip and no soft drop shadows, so nothing half-transparent sits on the green.
import * as THREE from 'three';
import { on } from '../client.js';
import { esc } from '../util.js';
import { Chibi, closeupSpec } from '../three/chibi.js';
import { DEFAULT_DESIGN } from '../three/parts.js';
import { chirp, boing, soundChip } from '../sfx.js';

// GUESS: Pip's look. A snow-white tall-eared bunny with a bow.
export const PIP_DESIGN = { ...DEFAULT_DESIGN, color: 'snow', ears: 'tall', top: 'none', eyes: 'shiny', mouth: 'cat', extra: 'bow', feet: 'paws' };
// GUESS: how long Pip stays and how long Pip is away (seconds) when nobody is chatting
const VISIT = [8, 16], AWAY = [15, 40], MAX_VISIT = 45;
const clip = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const rnd = (a, b) => a + Math.random() * (b - a);
const pickOne = (a) => a[Math.floor(Math.random() * a.length)];

export function mount(root) {
  // the pane's own size: 1080x1920 (a phone screen) on its own page; the whole canvas in the studio and preview
  const W = root.clientWidth || 1080, H = root.clientHeight || 1920;
  const k = Math.min(W, H) / 1080; // text and Pip scale with the screen
  root.innerHTML = `
    <div class="pip-overlay" style="--k:${k}">
      <canvas class="pip3d"></canvas>
      <div class="bubble"><div class="who"><b>Pip</b> · AI bunny</div><div class="q"></div><div class="say"></div></div>
    </div>
    <style>
      .pip-overlay { position: absolute; inset: 0; overflow: hidden; pointer-events: none; }
      .pip-overlay .pip3d { position: absolute; inset: 0; width: 100%; height: 100%; }
      .pip-overlay .bubble { position: absolute; left: 0; top: 0; width: max-content; max-width: calc(640px * var(--k)); min-width: calc(220px * var(--k));
        background: #fff; color: #5a3a22; border: calc(6px * var(--k)) solid #5a3a22; border-radius: calc(32px * var(--k));
        padding: calc(10px * var(--k)) calc(24px * var(--k)) calc(14px * var(--k)); opacity: 0; transform: scale(.85); transform-origin: var(--tail, 50%) 100%;
        transition: opacity .2s, transform .25s cubic-bezier(.3,1.6,.5,1); }
      .pip-overlay .bubble.below { transform-origin: var(--tail, 50%) 0%; }
      .pip-overlay .bubble.show { opacity: 1; transform: none; }
      .pip-overlay .bubble::after { content: ''; position: absolute; bottom: calc(-22px * var(--k)); left: var(--tail, 50%); margin-left: calc(-16px * var(--k));
        width: calc(30px * var(--k)); height: calc(30px * var(--k)); background: #fff; transform: rotate(45deg);
        border-right: calc(6px * var(--k)) solid #5a3a22; border-bottom: calc(6px * var(--k)) solid #5a3a22; }
      .pip-overlay .bubble.below::after { bottom: auto; top: calc(-22px * var(--k)); transform: rotate(225deg); }
      .pip-overlay .who { font-size: calc(22px * var(--k)); font-weight: 600; color: #b08d6c; }
      .pip-overlay .who b { color: #e06b95; }
      .pip-overlay .q { font-size: calc(24px * var(--k)); font-weight: 500; color: #9a7a5c; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: calc(590px * var(--k)); }
      .pip-overlay .q:empty { display: none; }
      .pip-overlay .say { font-size: calc(36px * var(--k)); font-weight: 700; line-height: 1.2; min-height: calc(43px * var(--k)); }
    </style>`;
  const panel = root.querySelector('.pip-overlay');
  const canvas = root.querySelector('.pip3d');
  const bubble = root.querySelector('.bubble');
  const qEl = bubble.querySelector('.q');
  const sayEl = bubble.querySelector('.say');
  soundChip(root);

  // ---------- the stage: one unit = one pixel, the screen's y going down ----------
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setClearColor(0x000000, 0);
  renderer.setSize(W, H, false);
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(0, W, 0, -H, 1, 6000);
  camera.position.set(0, 0, 3000);
  const sharpen = () => {
    const r = panel.getBoundingClientRect();
    if (r.width) renderer.setPixelRatio(Math.max(0.5, Math.min(2, (r.width / W) * (devicePixelRatio || 1))));
    renderer.setSize(W, H, false);
  };
  sharpen();
  addEventListener('resize', sharpen);

  const S = Math.min(W, H) * 0.19; // Pip is about 1.1 units tall: ~230px on a 1080-wide phone screen
  const pip = new Chibi(closeupSpec(PIP_DESIGN));
  pip.shadow.visible = false; // a see-through shadow would smudge the green screen
  const body = new THREE.Group(); // where Pip's feet are, in screen pixels
  body.scale.setScalar(S);
  body.rotation.x = 0.18; // seen a little from above, like the meadow
  body.add(pip.root);
  scene.add(body);
  const pos = { x: -400, y: H * 0.7 };
  const place = () => body.position.set(pos.x, -pos.y, 0);
  place();

  // where Pip may wander: anywhere on screen, with room above for the bubble
  const box = { x0: 0.14 * W, x1: 0.86 * W, y0: Math.max(0.3 * H, S * 2.4), y1: H - S * 0.25 };
  const spot = () => ({ x: rnd(box.x0, box.x1), y: rnd(box.y0, box.y1) });

  // ---------- a little plan of moves, done one after another ----------
  let plan = [];
  let state = 'away', nextVisit = performance.now() / 1000 + 2, leaveAt = 0, visitStart = 0;
  const face = (dx) => { pip.yawTarget = Math.abs(dx) < 5 ? 0 : Math.sign(dx) * 0.75; };
  function move(to, dur, ease = (u) => u, start, end) {
    let t0 = null, from;
    return (t) => {
      if (t0 === null) { t0 = t; from = { ...pos }; start?.(); }
      const u = Math.min(1, (t - t0) / dur), e = ease(u);
      pos.x = from.x + (to.x - from.x) * e;
      pos.y = from.y + (to.y - from.y) * e;
      if (u >= 1) end?.();
      return u >= 1;
    };
  }
  const HOP_S = (2 * Math.sqrt(2 * 22 * 0.5)) / 22; // how long one hop (height 0.5) stays in the air
  const hop = (to) => move(to, HOP_S, (u) => u, () => { face(to.x - pos.x); pip.hop(0.5); });
  function wait(s) { let end = null; return (t) => { if (end === null) { end = t + s; pip.yawTarget = 0; } return t >= end; }; }
  const call = (fn) => () => { fn(); return true; };
  /** Hop to a point, in hops of about one and a third body widths. */
  function hopTo(to) {
    let from = null, n = 1;
    for (let i = 1; i <= 12; i++) {
      plan.push((t) => {
        if (from === null) { from = { ...pos }; n = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / (S * 1.3))); }
        if (i > n) return true;
        const p = { x: from.x + ((to.x - from.x) * i) / n, y: from.y + ((to.y - from.y) * i) / n };
        plan[0] = hop(p);
        return plan[0](t);
      });
      plan.push((t) => (i > n ? true : (plan[0] = wait(rnd(0.08, 0.22)), plan[0](t))));
    }
  }

  function enter() {
    state = 'entering';
    visitStart = performance.now() / 1000;
    leaveAt = visitStart + rnd(...VISIT);
    const target = spot();
    const edge = pickOne(['left', 'right', 'bottom', 'top']);
    if (edge === 'left' || edge === 'right') {
      Object.assign(pos, { x: edge === 'left' ? -S : W + S, y: target.y });
      hopTo(target);
    } else if (edge === 'bottom') {
      // peeks up from below the screen, looks around, then hops out
      Object.assign(pos, { x: target.x, y: H + S * 1.4 });
      plan.push(move({ x: target.x, y: H - S * 0.05 }, 0.55, (u) => 1 - (1 - u) ** 3, () => { pip.yawTarget = 0; }));
      plan.push(call(() => pip.feel('surprised', 0.9)));
      plan.push(wait(0.7));
      hopTo({ x: target.x, y: Math.min(target.y, H - S * 0.7) });
    } else {
      // drops in from above and lands with a squish
      Object.assign(pos, { x: target.x, y: -S * 0.6 });
      plan.push(move(target, 0.75, (u) => u * u, () => { pip.yawTarget = 0; pip.feel('surprised', 1.2); }, () => { pip.kick(0.35); boing(); }));
      plan.push(wait(0.4));
    }
    plan.push(call(() => { state = 'roam'; pip.feel('joy', 1.2); }));
  }

  function leave() {
    state = 'leaving';
    const edge = pickOne(['left', 'right', 'bottom', 'top']);
    if (edge === 'left' || edge === 'right') hopTo({ x: edge === 'left' ? -S * 1.2 : W + S * 1.2, y: pos.y });
    else if (edge === 'bottom') {
      hopTo({ x: pos.x, y: H - S * 0.3 });
      plan.push(move({ x: pos.x, y: H + S * 1.5 }, 0.45, (u) => u * u));
    } else {
      // a big jump straight up and off the top
      plan.push(wait(0.25));
      plan.push(move({ x: pos.x, y: -S * 2 }, 0.6, (u) => u * u, () => { pip.kick(-0.25); boing(); }));
    }
    plan.push(call(() => { state = 'away'; nextVisit = performance.now() / 1000 + rnd(...AWAY); }));
  }

  // ---------- speaking ----------
  const queue = []; // replies waiting for Pip to be on screen (the newest 2 are kept)
  let typing = null, speaking = false, hideAt = 0;
  on('bunny', (say) => {
    queue.push({ ...say, at: performance.now() / 1000 });
    while (queue.length > 2) queue.shift();
  });
  function speak(say) {
    clearInterval(typing);
    const text = String(say.text || '');
    qEl.innerHTML = say.to ? `@${esc(clip(String(say.to.nickname || say.to.handle || 'friend'), 18))}: ${esc(say.q || '')}` : '';
    sayEl.textContent = '';
    bubble.classList.add('show');
    const voiceS = chirp(text);
    const perChar = Math.max(18, Math.min(60, ((voiceS || text.length * 0.04) * 1000) / Math.max(1, text.length)));
    let i = 0;
    typing = setInterval(() => {
      sayEl.textContent = text.slice(0, ++i);
      if (i >= text.length) clearInterval(typing);
    }, perChar);
    const now = performance.now() / 1000;
    hideAt = now + Math.max(4.5, (text.length * perChar) / 1000 + 3.2);
    leaveAt = Math.min(Math.max(leaveAt, hideAt + 3), visitStart + MAX_VISIT);
    speaking = true;
    pip.yawTarget = 0;
    pip.feel(/[?]/.test(text) ? 'surprised' : 'joy', 1.4);
    pip.hop(0.3);
  }

  // ---------- every frame ----------
  let last = performance.now();
  const head = new THREE.Vector3();
  function frame(ms) {
    const dt = Math.min(0.05, (ms - last) / 1000);
    last = ms;
    const t = ms / 1000;
    while (queue.length && t - queue[0].at > 20) queue.shift(); // too old to answer now

    if (speaking && t > hideAt) { speaking = false; bubble.classList.remove('show'); plan.push(wait(0.5)); }
    if (plan.length) {
      if (!speaking && plan[0](t)) plan.shift();
    } else if (state === 'away') {
      if (queue.length || t > nextVisit) enter();
    } else if (state === 'roam' && !speaking) {
      if (queue.length) speak(queue.shift());
      else if (t > leaveAt) leave();
      else { hopTo(spot()); plan.push(wait(rnd(0.8, 2.2))); }
    }

    pip.update(dt, t, null);
    place();
    body.visible = state !== 'away';

    // the bubble sits over Pip's head (under Pip near the top of the screen), kept on screen
    if (speaking) {
      pip.headPosition(head);
      const hx = head.x, hy = -head.y; // screen pixels
      const bw = bubble.offsetWidth, bh = bubble.offsetHeight;
      const below = hy - bh - 40 * k < 10;
      const left = THREE.MathUtils.clamp(hx - bw / 2, 10, W - bw - 10);
      const top = below ? pos.y + 26 * k : hy - bh - 30 * k;
      bubble.classList.toggle('below', below);
      bubble.style.left = `${left}px`;
      bubble.style.top = `${THREE.MathUtils.clamp(top, 10, H - bh - 10)}px`;
      bubble.style.setProperty('--tail', `${THREE.MathUtils.clamp(hx - left, 40 * k, bw - 40 * k)}px`);
    }

    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

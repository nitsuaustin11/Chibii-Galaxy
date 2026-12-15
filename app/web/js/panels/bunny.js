// Pip, the AI helper bunny, on its own phone-shaped green screen. austin opens it in a separate window, lays it over the LIVE and keys
// out the green, so Pip shows up IN FRONT of the panels. austin's rule: Pip only PEEKS in from the edges (a side,
// a corner or the top), tilted as if poking its face in from outside the window, and never walks into the screen,
// so it doesn't get in the way of the panels. A puffy tan cloud comes in with Pip, so the panels behind get a soft
// edge instead of a harsh cut. Pip answers the chat in a speech bubble with a chirpy voice, then ducks back out.
// Chat brings Pip back. The server picks who to answer (one viewer every 5 seconds at most), see server/bunny.js.
//
// Green-screen safe: everything on the green is solid (no shadow, no fades), so the chroma key cuts cleanly.
import * as THREE from 'three';
import { on } from '../client.js';
import { esc } from '../util.js';
import { Chibi, closeupSpec } from '../three/chibi.js';
import { DEFAULT_DESIGN } from '../three/parts.js';
import { chirp, boing, soundChip } from '../sfx.js';

// GUESS: Pip's look. A snow-white tall-eared bunny with a bow.
export const PIP_DESIGN = { ...DEFAULT_DESIGN, color: 'snow', ears: 'tall', top: 'none', eyes: 'shiny', mouth: 'cat', extra: 'bow', feet: 'paws' };
// GUESS: how long Pip peeks in and how long Pip is away (seconds) when nobody is chatting
const VISIT = [6, 10], AWAY = [15, 40], MAX_VISIT = 40;
const SIZE = 0.15; // GUESS: Pip's height is about 0.15 x the screen's width (austin: smaller)
const CLOUD = '#f4e9d2', CLOUD_RIM = '#e9d6b2'; // the cream background of the panels
const clip = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const rnd = (a, b) => a + Math.random() * (b - a);
const pickOne = (a) => a[Math.floor(Math.random() * a.length)];
const easeOutBack = (u) => 1 + 2.2 * (u - 1) ** 3 + 1.2 * (u - 1) ** 2;
const easeIn = (u) => u * u;

// where Pip can peek in from: the point on the edge (as a fraction of the screen) and the way Pip faces (into the screen)
const EDGES = [
  { id: 'left', at: () => [0, rnd(0.18, 0.82)], dir: [1, 0] },
  { id: 'right', at: () => [1, rnd(0.18, 0.82)], dir: [-1, 0] },
  { id: 'top', at: () => [rnd(0.2, 0.8), 0], dir: [0, 1] },
  { id: 'topLeft', at: () => [0, 0], dir: [Math.SQRT1_2, Math.SQRT1_2] },
  { id: 'topRight', at: () => [1, 0], dir: [-Math.SQRT1_2, Math.SQRT1_2] },
  { id: 'bottomLeft', at: () => [0, 1], dir: [Math.SQRT1_2, -Math.SQRT1_2] },
  { id: 'bottomRight', at: () => [1, 1], dir: [-Math.SQRT1_2, -Math.SQRT1_2] },
];

/** A puffy cloud, drawn pointing "up" (into the screen once it's turned), centred on Pip's head. */
function cloudSvg() {
  const bumps = [];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    bumps.push([Math.cos(a) * 62, Math.sin(a) * 62, i % 2 ? 34 : 40]);
  }
  const circles = (fill, grow) => [[0, 0, 70], ...bumps].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r + grow}" fill="${fill}"/>`).join('');
  return `<svg viewBox="-115 -115 230 230" width="230" height="230">${circles(CLOUD_RIM, 5)}${circles(CLOUD, 0)}</svg>`;
}

export function mount(root) {
  // the pane's own size: 1080x1920 (a phone screen) on its own page; the whole canvas in the studio and preview
  const W = root.clientWidth || 1080, H = root.clientHeight || 1920;
  const k = Math.min(W, H) / 1080; // text scales with the screen
  root.innerHTML = `
    <div class="pip-overlay" style="--k:${k}">
      <div class="cloud">${cloudSvg()}</div>
      <canvas class="pip3d"></canvas>
      <div class="bubble"><div class="who"><b>Pip</b> · AI bunny</div><div class="q"></div><div class="say"></div><i class="tail"></i></div>
    </div>
    <style>
      .pip-overlay { position: absolute; inset: 0; overflow: hidden; pointer-events: none; }
      .pip-overlay .pip3d { position: absolute; inset: 0; width: 100%; height: 100%; }
      .pip-overlay .cloud { position: absolute; left: 0; top: 0; width: 230px; height: 230px; margin: -115px 0 0 -115px; visibility: hidden; }
      .pip-overlay .cloud svg { display: block; }
      .pip-overlay .bubble { position: absolute; left: 0; top: 0; width: max-content; max-width: calc(560px * var(--k)); min-width: calc(200px * var(--k));
        background: #fff; color: #5a3a22; border: calc(6px * var(--k)) solid #5a3a22; border-radius: calc(30px * var(--k));
        padding: calc(8px * var(--k)) calc(22px * var(--k)) calc(12px * var(--k)); opacity: 0; transform: scale(.85); transition: opacity .2s, transform .25s cubic-bezier(.3,1.6,.5,1); }
      .pip-overlay .bubble.show { opacity: 1; transform: none; }
      .pip-overlay .tail { position: absolute; width: calc(28px * var(--k)); height: calc(28px * var(--k)); background: #fff; margin: calc(-14px * var(--k));
        border: calc(6px * var(--k)) solid #5a3a22; border-width: 0 calc(6px * var(--k)) calc(6px * var(--k)) 0; }
      .pip-overlay .bubble.t-down .tail { top: 100%; left: var(--tail); transform: rotate(45deg); margin-top: calc(-11px * var(--k)); }
      .pip-overlay .bubble.t-up .tail { top: 0; left: var(--tail); transform: rotate(225deg); margin-top: calc(-17px * var(--k)); }
      .pip-overlay .bubble.t-left .tail { left: 0; top: var(--tail); transform: rotate(135deg); margin-left: calc(-17px * var(--k)); }
      .pip-overlay .bubble.t-right .tail { left: 100%; top: var(--tail); transform: rotate(-45deg); margin-left: calc(-11px * var(--k)); }
      .pip-overlay .who { font-size: calc(20px * var(--k)); font-weight: 600; color: #b08d6c; }
      .pip-overlay .who b { color: #e06b95; }
      .pip-overlay .q { font-size: calc(22px * var(--k)); font-weight: 500; color: #9a7a5c; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: calc(510px * var(--k)); }
      .pip-overlay .q:empty { display: none; }
      .pip-overlay .say { font-size: calc(32px * var(--k)); font-weight: 700; line-height: 1.2; min-height: calc(38px * var(--k)); }
    </style>`;
  const panel = root.querySelector('.pip-overlay');
  const canvas = root.querySelector('.pip3d');
  const cloud = root.querySelector('.cloud');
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

  const S = Math.min(W, H) * SIZE; // pixels per unit; Pip is about 1.1 units tall
  const pip = new Chibi(closeupSpec(PIP_DESIGN));
  pip.shadow.visible = false; // nothing see-through on the green
  const body = new THREE.Group(); // at Pip's feet, turned so Pip's head points into the screen
  body.scale.setScalar(S);
  body.add(pip.root);
  scene.add(body);
  const HEAD = 0.62; // the middle of Pip's face, in units above the feet
  const cloudScale = (S * 2.3) / 230;

  // ---------- peeking ----------
  // depth: how far Pip's feet are along the way in, in units (-1.7 = out of sight, -0.06 = all but the feet in)
  const peek = { edge: EDGES[0], ax: 0, ay: 0, depth: -1.6, wobble: 0 };
  let state = 'away', anim = null, nextVisit = performance.now() / 1000 + 2, leaveAt = 0, visitStart = 0, nextLook = 0;
  const IN = -0.06, OUT = -1.7;
  function slide(to, dur, ease, done) {
    const from = peek.depth;
    let t0 = null;
    anim = (t) => {
      if (t0 === null) t0 = t;
      const u = Math.min(1, (t - t0) / dur);
      peek.depth = from + (to - from) * ease(u);
      if (u >= 1) { anim = null; done?.(); }
    };
  }
  function enter() {
    const e = pickOne(EDGES);
    const [fx, fy] = e.at();
    Object.assign(peek, { edge: e, ax: fx * W, ay: fy * H, depth: OUT });
    state = 'entering';
    visitStart = performance.now() / 1000;
    leaveAt = visitStart + rnd(...VISIT);
    pip.yawTarget = 0;
    pip.feel('surprised', 1);
    slide(IN, 0.7, easeOutBack, () => { state = 'peek'; pip.kick(0.25); pip.feel('joy', 1.2); boing(); });
  }
  function leave() {
    state = 'leaving';
    pip.yawTarget = 0;
    slide(OUT, 0.45, easeIn, () => { state = 'away'; nextVisit = performance.now() / 1000 + rnd(...AWAY); });
  }
  /** Where Pip's feet and face are now, in screen pixels. */
  function where() {
    const [dx, dy] = peek.edge.dir;
    const fx = peek.ax + dx * peek.depth * S, fy = peek.ay + dy * peek.depth * S;
    return { fx, fy, hx: fx + dx * HEAD * S, hy: fy + dy * HEAD * S, dx, dy };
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
    leaveAt = Math.min(Math.max(leaveAt, hideAt + 1.5), visitStart + MAX_VISIT);
    speaking = true;
    pip.yawTarget = 0;
    pip.feel(/[?]/.test(text) ? 'surprised' : 'joy', 1.4);
    pip.kick(0.2);
  }

  /** The bubble goes beside Pip's face, toward the middle of the screen, with its tail pointing at Pip. */
  function placeBubble(p) {
    const bw = bubble.offsetWidth, bh = bubble.offsetHeight, gap = S * 1.05;
    let left, top, side;
    if (Math.abs(p.dx) > 0.9) { // from a side: beside the face
      side = p.dx > 0 ? 't-left' : 't-right';
      left = p.dx > 0 ? p.hx + gap : p.hx - gap - bw;
      top = p.hy - bh / 2;
    } else if (p.dy > 0) { // from the top: under the face
      side = 't-up';
      left = p.hx - bw / 2 + p.dx * bw * 0.35;
      top = p.hy + gap;
    } else { // from a bottom corner: over the face
      side = 't-down';
      left = p.hx - bw / 2 + p.dx * bw * 0.35;
      top = p.hy - gap - bh;
    }
    left = THREE.MathUtils.clamp(left, 10, W - bw - 10);
    top = THREE.MathUtils.clamp(top, 10, H - bh - 10);
    bubble.className = `bubble show ${side}`;
    bubble.style.left = `${left}px`;
    bubble.style.top = `${top}px`;
    const along = side === 't-left' || side === 't-right' ? p.hy - top : p.hx - left;
    bubble.style.setProperty('--tail', `${THREE.MathUtils.clamp(along, 30 * k, (side === 't-left' || side === 't-right' ? bh : bw) - 30 * k)}px`);
  }

  // ---------- every frame ----------
  let last = performance.now();
  function frame(ms) {
    const dt = Math.min(0.05, (ms - last) / 1000);
    last = ms;
    const t = ms / 1000;
    while (queue.length && t - queue[0].at > 20) queue.shift(); // too old to answer now

    if (speaking && t > hideAt) { speaking = false; bubble.classList.remove('show'); }
    if (anim) anim(t);
    else if (state === 'away') { if (queue.length || t > nextVisit) enter(); }
    else if (state === 'peek' && !speaking) {
      if (queue.length) speak(queue.shift());
      else if (t > leaveAt) leave();
      else if (t > nextLook) {
        // little peeking moves: look one way, then the other, now and then a tiny bob
        pip.yawTarget = pickOne([-0.45, 0, 0.45, 0]);
        if (Math.random() < 0.4) pip.kick(0.18);
        nextLook = t + rnd(0.9, 2.2);
      }
    }

    // curious little sway while peeking
    peek.wobble = state === 'away' ? 0 : Math.sin(t * 1.7) * 0.08;
    const p = where();
    const turn = Math.atan2(-p.dx, -p.dy) + peek.wobble; // Pip's head points along the way in
    body.position.set(p.fx, -p.fy, 0);
    body.rotation.z = turn;
    pip.update(dt, t, null);
    body.visible = state !== 'away';

    // the tan cloud sits behind Pip's head and turns with Pip; it slides in and out with Pip
    cloud.style.visibility = state === 'away' ? 'hidden' : 'visible';
    cloud.style.transform = `translate(${p.hx}px, ${p.hy}px) rotate(${-turn}rad) scale(${cloudScale})`;
    if (speaking) placeBubble(p);

    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

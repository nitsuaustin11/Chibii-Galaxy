// Pip, the AI helper bunny: its own little 3D stage (a strip for the bottom of the LIVE) where Pip hops
// around and answers the chat in a speech bubble, with a chirpy voice. Pip never leaves this pane, so
// cropping panes in LIVE Studio can't cut it in half. When Pip answers someone, that viewer's buddy hops in
// next to Pip. The server picks who to answer (one viewer every 5 seconds at most), see server/bunny.js.
import * as THREE from 'three';
import { on } from '../client.js';
import { esc } from '../util.js';
import { Chibi, closeupSpec, specFor } from '../three/chibi.js';
import { DEFAULT_DESIGN } from '../three/parts.js';
import { chirp, boing, soundChip } from '../sfx.js';

const W = 800, H = 260;
// GUESS: Pip's look. A snow-white tall-eared bunny with a bow.
export const PIP_DESIGN = { ...DEFAULT_DESIGN, color: 'snow', ears: 'tall', top: 'none', eyes: 'shiny', mouth: 'cat', extra: 'bow', feet: 'paws' };
const XMIN = -3.3, XMAX = 3.3;
const clip = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s); // where Pip may stand (inside the pane, with room for the bubble)

export function mount(root) {
  root.innerHTML = `
    <div class="cg-panel bunny-panel">
      <canvas class="stage3d"></canvas>
      <div class="bubble"><div class="q"></div><div class="say"></div></div>
      <div class="tag"><b>Pip</b> · AI helper bunny</div>
    </div>
    <style>
      .bunny-panel { padding: 0; overflow: hidden; background: linear-gradient(#fffaf0 0%, #fbf1df 62%, #e9f3d8 62.2%, #d9ebc4 100%); }
      .bunny-panel .stage3d { position: absolute; inset: 0; width: 100%; height: 100%; }
      .bunny-panel .tag { position: absolute; left: 12px; top: 10px; transition: opacity .2s; font-size: 16px; font-weight: 500; color: var(--ink-2);
        background: #fff8e8; border: 3px solid var(--cg-ink, #5a3a22); border-radius: 999px; padding: 2px 12px; }
      .bunny-panel .tag b { color: #e06b95; }
      .bunny-panel .bubble { position: absolute; top: 10px; max-width: 470px; min-width: 150px; background: #fff; color: var(--cg-ink, #5a3a22);
        border: 4px solid var(--cg-ink, #5a3a22); border-radius: 22px; padding: 8px 16px 10px; box-shadow: 0 4px 0 rgba(90,58,34,.25);
        opacity: 0; transform: translateY(8px) scale(.92); transition: opacity .2s, transform .25s cubic-bezier(.3,1.6,.5,1); pointer-events: none; }
      .bunny-panel .bubble.show { opacity: 1; transform: none; }
      .bunny-panel .bubble.show ~ .tag { opacity: 0; } /* the name tag steps aside while Pip talks */
      .bunny-panel .bubble::after { content: ''; position: absolute; bottom: -16px; left: var(--tail, 40px); width: 22px; height: 22px; background: #fff;
        border-right: 4px solid var(--cg-ink, #5a3a22); border-bottom: 4px solid var(--cg-ink, #5a3a22); transform: rotate(45deg); }
      .bunny-panel .bubble .q { font-size: 15px; font-weight: 500; color: #9a7a5c; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .bunny-panel .bubble .q:empty { display: none; }
      .bunny-panel .bubble .say { font-size: 22px; font-weight: 700; line-height: 1.22; min-height: 27px; }
    </style>`;
  const panel = root.querySelector('.bunny-panel');
  const canvas = root.querySelector('.stage3d');
  const bubble = root.querySelector('.bubble');
  const qEl = bubble.querySelector('.q');
  const sayEl = bubble.querySelector('.say');
  soundChip(panel);

  // ---------- the little stage ----------
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setClearColor(0x000000, 0);
  renderer.setSize(W, H, false);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(22, W / H, 0.1, 60);
  camera.position.set(0, 1.35, 8);
  camera.lookAt(0, 1.0, 0);
  const sharpen = () => {
    const r = panel.getBoundingClientRect();
    if (r.width) renderer.setPixelRatio(Math.max(0.5, Math.min(2.5, (r.width / W) * (devicePixelRatio || 1))));
    renderer.setSize(W, H, false);
  };
  sharpen();
  addEventListener('resize', sharpen);

  const pip = new Chibi(closeupSpec(PIP_DESIGN));
  pip.root.position.set(-3.2, 0, 0);
  pip.speed = 1.6;
  scene.add(pip.root);
  let guest = null; // { chibi, leaveAt, leaving }
  const hop = (c, h = 0.45) => { if (c.hy <= 0 && c.hv <= 0) c.hop(h); };

  // ---------- speaking ----------
  let typing = null, hideAt = 0, speaking = false, nextWander = 2;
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
      i += 1;
      sayEl.textContent = text.slice(0, i);
      if (i >= text.length) clearInterval(typing);
    }, perChar);
    hideAt = performance.now() / 1000 + Math.max(4.5, text.length * perChar / 1000 + 3.2);
    speaking = true;
    pip.target = null; // stand still while talking, so the guest can stand next to Pip
    pip.feel(/[?]/.test(text) ? 'surprised' : 'joy', 1.4);
    hop(pip, 0.5);
    boing();
    if (say.to) bringGuest(say.to);
  }

  function bringGuest(user) {
    if (guest) { guest.chibi.dispose(); guest = null; }
    const side = pip.root.position.x > 0 ? -1 : 1;
    const c = new Chibi(specFor(user.id, { lv: user.lv || 1 }));
    c.root.position.set(side * 5.6, 0, -0.2);
    c.speed = 2.6;
    c.walkTo(THREE.MathUtils.clamp(pip.root.position.x + side * 1.5, XMIN - 0.6, XMAX + 0.6), -0.2);
    scene.add(c.root);
    guest = { chibi: c, leaveAt: performance.now() / 1000 + 7, leaving: false, side };
  }

  on('bunny', speak);

  // ---------- every frame ----------
  let last = performance.now();
  const tmp = new THREE.Vector3();
  function frame(ms) {
    const dt = Math.min(0.05, (ms - last) / 1000);
    last = ms;
    const t = ms / 1000;

    // Pip wanders and hops now and then, staying inside the pane
    if (!speaking && t > nextWander) {
      const x = THREE.MathUtils.clamp(pip.root.position.x + (Math.random() - 0.5) * 4, XMIN, XMAX);
      pip.walkTo(x, (Math.random() - 0.5) * 0.6);
      if (Math.random() < 0.35) hop(pip, 0.35);
      nextWander = t + 2.5 + Math.random() * 3.5;
    }
    if (speaking && t > hideAt) { speaking = false; bubble.classList.remove('show'); }
    pip.update(dt, t, camera);
    pip.root.position.x = THREE.MathUtils.clamp(pip.root.position.x, XMIN, XMAX);

    if (guest) {
      const g = guest.chibi;
      if (!guest.leaving && !g.target && Math.random() < dt * 0.8) hop(g, 0.4);
      if (!guest.leaving && t > guest.leaveAt) { guest.leaving = true; g.walkTo(guest.side * 6, -0.2); }
      g.update(dt, t, camera);
      if (guest.leaving && !g.target) { g.dispose(); guest = null; }
    }

    // the bubble sits over Pip, kept inside the pane, with its tail pointing at Pip's head
    pip.headPosition(tmp).project(camera);
    const hx = (tmp.x * 0.5 + 0.5) * W;
    const bw = bubble.offsetWidth || 300;
    const left = THREE.MathUtils.clamp(hx - bw * 0.3, 10, W - bw - 10);
    bubble.style.left = `${left}px`;
    bubble.style.setProperty('--tail', `${THREE.MathUtils.clamp(hx - left - 13, 18, bw - 40)}px`);

    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

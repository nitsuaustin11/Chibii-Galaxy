// The 3D bunny page: the same room, brain, care tools and dream mode as Pudding, but the room and the bunny are
// real 3D (three.js, room3d.js) and the bunny moves in hops (bunny.js). Your mouse, the buttons and the chat work
// exactly as on Pudding's page.
import { makeCamera, makeWorld, stepWorld, dropTreat, heightAt, drawEmote } from './world.js';
import { createBunny } from './bunny.js';
import { createBrain, askBrain } from './brain.js';
import { initDream } from './dream.js';
import { makeStage, makePainter } from './room3d.js';

const $ = (id) => document.getElementById(id);
const canvas = $('view');
const ctx = canvas.getContext('2d');
const world = makeWorld();
const pet = createBunny(world);
const brain = createBrain(pet, world, { name: 'Pip' });
const stage = makeStage(world, pet);
const painters = new Map(); // one 3D renderer per canvas we draw into (the page, dream mode's feed)
let cam = makeCamera(960, 540);

// ---------------------------------------------------------------- size
function resize() {
  const r = canvas.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(r.width * dpr);
  canvas.height = Math.round(r.height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  cam = makeCamera(r.width, r.height);
}
new ResizeObserver(resize).observe(canvas);
resize();

// ---------------------------------------------------------------- the loop
let lastT = performance.now(), clock = 0; // the game's own clock stops while dream mode holds it still
function frame(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  if (!dream.holding) {
    clock += dt;
    stepWorld(world, dt);
    brain.update(dt);
    pet.update(dt);
  }
  draw(clock);
  requestAnimationFrame(frame);
}
/** Draw the whole scene into any canvas with any camera (the view, or dream mode's feed). */
function render(c, cm, t, opts = {}) {
  if (!painters.has(c.canvas)) painters.set(c.canvas, makePainter(stage));
  painters.get(c.canvas)(c, cm, opts); // with guide: the room dimmed, the bunny at full brightness, for the AI
  // hearts, notes and zzz float up as flat 2D stickers
  for (const h of world.hearts) drawEmote(c, cm.p(h.x, h.y, h.z), h.kind, 1 - h.t / 1.4);
  drawCare(c, cm, t);
}

// ---------------------------------------------------------------- care: what your hand holds
// Simple shapes on purpose: they tell you (and dream mode's AI) where the brush or the water is; the words sent to
// the AI say what is happening.
let tool = 'hand';
const care = { kind: null, on: false, until: 0 }; // the brush or bath going on now, and how long it lingers
const caring = (now = performance.now()) => care.kind && (care.on || now < care.until);
function drawCare(c, cm, t) {
  if (!caring()) return;
  const h = pet.headPos(), fr = pet.last.fr;
  if (!fr) return;
  const left = care.on ? 1 : Math.max(0, (care.until - performance.now()) / (care.kind === 'bath' ? 4000 : 600));
  c.save();
  c.globalAlpha = Math.min(1, left * 1.5);
  if (care.kind === 'brush') {
    // a brush stroking along the back, from the head to the hips and back
    const u = (Math.sin(t * 5) + 1) / 2;
    const a = cm.p(h.x, h.y + 0.12, h.z), b = cm.p(fr.hips.x, fr.hips.y + 0.2, fr.hips.z);
    const x = a.x + (b.x - a.x) * u, y = a.y + (b.y - a.y) * u - 4, s = a.s;
    c.translate(x, y);
    c.rotate(-0.5);
    c.fillStyle = '#8a5a3b';
    c.strokeStyle = '#3d2a20';
    c.lineWidth = 2;
    c.beginPath(); c.roundRect(-0.03 * s, -0.24 * s, 0.06 * s, 0.2 * s, 0.02 * s); c.fill(); c.stroke();
    c.fillStyle = '#c98b5e';
    c.beginPath(); c.roundRect(-0.09 * s, -0.06 * s, 0.18 * s, 0.07 * s, 0.025 * s); c.fill(); c.stroke();
    c.strokeStyle = '#f4e6d4';
    for (let i = -3; i <= 3; i++) { c.beginPath(); c.moveTo(i * 0.024 * s, 0.01 * s); c.lineTo(i * 0.024 * s, 0.05 * s); c.stroke(); }
  } else if (care.kind === 'bath') {
    const top = cm.p(h.x, h.y + 0.55, h.z);
    // water falling while you hold, then bubbles that linger and fade
    if (care.on) {
      c.fillStyle = 'rgba(110, 180, 255, 0.85)';
      for (let i = 0; i < 14; i++) {
        const k = (t * 1.6 + i / 14) % 1, x = top.x + Math.sin(i * 7.3) * 0.16 * top.s, y = top.y + k * 0.62 * top.s;
        c.beginPath(); c.ellipse(x, y, 0.012 * top.s, 0.026 * top.s, 0, 0, Math.PI * 2); c.fill();
      }
    }
    c.fillStyle = 'rgba(255, 255, 255, 0.9)';
    c.strokeStyle = 'rgba(120, 170, 220, 0.9)';
    c.lineWidth = 1.5;
    const spots = [h, fr.chest, fr.hips];
    for (let i = 0; i < 18; i++) {
      const p = spots[i % 3], q = cm.p(p.x, p.y + 0.08, p.z);
      const x = q.x + Math.sin(i * 12.9 + t * 0.8) * 0.13 * q.s, y = q.y + Math.cos(i * 5.1 + t) * 0.07 * q.s - ((t * 0.3 + i * 0.13) % 1) * 0.06 * q.s;
      c.beginPath(); c.arc(x, y, (0.018 + (i % 4) * 0.008) * q.s, 0, Math.PI * 2); c.fill(); c.stroke();
    }
  }
  c.restore();
}
for (const b of document.querySelectorAll('[data-care]')) {
  b.addEventListener('click', () => {
    tool = b.dataset.care;
    for (const o of document.querySelectorAll('[data-care]')) o.setAttribute('aria-pressed', String(o === b));
  });
}
// what Pip is doing, in words for dream mode's AI
const DOING = {
  idle: 'standing calmly', sit: 'sitting and looking at the viewer', look_at_you: 'tilting its head, listening', wander: 'walking around the room',
  sniff_around: 'sniffing the floor', come_to_you: 'walking toward the viewer', beg: 'begging sweetly', eat: 'eating from its food bowl',
  eatTreat: 'eating a treat', sleep: 'asleep, curled up in its bed', play_ball: 'playing with the ball', fetch: 'carrying the ball in its mouth',
  hop_on_box: 'sitting on top of the cardboard box', spin: 'spinning around happily', zoomies: 'running around excitedly',
  shy_away: 'hiding shyly', petted: 'being petted by a hand, eyes closed, happy',
};
function doing() {
  if (caring()) {
    return care.kind === 'brush' ? 'being brushed with a hairbrush, fur getting fluffy, eyes closed and content'
      : care.on ? 'getting a bath: water pouring over it, wet fur, soap bubbles all over' : 'wet and covered in soap bubbles after a bath';
  }
  return DOING[brain.job] || '';
}
// every dream session starts from the same spot, so the AI's starting picture and the game line up
function startPose() {
  pet.place(0, 2.45, -Math.PI / 2, 'sit'); // sitting up, facing you
  brain.command({ action: 'sit' });
  Object.assign(world.ball, { x: 0.75, y: 0.13, z: 1.75, vx: 0, vy: 0, vz: 0, held: null });
  world.treats.length = 0;
  care.kind = null;
  // settle into the sit at once (a second of the game, worked out instantly), so the still start frame is a real sit
  for (let i = 0; i < 60; i++) { brain.update(1 / 60); pet.update(1 / 60); }
  pet.lookAt = 'camera';
}
// styles for the bunny (dream mode's buttons)
const BUN = 'a round chubby cream-white bunny with long pink-lined ears, big black shiny eyes, rosy blush cheeks and a cotton tail';
const PRESETS = [
  // the default: austin's finished picture of the scene (public/pip-start.jpg), described so every session aims for it
  ["Pip's home", `Pip's home: a warm hand-drawn chibi illustration. A round chubby cream-white bunny sits on a rug in the middle of the room, with long upright ears with soft pink insides, big shiny dark eyes, rosy blush cheeks, a tiny pink nose, small front paws tucked at its chest, and soft brown outlines. A small cozy room seen straight on: cream and beige vertical striped wallpaper on the back and side walls; a window in the middle of the back wall showing blue sky, small white clouds and green hills, with cream curtains on a wooden rod; a small potted green plant in the back left corner; a small cream bowl of kibble with an orange stripe on the left; a taped cardboard box on the right; a coral and white striped ball beside the box; a cream rug with a pink-orange border; a round cream donut-shaped pet bed in the front left; light honey-colored wooden plank floor. Golden afternoon sunlight streams in, casting soft window-shaped light patches across the floor and walls and soft gentle shadows. Flat warm pastel colors, gentle paper texture, calm and cozy`],
  ['2D chibi', `cute hand-drawn 2D chibi illustration of ${BUN}, soft dark brown outlines, flat pastel colors, cozy warm room, gentle paper texture`],
  ['Real bunny', 'photorealistic: a fluffy white bunny with pink ears in a cozy sunlit living room, wooden floor, a cream rug, a coral ball, a cardboard box, natural light'],
  ['3D film', `3D animated film still: ${BUN}, in a cozy room, soft global illumination`],
  ['Claymation', 'claymation stop-motion scene: a little clay bunny in a handmade clay room, fingerprint texture, soft studio lighting'],
  ['Crochet', 'everything is crocheted yarn: an amigurumi bunny in a knitted room, wool textures, soft light'],
  ['Storybook', 'storybook watercolor illustration: a fluffy cream bunny in a cozy room, soft paper texture, gentle colors'],
  ['Anime', 'anime cel-shaded scene: a cute white bunny in a bright cozy room, clean line art'],
];
function draw(t) {
  render(ctx, cam, t);
  dream.frame(t);
}
const dream = initDream({ render, makeCamera, focus: () => pet.pos, doing, startPose, anchorKey: 'pip3d.dream.start', name: 'Pip', presets: PRESETS, defaultAnchor: 'pip-start.jpg' });
requestAnimationFrame(frame);

// ---------------------------------------------------------------- your hands
let drag = null; // { kind: 'ball' | 'pet', samples }
const local = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
function ballHit(x, y) {
  const b = world.ball, q = cam.p(b.x, b.y, b.z);
  return Math.hypot(x - q.x, y - q.y) < b.r * q.s + 10;
}
canvas.addEventListener('pointerdown', (e) => {
  if (dream.holding) return; // holding still for dream mode
  const [x, y] = local(e);
  canvas.setPointerCapture(e.pointerId);
  if (ballHit(x, y)) {
    if (pet.carry) { pet.carry = null; }
    world.ball.held = 'you';
    drag = { kind: 'ball', samples: [] };
    canvas.style.cursor = 'grabbing';
  } else if (pet.hit(cam, x, y)) {
    drag = { kind: 'pet' };
    pet.pettedBy = 'you';
    if (tool !== 'hand') Object.assign(care, { kind: tool, on: true });
  } else {
    const f = cam.floor(x, y);
    if (f) dropTreat(world, f.x, f.z);
  }
});
canvas.addEventListener('pointermove', (e) => {
  if (!drag) return;
  const [x, y] = local(e);
  if (drag.kind === 'ball') {
    const f = cam.floor(x, y, 0.35) || { x: world.ball.x, z: 3.9 };
    const b = world.ball;
    b.x = Math.max(-1.75, Math.min(1.75, f.x));
    b.z = Math.max(0.35, Math.min(3.95, f.z));
    b.y = Math.max(0.35, heightAt(world, b.x, b.z) + b.r);
    drag.samples.push({ x: b.x, z: b.z, t: performance.now() });
    if (drag.samples.length > 6) drag.samples.shift();
  } else {
    pet.pettedBy = pet.hit(cam, x, y) ? 'you' : null;
  }
});
function release() {
  if (!drag) return;
  if (drag.kind === 'ball') {
    const b = world.ball, s = drag.samples;
    b.held = null;
    if (s.length >= 2) {
      const a = s[0], z = s[s.length - 1], dt = Math.max(0.016, (z.t - a.t) / 1000);
      b.vx = Math.max(-6, Math.min(6, (z.x - a.x) / dt));
      b.vz = Math.max(-6, Math.min(6, (z.z - a.z) / dt));
      b.vy = 1.5 + Math.hypot(b.vx, b.vz) * 0.4;
      if (Math.hypot(b.vx, b.vz) > 0.8) brain.ballThrown = true;
    }
    canvas.style.cursor = '';
  }
  pet.pettedBy = null;
  if (care.on) { care.on = false; care.until = performance.now() + (care.kind === 'bath' ? 4000 : 600); }
  drag = null;
}
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);

$('throw').addEventListener('click', () => {
  const b = world.ball;
  if (pet.carry) pet.carry = null;
  Object.assign(b, { held: null, x: (Math.random() - 0.5) * 1.2, y: 0.6, z: 0.5, vx: (Math.random() - 0.5) * 2.5, vy: 3, vz: 1.8 + Math.random() * 1.2 });
  brain.ballThrown = true;
});
$('treat').addEventListener('click', () => dropTreat(world, (Math.random() - 0.5) * 3, 0.7 + Math.random() * 2.9));
$('refill').addEventListener('click', () => { world.bowl.food = 1; });

// ---------------------------------------------------------------- the side panel
const METERS = [['energy', 'Energy'], ['tummy', 'Tummy'], ['play', 'Play'], ['love', 'Love']];
$('meters').innerHTML = METERS.map(([k, l]) => `<div class="meter"><span>${l}</span><div class="bar"><i id="m-${k}"></i></div></div>`).join('');
const JOB_WORDS = {
  idle: 'hanging out', sit: 'sitting', look_at_you: 'looking at you', wander: 'wandering', sniff_around: 'sniffing around',
  come_to_you: 'coming to you', beg: 'begging', eat: 'eating', eatTreat: 'getting the treat', sleep: 'napping',
  play_ball: 'playing with the ball', fetch: 'fetching', hop_on_box: 'on the box', spin: 'doing a spin',
  zoomies: 'zoomies!', shy_away: 'hiding a little', petted: 'being petted',
};
setInterval(() => {
  for (const [k] of METERS) $(`m-${k}`).style.width = `${Math.round(brain.needs[k] * 100)}%`;
  $('mood').textContent = pet.mood;
  $('doing').textContent = JOB_WORDS[brain.job] || brain.job;
}, 200);

// ---------------------------------------------------------------- talking to it
const history = [];
function addLog(cls, text, small) {
  const p = document.createElement('p');
  p.className = cls;
  p.textContent = text;
  if (small) { const s = document.createElement('small'); s.textContent = small; p.append(s); }
  const log = $('log');
  log.append(p);
  log.scrollTop = log.scrollHeight;
}
$('say').addEventListener('submit', async (e) => {
  e.preventDefault();
  const text = $('text').value.trim();
  if (!text) return;
  $('text').value = '';
  addLog('you', text);
  $('send').disabled = true;
  pet.lookAt = 'camera';
  const r = await askBrain(text, brain.snapshot(), history.slice(-6));
  $('send').disabled = false;
  history.push({ you: text, pet: `${r.thought} (${r.action})` });
  addLog('pet', `*${r.thought}*`, `${r.mood} · ${(JOB_WORDS[r.action] || r.action)}${r.source === 'keywords' ? ' · keyword brain' : ''}`);
  brain.command(r);
});

fetch('/api/brain')
  .then((r) => (r.ok ? r.json() : { ai: false }))
  .catch(() => ({ ai: false }))
  .then((s) => {
    $('badge').textContent = s.ai ? 'Brain: Claude Haiku' : 'Brain: offline (keywords)';
    $('badge').classList.toggle('on', !!s.ai);
  });

// for checks from the outside
window.__pet = { pet, brain, world, get cam() { return cam; } };

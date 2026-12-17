// Wires the room, the pet and its brain to the page: the frame loop, your mouse, the buttons and the chat.
import { makeCamera, makeWorld, stepWorld, drawRoom, worldItems, dropTreat, heightAt } from './world.js';
import { createPet } from './pet.js';
import { createBrain, askBrain } from './brain.js';
import { initDream } from './dream.js';

const $ = (id) => document.getElementById(id);
const canvas = $('view');
const ctx = canvas.getContext('2d');
const world = makeWorld();
const pet = createPet(world);
const brain = createBrain(pet, world, { name: 'Pudding' });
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
let lastT = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  stepWorld(world, dt);
  brain.update(dt);
  pet.update(dt);
  draw(now / 1000);
  requestAnimationFrame(frame);
}
/** Draw the whole scene into any canvas with any camera (the view, or dream mode's feed). */
function render(c, cm, t, opts = {}) {
  drawRoom(c, cm, t);
  const things = worldItems(world, cm, t), body = pet.items(cm);
  if (opts.guide) {
    // for the AI only: the room and its things dimmed, Pudding drawn last at full brightness, so the model can
    // tell at a glance which shape is the character
    things.sort((a, b) => b.key - a.key);
    for (const it of things) { c.save(); it.draw(c); c.restore(); }
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = 'rgba(28, 22, 36, 0.62)';
    c.fillRect(0, 0, c.canvas.width, c.canvas.height);
    c.restore();
    body.sort((a, b) => b.key - a.key);
    for (const it of body) { c.save(); it.draw(c); c.restore(); }
    return;
  }
  const items = [...things, ...body];
  items.sort((a, b) => b.key - a.key);
  for (const it of items) { c.save(); it.draw(c); c.restore(); }
}
function draw(t) {
  render(ctx, cam, t);
  if ($('bones').checked) pet.drawDebug(ctx, cam);
  dream.frame(t);
}
const dream = initDream({ render, makeCamera, focus: () => pet.pos });
requestAnimationFrame(frame);

// ---------------------------------------------------------------- your hands
let drag = null; // { kind: 'ball' | 'pet', samples }
const local = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
function ballHit(x, y) {
  const b = world.ball, q = cam.p(b.x, b.y, b.z);
  return Math.hypot(x - q.x, y - q.y) < b.r * q.s + 10;
}
canvas.addEventListener('pointerdown', (e) => {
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

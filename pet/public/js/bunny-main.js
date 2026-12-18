// The 3D bunny page: the same room, brain, care tools and dream mode as Pudding, but the room and the bunny are
// real 3D (three.js, room3d.js) and the bunny moves in hops (bunny.js). Your mouse, the buttons and the chat work
// exactly as on Pudding's page.
import { makeCamera, makeWorld, stepWorld, dropTreat, heightAt, drawEmote } from './world.js';
import { createBunny } from './bunny.js';
import { createBrain, askBrain } from './brain.js';
import { initDream } from './dream.js';
import { makeStage, makePainter } from './room3d.js';
import { createCare } from './care.js';
import { makeKeyer } from './keyer.js';

const $ = (id) => document.getElementById(id);
const canvas = $('view');
const ctx = canvas.getContext('2d');
const world = makeWorld();
const pet = createBunny(world);
const brain = createBrain(pet, world, { name: 'Pip' });
const stage = makeStage(world, pet);
const painters = new Map(); // one 3D renderer per canvas we draw into (the page, dream mode's feed)

// ---------------------------------------------------------------- Pip v2 (pip2.html): the same Pip, wearing 3D parts
// made from austin's bunny art (head, ear, body, haunch, back foot, front paw, tail). Each is downloaded once by the
// server; any part that doesn't load keeps its simple shape.
const V2 = document.body.dataset.pip === '2';
if (V2) {
  import('/vendor/three/addons/loaders/GLTFLoader.js').then(async ({ GLTFLoader }) => {
    const loader = new GLTFLoader(), names = { head: 'head', ear: 'ear', body: 'body', haunch: 'haunch', backFoot: 'back-foot', frontPaw: 'front-paw', tail: 'tail' };
    const kit = {}, missing = [];
    await Promise.all(Object.entries(names).map(([k, file]) => loader.loadAsync(`/models/pip-v2/${file}.glb`).then((g) => { kit[k] = g.scene; }).catch(() => missing.push(file))));
    stage.wear(kit);
    const note = document.getElementById('parts-note');
    if (note) note.textContent = missing.length ? `Parts missing (simple shapes used): ${missing.join(', ')}. Check the Terminal window for why.` : 'Wearing all 7 parts made from your art.';
  }).catch((err) => console.error('Pip v2 parts:', err));
}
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
    care.update(dt, now);
    pet.update(dt);
  }
  draw(clock, now);
  requestAnimationFrame(frame);
}
/** Draw the whole scene into any canvas with any camera (the view, or dream mode's feed). */
function paint(c, cm, opts) {
  if (!painters.has(c.canvas)) painters.set(c.canvas, makePainter(stage));
  painters.get(c.canvas)(c, cm, opts);
}
// ---------------------------------------------------------------- the follow camera
// Pip never moves on screen and never changes size: every picture (the page, the AI's feed, its cut-out) is moved
// and zoomed so Pip's feet sit at the same spot, low in the middle, and Pip from feet to ear tips is the same height.
// When Pip walks, hops or runs, the room slides by behind. (The AI does much better with a character that stays put.)
const PIP_TALL = 1.15; // metres from the floor to the tips of the ears when sitting up
const FILL = 0.8; // of the picture's height
const FEET = 0.9; // the feet, this far down the picture
function followFor(rig, cm) {
  const g = cm.p(rig.shadow.x, rig.shadow.y, rig.shadow.z);
  const z = (cm.H * FILL) / (PIP_TALL * g.s);
  return { z, x: cm.W / 2 - z * g.x, y: cm.H * FEET - z * g.y };
}
function follow(c, f, draw) {
  c.save();
  c.transform(f.z, 0, 0, f.z, f.x, f.y);
  draw();
  c.restore();
}
// beyond the edges of the painted room (Pip right up at the front, say), plain warm wall colour
function backing(c) {
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.fillStyle = '#eadcc6';
  c.fillRect(0, 0, c.canvas.width, c.canvas.height);
  c.restore();
}
let viewFollow = { z: 1, x: 0, y: 0 }; // the page's, for turning clicks back into room positions

function render(c, cm, t, opts = {}) {
  const f = followFor(pet.rig, cm);
  if (c === ctx) viewFollow = f;
  if (opts.charOnly) { follow(c, f, () => paint(c, cm, { only: 'bunny' })); return; } // dream mode's character layer: Pip alone on green
  backing(c);
  follow(c, f, () => {
    if (roomReady && !opts.guide) {
      // austin's painted room is the room; the game draws the ball, treats and Pip over it
      painted(c, cm, pet.rig, () => paint(c, cm, { only: 'bunny', clear: true }));
    } else paint(c, cm, opts); // the 3D room (if the picture is missing, or for the dimmed guide view)
    overlays(c, cm);
  });
}
// the painted room, the ball and treats behind Pip, Pip's shadow, Pip (drawn by drawPip), then what's in front of Pip
function painted(c, cm, rig, drawPip) {
  const splitZ = rig.body.c.z;
  c.drawImage(roomPic, 0, 0, cm.W, cm.H);
  paint(c, cm, { only: 'moving', front: false, splitZ });
  const sh = cm.p(rig.shadow.x, rig.shadow.y, rig.shadow.z), r = rig.shadow.r * sh.s * Math.max(0.45, 1 - rig.shadow.lift * 1.5);
  const g = c.createRadialGradient(sh.x, sh.y, 0, sh.x, sh.y, r);
  g.addColorStop(0, 'rgba(110, 72, 40, 0.32)');
  g.addColorStop(1, 'rgba(110, 72, 40, 0)');
  c.fillStyle = g;
  c.beginPath(); c.ellipse(sh.x, sh.y, r, r * 0.38, 0, 0, Math.PI * 2); c.fill();
  drawPip();
  paint(c, cm, { only: 'moving', front: true, splitZ });
}
// hearts, notes and zzz float up as flat 2D stickers; then foam, bubbles, fluff and the tool in your hand
function overlays(c, cm) {
  for (const h of world.hearts) drawEmote(c, cm.p(h.x, h.y, h.z), h.kind, 1 - h.t / 1.4);
  care.draw(c, cm, performance.now());
}

// ---------------------------------------------------------------- care: hand, brush, sponge (care.js)
const care = createCare({ stage, pet, getCam: () => cam });
for (const b of document.querySelectorAll('[data-care]')) {
  b.addEventListener('click', () => {
    care.tool = b.dataset.care === 'bath' ? 'soap' : b.dataset.care;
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
// the same, for character-only dream mode: the AI only sees Pip on green, so the words name no room, objects or
// tools (the game draws those itself), only what Pip's body is doing
const DOING_ALONE = {
  idle: 'standing calmly', sit: 'sitting up and looking at the viewer', look_at_you: 'tilting its head, listening', wander: 'hopping along',
  sniff_around: 'sniffing, nose twitching', come_to_you: 'hopping toward the viewer', beg: 'sitting up tall on its back feet, begging sweetly',
  eat: 'eating, head down, chewing', eatTreat: 'nibbling a little carrot', sleep: 'curled up asleep, eyes closed', play_ball: 'playful, bouncing',
  fetch: 'carrying something small in its mouth', hop_on_box: 'sitting up tall', spin: 'spinning around happily', zoomies: 'hopping around excitedly',
  shy_away: 'shy, ears down', petted: 'eyes closed, happy, ears folded back',
};
const alone = () => !!$('dream-char')?.checked;
function doing() {
  return care.describe(performance.now(), alone()) || (alone() ? DOING_ALONE : DOING)[brain.job] || '';
}
// every dream session starts from the same spot, so the AI's starting picture and the game line up
function startPose() {
  pet.place(0, 2.45, -Math.PI / 2, 'sit'); // sitting up, facing you
  brain.command({ action: 'sit' });
  Object.assign(world.ball, { x: 0.75, y: 0.13, z: 1.75, vx: 0, vy: 0, vz: 0, held: null });
  world.treats.length = 0;
  care.clear();
  // settle into the sit at once (a second of the game, worked out instantly), so the still start frame is a real sit
  for (let i = 0; i < 60; i++) { brain.update(1 / 60); pet.update(1 / 60); }
  pet.lookAt = 'camera';
}
// styles for the bunny (dream mode's buttons)
const BUN = 'a round chubby cream-white bunny with long pink-lined ears, big black shiny eyes, rosy blush cheeks and a cotton tail';
// each style: [button, words for the whole scene, words for the character alone (character-only dream mode)]
const PRESETS = [
  // the default: austin's finished picture of the scene (public/pip-start.jpg), described so every session aims for it
  ["Pip's home", `Pip's home: a warm hand-drawn chibi illustration. A round chubby cream-white bunny sits on a rug in the middle of the room, with long upright ears with soft pink insides, big shiny dark eyes, rosy blush cheeks, a tiny pink nose, small front paws tucked at its chest, and soft brown outlines. A small cozy room seen straight on: cream and beige vertical striped wallpaper on the back and side walls; a window in the middle of the back wall showing blue sky, small white clouds and green hills, with cream curtains on a wooden rod; a small potted green plant in the back left corner; a small cream bowl of kibble with an orange stripe on the left; a taped cardboard box on the right; a coral and white striped ball beside the box; a cream rug with a pink-orange border; a round cream donut-shaped pet bed in the front left; light honey-colored wooden plank floor. Golden afternoon sunlight streams in, casting soft window-shaped light patches across the floor and walls and soft gentle shadows. Flat warm pastel colors, gentle paper texture, calm and cozy`,
    `Pip: a warm hand-drawn chibi illustration of ${BUN}, long upright ears with soft pink insides, a tiny pink nose, small front paws, soft brown outlines, lit by warm golden afternoon sunlight. Flat warm pastel colors, gentle paper texture`],
  ['2D chibi', `cute hand-drawn 2D chibi illustration of ${BUN}, soft dark brown outlines, flat pastel colors, cozy warm room, gentle paper texture`,
    `cute hand-drawn 2D chibi illustration of ${BUN}, soft dark brown outlines, flat pastel colors, gentle paper texture`],
  ['Real bunny', 'photorealistic: a fluffy white bunny with pink ears in a cozy sunlit living room, wooden floor, a cream rug, a coral ball, a cardboard box, natural light',
    'photorealistic: a fluffy white bunny with pink ears, soft fur, soft natural light'],
  ['3D film', `3D animated film still: ${BUN}, in a cozy room, soft global illumination`,
    `3D animated film character: ${BUN}, soft lighting`],
  ['Claymation', 'claymation stop-motion scene: a little clay bunny in a handmade clay room, fingerprint texture, soft studio lighting',
    'claymation stop-motion: a little cream clay bunny with pink ears, fingerprint texture, soft studio lighting'],
  ['Crochet', 'everything is crocheted yarn: an amigurumi bunny in a knitted room, wool textures, soft light',
    'a crocheted amigurumi bunny made of soft cream yarn with pink ears, wool texture, soft light'],
  ['Storybook', 'storybook watercolor illustration: a fluffy cream bunny in a cozy room, soft paper texture, gentle colors',
    'storybook watercolor illustration of a fluffy cream bunny with pink ears, soft paper texture, gentle colors'],
  ['Anime', 'anime cel-shaded scene: a cute white bunny in a bright cozy room, clean line art',
    'anime cel-shaded cute white bunny with pink ears, clean line art'],
];
// ---------------------------------------------------------------- dream mode, character only: the layers
// back: the room (austin's empty-room picture, pip-room.jpg, with the ball and treats drawn by the game; the 3D room
// if the picture is missing)
// middle: the AI's Pip, keyed off its green, cut to Pip's real outline, with a soft shadow under it
// front: foam, bubbles, hearts and the tool in your hand, stuck to Pip as the AI shows it (a moment ago)
const keyer = makeKeyer();
const roomPic = new Image();
let roomReady = false;
roomPic.onload = () => { roomReady = true; };
roomPic.src = 'pip-room.jpg';
const rigs = []; // the bunny's recent poses, to match the AI's delay
let maskCam = null;
function rigAt(t) {
  let r = rigs[rigs.length - 1];
  for (let i = rigs.length - 1; i >= 0; i--) { r = rigs[i]; if (rigs[i].at <= t) break; }
  return r?.rig || pet.rig;
}
function drawLayered(video, now) {
  const c = ctx;
  if (!keyer.measured && dream.lag != null) keyer.delay = dream.lag;
  keyer.probe(video, now);
  const then = rigAt(now - keyer.delay);
  const f = followFor(then, cam), base = c.getTransform();
  viewFollow = f;
  const drawPip = () => {
    // Pip's outline as the game had it then, blurred a touch so the cut-out is a little bigger and soft
    const m = keyer.mask, mc = keyer.mctx;
    if (!maskCam || maskCam.W !== m.width) maskCam = makeCamera(m.width, m.height);
    mc.setTransform(1, 0, 0, 1, 0, 0);
    mc.clearRect(0, 0, m.width, m.height);
    mc.filter = 'blur(3px)';
    follow(mc, followFor(then, maskCam), () => paint(mc, maskCam, { only: 'bunny', clear: true, rig: then }));
    mc.filter = 'none';
    const keyed = keyer.draw(video);
    // the AI's picture is already framed by the follow camera: lay it over the whole view as it is
    if (keyed) { c.save(); c.setTransform(base); c.drawImage(keyed, 0, 0, cam.W, cam.H); c.restore(); }
  };
  backing(c);
  follow(c, f, () => {
    if (roomReady) painted(c, cam, then, drawPip);
    else { paint(c, cam, { noBunny: true }); drawPip(); }
    stage.poseAt(then); // foam sits where the AI's Pip is
    overlays(c, cam);
  });
}
function draw(t, now = performance.now()) {
  rigs.push({ at: now, rig: pet.rig });
  while (rigs.length && now - rigs[0].at > 3000) rigs.shift();
  const b = pet.rig.body.c, q = cam.p(b.x, b.y, b.z);
  keyer?.record(now, q.x / cam.W, q.y / cam.H);
  const video = keyer && dream.layer;
  if (video) drawLayered(video, now);
  else render(ctx, cam, t);
  dream.frame(t);
}
const dream = initDream({ render, makeCamera, focus: () => pet.pos, doing, startPose, anchorKey: V2 ? 'pip2.dream.start' : 'pip3d.dream.start', name: 'Pip', presets: PRESETS, defaultAnchor: 'pip-start.jpg', charLayer: { defaultAnchor: 'pip-char.jpg', reference: 'pip-ref.png' } });
requestAnimationFrame(frame);

// ---------------------------------------------------------------- your hands
let drag = null; // { kind: 'ball' | 'pet', samples }
// a point on the page, turned back through the follow camera into the room's own screen position
const local = (e) => {
  const r = canvas.getBoundingClientRect(), f = viewFollow;
  return [(e.clientX - r.left - f.x) / f.z, (e.clientY - r.top - f.y) / f.z];
};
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
  } else if (care.press(x, y)) {
    drag = { kind: 'pet' };
  } else {
    const f = cam.floor(x, y);
    if (f) dropTreat(world, f.x, f.z);
  }
});
canvas.addEventListener('pointermove', (e) => {
  const [x, y] = local(e);
  care.move(x, y);
  canvas.style.cursor = drag?.kind === 'ball' ? 'grabbing' : drag?.kind === 'pet' || (!drag && stage.pick(cam, x, y)) ? 'none' : '';
  if (!drag) return;
  if (drag.kind === 'ball') {
    const f = cam.floor(x, y, 0.35) || { x: world.ball.x, z: 3.9 };
    const b = world.ball;
    b.x = Math.max(-1.75, Math.min(1.75, f.x));
    b.z = Math.max(0.35, Math.min(3.95, f.z));
    b.y = Math.max(0.35, heightAt(world, b.x, b.z) + b.r);
    drag.samples.push({ x: b.x, z: b.z, t: performance.now() });
    if (drag.samples.length > 6) drag.samples.shift();
  }
});
canvas.addEventListener('pointerleave', () => { if (!drag) care.leave(); });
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
  if (drag.kind === 'pet') care.release();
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
window.__pet = { pet, brain, world, care, doing, keyer, get dream() { return dream; }, get cam() { return cam; } };
window.__render = render; // for tests

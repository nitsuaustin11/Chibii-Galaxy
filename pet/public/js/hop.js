// Hop test: one motion only. Your bunny, drawn from your own frames (a flip book), hops left and right across a plain
// side-view room. Dream mode (the same code as Pudding's) streams this to the AI video model, and the panel on the
// right shows exactly what the model is given.
import { initDream } from './dream.js';

const $ = (id) => document.getElementById(id);
const canvas = $('view');
const ctx = canvas.getContext('2d');

// ---------------------------------------------------------------- the frames
// Each frame: its size, and where the eye is in it. The eye is pinned to the bunny's position, so the head travels
// smoothly while the body changes shape around it.
const META = {
  a1: { w: 249, h: 266, eye: [52, 141] }, a2: { w: 327, h: 275, eye: [51, 130] }, a3: { w: 275, h: 273, eye: [49, 126] },
  a4: { w: 398, h: 244, eye: [61, 131] }, a5: { w: 278, h: 281, eye: [55, 145] }, a6: { w: 269, h: 275, eye: [57, 138] },
  b1: { w: 271, h: 256, eye: [45, 133] }, b2: { w: 301, h: 265, eye: [66, 131] }, b3: { w: 293, h: 270, eye: [46, 132] },
  b4: { w: 438, h: 237, eye: [64, 128] }, b5: { w: 284, h: 267, eye: [50, 133] }, b6: { w: 286, h: 267, eye: [54, 130] },
};
// One hop, in order: crouch, push off, in the air, land, settle. `move` is how much of the hop's distance is covered by
// the end of that frame; `lift` is how high it is off the floor (share of the hop height).
const HOP = [
  { k: 1, dur: 0.12, move: 0, lift: 0 },
  { k: 2, dur: 0.1, move: 0.25, lift: 0.15 },
  { k: 4, dur: 0.16, move: 0.8, lift: 1 },
  { k: 3, dur: 0.1, move: 1, lift: 0.2 },
  { k: 5, dur: 0.12, move: 1, lift: 0 },
];
const SIT = 6;
const sets = {};
for (const name of Object.keys(META)) { const img = new Image(); img.src = `sprites/bunny-hop/${name}.png`; sets[name] = img; }

// ---------------------------------------------------------------- the bunny
const bunny = { x: 0.6, dir: -1, mode: 'sit', t: 0, from: 0.6, frame: 'b6', lift: 0, sitFor: 0.8 };
const HOP_LEN = 0.2; // world units a hop covers (the floor runs from -1 to 1)
const EDGE = 0.82;
const keys = { left: false, right: false };
const setName = () => $('frames').value;

function step(dt) {
  const auto = $('auto').checked;
  const want = keys.left ? -1 : keys.right ? 1 : auto ? bunny.dir : 0;
  if (bunny.mode === 'sit') {
    bunny.frame = setName() + SIT;
    bunny.lift = 0;
    bunny.t += dt;
    if (bunny.t < bunny.sitFor || !want) return;
    if (want !== bunny.dir) { bunny.dir = want; bunny.mode = 'turn'; bunny.t = 0; return; }
    if (Math.abs(bunny.x + want * HOP_LEN) > EDGE + 0.05) {
      // at the edge: sit a moment, then turn around (on its own) or wait (when you're steering)
      if (auto && !keys.left && !keys.right) { bunny.dir = -bunny.dir; bunny.mode = 'turn'; bunny.t = 0; }
      return;
    }
    Object.assign(bunny, { mode: 'hop', t: 0, from: bunny.x });
  } else if (bunny.mode === 'turn') {
    // a quick crouch while it turns, so the flip isn't a pop
    bunny.frame = setName() + 1;
    bunny.t += dt;
    if (bunny.t > 0.25) Object.assign(bunny, { mode: 'sit', t: 0, sitFor: 0.15 });
  } else {
    bunny.t += dt;
    let at = 0, prevMove = 0, i = 0;
    for (; i < HOP.length; i++) { if (bunny.t < at + HOP[i].dur) break; at += HOP[i].dur; prevMove = HOP[i].move; }
    if (i >= HOP.length) {
      bunny.x = bunny.from + bunny.dir * HOP_LEN;
      // keep hopping while it's wanted and there's room, else sit
      const next = keys.left ? -1 : keys.right ? 1 : $('auto').checked ? bunny.dir : 0;
      const room = Math.abs(bunny.x + bunny.dir * HOP_LEN) <= EDGE + 0.05;
      if (next === bunny.dir && room) Object.assign(bunny, { t: 0, from: bunny.x });
      else Object.assign(bunny, { mode: 'sit', t: 0, sitFor: room ? 0.2 : 0.9 });
      return;
    }
    const f = HOP[i], u = (bunny.t - at) / f.dur;
    const move = prevMove + (f.move - prevMove) * u;
    bunny.x = bunny.from + bunny.dir * HOP_LEN * move;
    const prevLift = i ? HOP[i - 1].lift : 0;
    bunny.lift = prevLift + (f.lift - prevLift) * Math.sin(u * Math.PI / 2);
    bunny.frame = setName() + f.k;
  }
}

// ---------------------------------------------------------------- drawing
/** World to screen. x runs -1 (left) to 1 (right) across the room; y is height above the floor, in floor widths. */
function makeCamera(W, H) {
  const floorY = H * 0.8, half = W * 0.45;
  return { W, H, floorY, half, p: (x, y = 0) => ({ x: W / 2 + x * half, y: floorY - y * half, s: half }) };
}

function drawRoom(c, cm) {
  const { W, H, floorY } = cm;
  // wall with soft stripes, a window, a baseboard, a wooden floor
  c.fillStyle = '#f3e6d3';
  c.fillRect(0, 0, W, floorY);
  c.fillStyle = 'rgba(214, 190, 160, 0.28)';
  const sw = W / 24;
  for (let i = 0; i < 24; i += 2) c.fillRect(i * sw, 0, sw * 0.9, floorY);
  const wx = W * 0.62, wy = H * 0.12, ww = W * 0.2, wh = H * 0.34;
  c.fillStyle = '#e9dcc7';
  c.fillRect(wx - 10, wy - 10, ww + 20, wh + 20);
  const sky = c.createLinearGradient(0, wy, 0, wy + wh);
  sky.addColorStop(0, '#cfe6f2');
  sky.addColorStop(1, '#f2efe0');
  c.fillStyle = sky;
  c.fillRect(wx, wy, ww, wh);
  c.fillStyle = '#e9dcc7';
  c.fillRect(wx + ww / 2 - 4, wy, 8, wh);
  c.fillRect(wx, wy + wh / 2 - 4, ww, 8);
  c.fillStyle = '#d9c3a5';
  c.fillRect(0, floorY - H * 0.035, W, H * 0.035);
  const wood = c.createLinearGradient(0, floorY, 0, H);
  wood.addColorStop(0, '#c9a57c');
  wood.addColorStop(1, '#b38c62');
  c.fillStyle = wood;
  c.fillRect(0, floorY, W, H - floorY);
  c.strokeStyle = 'rgba(110, 76, 44, 0.25)';
  c.lineWidth = 2;
  for (const f of [0.86, 0.93]) { c.beginPath(); c.moveTo(0, H * f); c.lineTo(W, H * f); c.stroke(); }
}

function drawBunny(c, cm, showName) {
  const img = sets[bunny.frame], m = META[bunny.frame];
  if (!img?.complete || !m) return;
  const k = (cm.H * 0.3) / 270; // the bunny stands about 30% of the picture's height
  const p = cm.p(bunny.x, 0), lift = bunny.lift * cm.H * 0.1;
  // shadow on the floor, smaller while in the air
  c.fillStyle = `rgba(60, 40, 20, ${0.18 - bunny.lift * 0.08})`;
  c.beginPath();
  c.ellipse(p.x - bunny.dir * m.w * k * 0.3, cm.floorY + 2, m.w * k * (0.42 - bunny.lift * 0.1), 7, 0, 0, Math.PI * 2);
  c.fill();
  c.save();
  c.translate(p.x, cm.floorY - lift);
  if (bunny.dir > 0) c.scale(-1, 1); // the frames face left; flip them to face right
  c.drawImage(img, -m.eye[0] * k, -m.h * k, m.w * k, m.h * k);
  c.restore();
  if (showName) {
    c.font = '600 13px system-ui, sans-serif';
    c.fillStyle = 'rgba(42, 37, 48, 0.7)';
    c.textAlign = 'center';
    c.fillText(`${bunny.frame}${bunny.dir > 0 ? ' (flipped)' : ''}`, p.x, cm.floorY + 26);
  }
}

/** Draw the scene into any canvas: the page's view, or dream mode's feed. */
function render(c, cm, t, opts = {}) {
  drawRoom(c, cm);
  if (opts.guide) {
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = 'rgba(28, 22, 36, 0.55)';
    c.fillRect(0, 0, c.canvas.width, c.canvas.height);
    c.restore();
  }
  drawBunny(c, cm, opts.view && $('names').checked);
}

// ---------------------------------------------------------------- the page
let cam = makeCamera(960, 528);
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

// what the bunny is doing, in words for the model
function doing() {
  const way = bunny.dir < 0 ? 'left' : 'right';
  if (bunny.mode === 'hop') return `hopping to the ${way} across the floor, seen from the side`;
  if (bunny.mode === 'turn') return `turning around to face the ${way}`;
  return `sitting still on the floor, facing ${way}, seen from the side`;
}
function startPose() { Object.assign(bunny, { x: 0.6, dir: -1, mode: 'sit', t: 0, sitFor: 0.8, lift: 0, frame: setName() + SIT }); }

const dream = initDream({
  render,
  makeCamera,
  focus: () => ({ x: bunny.x, y: 0.18, z: 0 }), // the middle of the bunny (it's about 30% of the picture tall)
  doing,
  startPose,
  frameAnchor: true,
});

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  step(dt);
  render(ctx, cam, now / 1000, { view: true });
  dream.frame(now / 1000);
  $('now').textContent = doing();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---------------------------------------------------------------- steering: arrow keys, or hold the buttons
addEventListener('keydown', (e) => {
  if (e.key === 'ArrowLeft') { keys.left = true; e.preventDefault(); }
  if (e.key === 'ArrowRight') { keys.right = true; e.preventDefault(); }
});
addEventListener('keyup', (e) => {
  if (e.key === 'ArrowLeft') keys.left = false;
  if (e.key === 'ArrowRight') keys.right = false;
});
for (const [id, side] of [['go-left', 'left'], ['go-right', 'right']]) {
  const b = $(id);
  const on = (e) => { e.preventDefault(); keys[side] = true; };
  const off = () => { keys[side] = false; };
  b.addEventListener('pointerdown', on);
  b.addEventListener('pointerup', off);
  b.addEventListener('pointerleave', off);
  b.addEventListener('pointercancel', off);
}

window.__hop = { bunny, keys };

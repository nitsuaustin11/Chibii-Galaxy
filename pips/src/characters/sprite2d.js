// A 2D buddy: one picture in a box, brought to life with small tweens (breathing, wobbling, hops) and tiny
// solid decorations (sparkles, hearts, a sweat drop, a "!"). Everything is solid, never faded, so the
// chroma key cuts cleanly around it.

const SVG = 'http://www.w3.org/2000/svg';
const INK = '#5a3a22';
const MOODS = ['content', 'happy', 'joy', 'sad', 'surprised'];

// little solid shapes, drawn in a 20 x 20 box centred on 0,0
const SHAPES = {
  sparkle: { d: 'M0,-9 C1,-3 3,-1 9,0 C3,1 1,3 0,9 C-1,3 -3,1 -9,0 C-3,-1 -1,-3 0,-9 Z', fill: '#ffd85a' },
  heart: { d: 'M0,7 C-6,2 -9,-1 -9,-4 C-9,-7 -6,-9 -3.5,-8 C-2,-7.5 -1,-6.5 0,-5 C1,-6.5 2,-7.5 3.5,-8 C6,-9 9,-7 9,-4 C9,-1 6,2 0,7 Z', fill: '#ff7aa8' },
  drop: { d: 'M0,-9 C3,-4 6,0 6,3 C6,6.5 3.3,9 0,9 C-3.3,9 -6,6.5 -6,3 C-6,0 -3,-4 0,-9 Z', fill: '#8fd3f4' },
  bang: { d: 'M-2.6,-9 L2.6,-9 L1.6,3 L-1.6,3 Z M0,4.6 A2.4,2.4 0 1 1 0,9.4 A2.4,2.4 0 1 1 0,4.6 Z', fill: '#ffd85a' },
};

function shapeEl(kind) {
  const s = SHAPES[kind];
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '-11 -11 22 22');
  svg.setAttribute('aria-hidden', 'true');
  svg.dataset.fx = kind;
  const p = document.createElementNS(SVG, 'path');
  p.setAttribute('d', s.d);
  p.setAttribute('fill', s.fill);
  p.setAttribute('stroke', INK);
  p.setAttribute('stroke-width', '1.6');
  p.setAttribute('stroke-linejoin', 'round');
  svg.appendChild(p);
  Object.assign(svg.style, { position: 'absolute', left: '0', top: '0', overflow: 'visible', pointerEvents: 'none', transformOrigin: '50% 50%' });
  return svg;
}

const ease = {
  outBack: (u) => 1 + 2.7 * (u - 1) ** 3 + 1.7 * (u - 1) ** 2,
  inOut: (u) => (u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2),
};

/** Load a picture ahead of time (so the buddy never pops in blank). */
export function preloadImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(img);
    img.src = src;
  });
}

/** Build a 2D buddy from a picture path. Returns the same shape as every character. */
// Options for buddies that bring their own animation (see clip2d.js): `media` replaces the picture,
// `talkWobble: false` keeps it still while talking, `autoFlip: false` stops it turning round on look().
export async function createSprite2d(src, { sizePx = 160, media = null, talkWobble = true, autoFlip = true, still = false } = {}) {
  const img = media || await preloadImage(src);
  if (!media) {
    img.alt = '';
    img.draggable = false;
    Object.assign(img.style, { position: 'absolute', left: '0', top: '0', width: '100%', height: '100%', objectFit: 'contain', objectPosition: '50% 100%', display: 'block', userSelect: 'none' });
  }

  const el = document.createElement('div');
  el.className = 'sb-character sb-2d';
  Object.assign(el.style, { position: 'absolute', left: '0', top: '0', transformOrigin: '50% 100%', pointerEvents: 'none', overflow: 'visible' });
  const body = document.createElement('div'); // the part that squashes, leans and hops (pivot at the feet)
  Object.assign(body.style, { position: 'absolute', inset: '0', transformOrigin: '50% 100%', willChange: 'transform' });
  body.appendChild(img);
  const fx = document.createElement('div'); // sparkles, hearts and friends float here
  Object.assign(fx.style, { position: 'absolute', inset: '0', pointerEvents: 'none', overflow: 'visible' });
  el.append(body, fx);

  let size = 160;
  function setSize(px) {
    const n = Number(px);
    size = Number.isFinite(n) ? Math.round(Math.min(2000, Math.max(16, n))) : 160;
    el.style.width = `${size}px`;
    el.style.height = `${size}px`;
  }
  setSize(sizePx);

  // ---------- state ----------
  const phase = Math.random() * 10;
  let clock = 0;
  let mood = 'happy', moodAt = 0;
  let talking = false;
  let lookX = 0, lean = 0, facing = 1;
  let hy = 0, hv = 0; // hop height and speed, in box heights
  let pop = 0, popv = 0; // springy stretch (+ taller, - squashed)
  let nextFx = 0;
  const bits = []; // decorations alive right now
  let bang = null, drop = null;
  // studio tuning (see src/shared/tuning.js): breathing, talk wiggle, hop height, when the startle goes off
  const T = { breathe: 0.012, talkWobble: 0.015, hopHeight: 0.09, startleAt: 0 };
  let startleDue = null; // clock time for a startle pop that waits (startleAt)

  // a decoration: grows in, drifts, shrinks away (never fades, so it stays solid)
  function spawn(kind, { x, y, vx = 0, vy = 0, life = 1, scale = 1, spin = 0 }) {
    const node = shapeEl(kind);
    fx.appendChild(node);
    const b = { node, x, y, vx, vy, life, scale, spin, born: clock };
    bits.push(b);
    return b;
  }
  function placeBit(b, age) {
    const u = Math.min(1, age / b.life);
    const grow = Math.min(1, age / 0.16), shrink = Math.min(1, (1 - u) / 0.25);
    const k = b.scale * ease.outBack(Math.min(1, grow)) * Math.max(0, shrink);
    const px = (b.x + b.vx * age) * size, py = (b.y + b.vy * age) * size;
    const w = size * 0.17;
    b.node.style.width = b.node.style.height = `${w}px`;
    b.node.style.transform = `translate(${px - w / 2}px, ${py - w / 2}px) rotate(${b.spin * age}rad) scale(${Math.max(0.001, k)})`;
  }
  function clearBit(b) {
    if (!b) return null;
    b.life = Math.min(b.life, clock - b.born + 0.25); // shrink out now
    return null;
  }

  function sparkleBurst() {
    for (let i = 0; i < 7; i++) {
      const a = -Math.PI / 2 + (i - 3) * 0.42;
      spawn('sparkle', { x: 0.5 + Math.cos(a) * 0.22, y: 0.32 + Math.sin(a) * 0.2, vx: Math.cos(a) * 0.35, vy: Math.sin(a) * 0.35, life: 0.7 + Math.random() * 0.25, scale: 0.7 + Math.random() * 0.5, spin: 3 });
    }
  }

  function setMood(m) {
    if (!MOODS.includes(m)) return;
    const was = mood;
    mood = m;
    moodAt = clock;
    bang = clearBit(bang);
    drop = clearBit(drop);
    if (m === 'joy') { hop(); sparkleBurst(); }
    else if (m === 'surprised') {
      if (T.startleAt > 0) startleDue = clock + T.startleAt;
      else startleNow();
    } else if (m === 'sad') {
      popv -= 1.2;
      drop = spawn('drop', { x: 0.78, y: 0.24, vy: 0.04, life: 2.4, scale: 1 });
    } else if (m === 'happy' && was !== 'happy') {
      spawn('heart', { x: 0.7, y: 0.25, vy: -0.12, life: 1.2, scale: 0.8 });
    }
    nextFx = clock + 0.9;
  }
  function startleNow() {
    startleDue = null;
    popv += 3.2; // quick stretch up
    bang = clearBit(bang);
    bang = spawn('bang', { x: 0.8, y: 0.1, life: 1.6, scale: 1.5 });
  }
  function setTuning(t) {
    for (const k of Object.keys(T)) if (t && Number.isFinite(Number(t[k]))) T[k] = Number(t[k]);
    // squash, lean and hop around its feet point (studio), not just the bottom middle of the box
    if (t && Number.isFinite(Number(t.feetX)) && Number.isFinite(Number(t.feetY))) body.style.transformOrigin = `${t.feetX * 100}% ${t.feetY * 100}%`;
  }
  /** Walking along an edge: -1 = to its left, 1 = to its right, 0 = standing. A picture just turns that way. */
  function walk(dir) { look(dir ? Math.sign(dir) * 0.6 : 0); }
  function talk(on) { talking = !!on; }
  function look(x) {
    const n = Number(x);
    lookX = Number.isFinite(n) ? Math.max(-1, Math.min(1, n)) : 0;
  }
  function hop() {
    if (hy > 0.01) return;
    hv = Math.sqrt(2 * 5 * Math.max(0, T.hopHeight)); // hopHeight of its height (9% unless tuned)
    popv -= 1.5; // crouch first
  }

  function update(dt, t) {
    if (destroyed) return;
    const time = Number.isFinite(t) ? t : clock + (Number(dt) || 0);
    const step = Math.min(0.05, Math.max(0, Number.isFinite(dt) ? dt : time - clock));
    clock = time;

    // springy stretch
    popv += (-90 * pop - 9 * popv) * step;
    pop = Math.max(-0.18, Math.min(0.2, pop + popv * step));

    // hop with gravity, a little squash when landing
    if (hy > 0 || hv > 0) {
      hv -= 5 * step;
      hy += hv * step;
      if (hy <= 0) { hy = 0; hv = 0; popv -= 1.4; }
    }

    // mood poses
    const since = clock - moodAt;
    // calm on purpose: no side-to-side rocking, only a soft breath (none at all for video buddies, who move by themselves)
    if (startleDue !== null && clock >= startleDue) startleNow();
    let breatheAmp = T.breathe, breatheSpeed = 2.1, sway = 0, droop = 0;
    if (mood === 'joy') { breatheAmp = T.breathe * 2; breatheSpeed = 3.6; }
    if (mood === 'sad') { breatheAmp = T.breathe * 0.66; breatheSpeed = 1.3; droop = 0.04; sway = 0.04; }
    if (mood === 'content') breatheAmp = T.breathe * 0.85;
    if (still) { sway = 0; droop = 0; }

    // little extras now and then
    if (clock > nextFx) {
      if (mood === 'happy') spawn('heart', { x: 0.25 + Math.random() * 0.5, y: 0.2, vx: (Math.random() - 0.5) * 0.06, vy: -0.14, life: 1.3, scale: 0.55 + Math.random() * 0.3 });
      if (mood === 'joy') { if (Math.random() < 0.35) hop(); spawn('sparkle', { x: 0.2 + Math.random() * 0.6, y: 0.1 + Math.random() * 0.3, life: 0.6, scale: 0.6, spin: 2 }); }
      if (mood === 'sad' && !drop) drop = spawn('drop', { x: 0.78, y: 0.24, vy: 0.04, life: 2.4, scale: 1 });
      nextFx = clock + (mood === 'joy' ? 0.7 : 1.5) + Math.random() * 0.8;
    }
    if (drop && clock - drop.born > drop.life) drop = null;
    if (bang && clock - bang.born > bang.life) bang = null;
    if (mood === 'surprised' && since > 1.2 && !bang) moodAt = clock; // keep it calm after the first pop

    // talking: a quick wobble and bob
    let wobble = 0, bob = 0;
    if (talking && talkWobble) {
      wobble = Math.sin(time * 15 + phase) * T.talkWobble;
      bob = Math.abs(Math.sin(time * 11 + phase)) * T.talkWobble * 1.3;
    }

    // looking: lean toward the side, and turn round when looking far to one side
    lean += ((still ? 0 : lookX * 0.06) - lean) * Math.min(1, step * 8);
    const want = autoFlip && lookX < -0.5 ? -1 : 1;
    facing += (want - facing) * Math.min(1, step * 10);

    const breathe = Math.sin(time * breatheSpeed + phase) * breatheAmp;
    const s = breathe + pop + bob - droop;
    const sy = 1 + s, sx = 1 - s * 0.55;
    const rot = sway + wobble + lean;
    const lift = hy * size;
    const flip = Math.abs(facing) < 0.05 ? 0.05 * Math.sign(facing || 1) : facing;
    body.style.transform = `translateY(${-lift}px) rotate(${rot}rad) scale(${sx * flip}, ${sy})`;

    // decorations
    for (let i = bits.length - 1; i >= 0; i--) {
      const b = bits[i];
      const age = clock - b.born;
      if (age >= b.life) { b.node.remove(); bits.splice(i, 1); }
      else placeBit(b, age);
    }
  }

  let destroyed = false;
  function destroy() {
    destroyed = true;
    bits.length = 0;
    el.remove();
  }

  update(0, 0);
  return { el, setSize, setMood, setTuning, talk, look, hop, walk, update, destroy };
}

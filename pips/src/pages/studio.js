// The character studio (/studio), for the pips team only: tune how each character moves and sits, watch it in a
// live preview, then save the tuning for every overlay. The server checks who may save (ADMIN_EMAILS); this page
// only hides itself from everyone else.
import { initAuth, onUser, currentUser, authMode, signInEmail } from './auth.js';
import { api, characterTuning } from './api.js';
import { defaults, sanitize } from '../shared/config.js';
import { TUNING_FIELDS, TUNING_DEFAULTS, CHARACTER_TUNING, cleanTuning, tuningFor } from '../shared/tuning.js';
import { CHARACTERS } from '../characters/index.js';
import { createStage } from '../overlay/engine.js';
import { createCharacter } from '../characters/index.js';
import { CLIP_NAMES, clipsSupported } from '../characters/clip2d.js';

const $ = (id) => document.getElementById(id);
const show = (name) => { for (const v of ['loading', 'gate', 'app']) $(`view-${v}`).hidden = v !== name; };

// What each knob means, in plain words. fmt turns the stored number into what the knob shows.
const pct = (v) => `${Math.round(v * 100)}%`;
const sec = (v) => `${v.toFixed(2)} s`;
const GROUPS = [
  { title: 'Where it sits', hint: 'Its feet and middle are set by clicking on its picture above. Use the Island view to check its feet, and Climb in to check the edge.', knobs: [
    ['reach', 'How far in at an edge', 'The most of its body that comes into the screen. Short, stout characters look best at 100%; tall ones like Biz about half.', pct],
    ['scale', 'Size', 'Its size next to the other characters.', pct],
  ] },
  { title: 'Climbing in', hint: 'How it climbs over the edge into the stream, and drops back out.', knobs: [
    ['climbTime', 'Climb time', 'Seconds from out of sight to fully in.', sec],
    ['climbPulls', 'Pulls', '1 = one smooth rise. 2–4 = pull, hold, pull… like climbing hand over hand.', (v) => String(v)],
    ['climbHop', 'Hop at the top', 'A little hop once it is in.', null],
    ['leaveTime', 'Drop-out time', 'Seconds to drop back out of sight.', sec],
  ] },
  { title: 'Moving', hint: '', knobs: [
    ['walkSpeed', 'Walk speed', 'Body heights per second, when an entry walks along the edge. Match it to the walk animation so its feet don’t slide.', (v) => `${v.toFixed(2)}/s`],
    ['hopHeight', 'Hop height', 'How high a hop goes, as a share of its height.', pct],
  ] },
  { title: 'Startle timing', hint: '', knobs: [
    ['startleAt', 'Pop and spark at', '', sec],
  ] },
  { title: 'Idle and talking', hint: 'Small tween moves on top of the picture. Video characters usually want 0 here: their clips already move.', knobs: [
    ['breathe', 'Breathing', 'A soft up-and-down while idle. 0 = still.', (v) => v.toFixed(3)],
    ['talkWobble', 'Talk wiggle', 'The little wiggle while talking. 0 = none.', (v) => v.toFixed(3)],
  ] },
];
const TALK = [
  { to: 'mochi_cat', q: 'how is everyone doing', text: 'So cozy in here tonight, thanks for hanging out!' },
  { to: 'kai_88', q: 'what are you?', text: 'I’m the stream’s little helper. Ask me anything!' },
  { to: 'sunnybee', q: 'followed', text: 'Eee, a new friend! Thanks for following!' },
];

let saved = {}; // what the server has
let working = {}; // what the preview shows (saved + unsaved changes)
let id = CHARACTERS[0].id;
let view = 'peek';
let bg = '#00ff00';
let stage = null;
let talkN = 0;

const info = () => CHARACTERS.find((c) => c.id === id) || CHARACTERS[0];
const isDirty = () => JSON.stringify(cleanTuning(working)) !== JSON.stringify(cleanTuning(saved));
const changedFor = (cid) => JSON.stringify(working[cid] || {}) !== JSON.stringify(saved[cid] || {});

function say(text, kind = '') {
  $('msg').textContent = text;
  $('msg').className = `msg ${kind}`;
}

// ---------------------------------------------------------------- the preview
function stageConfig() {
  const c = info();
  const walk = view === 'walk';
  return sanitize({
    ...defaults(),
    character: c.id,
    name: c.name,
    mode: view === 'island' ? 'island' : 'edge',
    aspect: '9:16',
    chroma: bg,
    size: 0.3,
    shroud: { style: 'none', color: '#f4e9d2' },
    entries: [walk ? { edge: 2, t: 0.2, kind: 'walk', t2: 0.8, depth: 1 } : { edge: 2, t: 0.5, kind: 'peek', t2: 0.5, depth: 1 }],
    islands: [{ x: 0.5, y: 0.8, w: 0.46 }],
    sound: { voice: false, volume: 0 },
  });
}

async function startStage() {
  stage = await createStage($('stage'), stageConfig(), { mode: 'studio', tuning: working });
  $('stage').style.background = bg;
  setTimeout(() => stage.act('enter'), 400);
  setInterval(() => {
    const p = stage.phase;
    $('phase').textContent = view === 'island' ? 'On the island' : { away: 'Out of sight', entering: 'Climbing in…', in: 'In', leaving: 'Dropping out…' }[p] || '';
  }, 150);
}

function restage(enter = true) {
  if (!stage) return;
  stage.setConfig(stageConfig());
  stage.setTuning(working);
  $('stage').style.background = bg;
  $('act-walk').setAttribute('aria-pressed', 'false');
  if (enter && view !== 'island') setTimeout(() => stage.act('enter'), 250);
}

// ---------------------------------------------------------------- the knobs
function value(field) {
  return tuningFor(id, working)[field];
}

function setValue(field, v) {
  const f = TUNING_FIELDS[field];
  if (!f.bool) v = Number((Math.round(Math.min(f.max, Math.max(f.min, v)) / f.step) * f.step).toFixed(4));
  const mine = { ...(working[id] || {}) };
  // store a field only when it differs from this character's starting point, so "reset" stays meaningful
  const start = { ...TUNING_DEFAULTS, ...(CHARACTER_TUNING[id] || {}) }[field];
  if (v === start) delete mine[field];
  else mine[field] = v;
  if (Object.keys(mine).length) working[id] = mine;
  else delete working[id];
  stage?.setTuning(working);
  sync();
  drawPoints();
}

function renderKnobs() {
  const box = $('knobs');
  box.textContent = '';
  const clip = info().kind === 'clip';
  for (const g of GROUPS) {
    const sec = document.createElement('section');
    sec.className = 'card group';
    const h = document.createElement('h2');
    h.textContent = g.title;
    sec.append(h);
    let hint = g.hint;
    if (g.title === 'Startle timing') {
      hint = clip
        ? 'This character has a startle clip: the pop and sparks go off this many seconds into the clip. Press Startle and line it up with the jump.'
        : 'How long after the startle the pop and sparks go off. 0 = at once.';
    }
    if (hint) {
      const p = document.createElement('p');
      p.className = 'hint';
      p.textContent = hint;
      sec.append(p);
    }
    for (const [field, label, help, fmt] of g.knobs) {
      const f = TUNING_FIELDS[field];
      const row = document.createElement('div');
      row.className = 'knob';
      row.dataset.field = field;
      const lab = document.createElement('label');
      lab.htmlFor = `k-${field}`;
      lab.textContent = label;
      const input = document.createElement('input');
      input.id = `k-${field}`;
      if (f.bool) {
        input.type = 'checkbox';
        input.checked = !!value(field);
        input.addEventListener('change', () => setValue(field, input.checked));
        lab.prepend(input, ' ');
        row.append(lab);
      } else {
        const out = document.createElement('output');
        out.htmlFor = input.id;
        Object.assign(input, { type: 'range', min: String(f.min), max: String(f.max), step: String(f.step), value: String(value(field)) });
        out.textContent = fmt(value(field));
        input.addEventListener('input', () => {
          const v = Number(input.value);
          out.textContent = fmt(v);
          setValue(field, v);
        });
        row.append(lab, out, input);
      }
      if (help) {
        const p = document.createElement('p');
        p.className = 'hint';
        p.textContent = help;
        row.append(p);
      }
      sec.append(row);
    }
    box.append(sec);
  }
  sync();
}

function renderPick() {
  const box = $('pick');
  box.textContent = '';
  for (const c of CHARACTERS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.id = c.id;
    b.setAttribute('aria-pressed', String(c.id === id));
    const img = document.createElement('img');
    img.src = c.thumb;
    img.alt = '';
    const name = document.createElement('span');
    name.textContent = c.name;
    const dot = document.createElement('i');
    dot.className = 'dot';
    dot.title = 'Changed';
    b.append(img, name, dot);
    b.addEventListener('click', () => {
      if (id === c.id) return;
      id = c.id;
      for (const o of box.children) o.setAttribute('aria-pressed', String(o.dataset.id === id));
      renderKnobs();
      restage();
      anim = 'still';
      renderAnims();
    });
    box.append(b);
  }
}

/** Marks what changed, and turns Save / Undo on or off. */
function sync() {
  const mine = working[id] || {}, theirs = saved[id] || {};
  for (const row of document.querySelectorAll('.knob')) {
    const f = row.dataset.field;
    row.classList.toggle('changed', JSON.stringify(mine[f]) !== JSON.stringify(theirs[f]));
  }
  for (const b of $('pick').children) b.classList.toggle('changed', changedFor(b.dataset.id));
  const dirty = isDirty();
  $('save').disabled = !dirty;
  $('undo').disabled = !dirty;
  if (dirty && !$('msg').textContent) say('Unsaved changes.');
  if (!dirty && $('msg').textContent === 'Unsaved changes.') say('');
}


// ---------------------------------------------------------------- the editor
// One animation at a time, drawn in the same square box the overlay uses (feet at the bottom middle, picture fitted
// inside). Click on it to place a point. Points are stored as shares of the box (0..1), so they hold at any size.
const FPS = 24; // the clips are made at 24 frames a second
const NS = 'http://www.w3.org/2000/svg';
const LABELS = { still: 'Still picture', glance: 'Glance', think: 'Think', turn: 'Turn', startle: 'Startle', 'talk-left': 'Talk (left)', 'talk-right': 'Talk (right)', walk: 'Walk' };
let anim = 'still';
let tool = 'feet'; // what a click places: feet | center | walkA | walkB
let video = null; // the clip being worked on
let preview3d = null; // a live 3D buddy, for 3D characters' still
let raf = 0;
let walkA = null, walkB = null; // { x, y, t }: the same planted foot at two moments of the walk clip
let treadmill = false;
let popUntil = 0, lastTime = 0;

function animList() {
  const c = info();
  const list = [{ name: 'still', ok: true }];
  if (c.kind === 'clip') {
    for (const n of CLIP_NAMES) list.push({ name: n, ok: (c.anims || []).includes(n) && clipsSupported() });
  } else {
    list.push({ name: 'walk', ok: false });
  }
  return list;
}

function renderAnims() {
  const box = $('anims');
  box.textContent = '';
  for (const a of animList()) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = LABELS[a.name] || a.name;
    b.setAttribute('aria-pressed', String(a.name === anim));
    b.disabled = !a.ok;
    if (!a.ok) b.title = info().kind === 'clip' && !clipsSupported() ? 'Clips play in Chrome only.' : 'Not made yet.';
    b.addEventListener('click', () => { anim = a.name; renderAnims(); });
    box.append(b);
  }
  openAnim();
}

function stopMedia() {
  cancelAnimationFrame(raf);
  raf = 0;
  if (video) { video.pause(); video.removeAttribute('src'); video.load(); video = null; }
  if (preview3d) { try { preview3d.destroy(); } catch { /* gone */ } preview3d = null; }
  $('ed-media').textContent = '';
  treadmill = false;
}

async function openAnim() {
  stopMedia();
  const c = info();
  const media = $('ed-media');
  walkA = walkB = null;
  if (tool === 'walkA' || tool === 'walkB') tool = 'feet';
  if (anim === 'still') {
    if (c.kind === '3d') {
      try {
        preview3d = await createCharacter(c.id, { sizePx: Math.round($('ed-box').clientWidth || 360) });
        Object.assign(preview3d.el.style, { position: 'absolute', left: '0', top: '0' });
        media.append(preview3d.el);
      } catch { /* no WebGL: the picture below */ }
    }
    if (!preview3d) {
      const img = new Image();
      img.alt = '';
      img.draggable = false;
      img.src = c.kind === 'clip' ? `${c.clips}idle.webp` : c.art || c.thumb;
      Object.assign(img.style, { width: '100%', height: '100%', objectFit: 'contain', objectPosition: '50% 100%', display: 'block' });
      media.append(img);
    }
  } else {
    video = document.createElement('video');
    Object.assign(video, { muted: true, playsInline: true, preload: 'auto', loop: anim === 'walk' });
    video.setAttribute('muted', '');
    video.src = `${c.clips}${anim}.webm`;
    Object.assign(video.style, { width: '100%', height: '100%', objectFit: 'contain', objectPosition: '50% 100%', display: 'block' });
    media.append(video);
    video.addEventListener('loadedmetadata', () => { $('ed-time').max = String(video.duration || 1); syncClock(); });
    video.addEventListener('play', () => { $('ed-play').textContent = 'Pause'; });
    video.addEventListener('pause', () => { $('ed-play').textContent = 'Play'; treadmill = false; renderTools(); });
  }
  $('scrub').hidden = !video;
  renderTools();
  tick();
}

/** The words and buttons beside the picture, for the animation picked. */
function renderTools() {
  const c = info();
  $('ed-title').textContent = `${c.name} · ${LABELS[anim]}`;
  const help = {
    still: 'Click where its feet touch the ground (red) and the middle of its body (blue). The feet point is what sits on the island or the edge, and what it turns around; the cloud, aura and speech bubble centre on the middle.',
    startle: 'Scrub to the frame where it jumps, then press Mark the jump here. The pop and sparks go off at that moment, on its middle point.',
    walk: 'Match its walk to the ground so its feet don’t slide. Scrub to a frame where one foot is flat on the ground and click that foot (A). Step on a few frames, while the same foot is still down, and click it again (B). The distance between them, over the time between them, is how fast it really walks.',
  }[anim] || 'Check that its feet stay on the red line through this clip. You can still move the feet and middle points here.';
  $('ed-help').textContent = help;
  const tools = $('ed-tools');
  tools.textContent = '';
  const opts = [['feet', 'Place feet'], ['center', 'Place middle']];
  if (anim === 'walk') opts.push(['walkA', 'Foot at A'], ['walkB', 'Foot at B']);
  for (const [t, label] of opts) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn btn-ghost btn-sm';
    b.textContent = label;
    b.setAttribute('aria-pressed', String(tool === t));
    b.addEventListener('click', () => { tool = t; renderTools(); $('ed-box').focus(); });
    tools.append(b);
  }
  const extra = $('ed-extra');
  extra.textContent = '';
  const out = document.createElement('div');
  out.className = 'readout';
  const T = tuningFor(id, working);
  const lines = [`feet   ${pct(T.feetX)} across, ${pct(T.feetY)} down`, `middle ${pct(T.centerX)} across, ${pct(T.centerY)} down`];
  const btn = (label, fn, primary = false) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `btn ${primary ? 'btn-primary' : 'btn-ghost'} btn-sm`;
    b.textContent = label;
    b.addEventListener('click', fn);
    return b;
  };
  const row = document.createElement('div');
  row.className = 'tools';
  if (anim === 'startle') {
    lines.push(`jump at ${sec(T.startleAt)}`);
    row.append(
      btn('Mark the jump here', () => { if (video) { setValue('startleAt', video.currentTime); renderTools(); } }, true),
      btn('Play from the start', () => { if (video) { video.currentTime = 0; video.play(); } }),
    );
  }
  if (anim === 'walk') {
    const speed = walkSpeedFromPoints();
    lines.push(`A      ${walkA ? `${walkA.t.toFixed(2)} s` : '–'}`, `B      ${walkB ? `${walkB.t.toFixed(2)} s` : '–'}`);
    lines.push(speed ? `its feet move ${speed.toFixed(2)} body heights a second` : 'place A and B to measure');
    lines.push(`walk speed now ${T.walkSpeed.toFixed(2)}/s`);
    const use = btn('Use this speed', () => { setValue('walkSpeed', speed); renderTools(); }, true);
    use.disabled = !speed;
    const tm = btn(treadmill ? 'Stop the ground test' : 'Test on moving ground', () => {
      if (!video) return;
      treadmill = !treadmill;
      if (treadmill) video.play(); else video.pause();
      renderTools();
    });
    row.append(use, tm);
    const p = document.createElement('p');
    p.className = 'hint';
    p.textContent = 'Moving ground: the ticks on the red line slide at the walk speed. When it is right, a planted foot moves with the ticks instead of skating over them.';
    extra.append(p);
  }
  out.textContent = lines.join('\n');
  out.style.whiteSpace = 'pre';
  extra.prepend(out);
  if (row.childElementCount) extra.append(row);
  drawPoints();
}

function walkSpeedFromPoints() {
  if (!walkA || !walkB) return 0;
  const dt = Math.abs(walkB.t - walkA.t);
  if (dt < 0.02) return 0;
  return Math.abs(walkB.x - walkA.x) / dt; // the box is one body height tall, so box shares are body heights
}

// ---- the points
function svgEl(tag, attrs, parent) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  parent.append(el);
  return el;
}

function drawPoints() {
  const svg = $('ed-svg');
  if (!svg) return;
  svg.textContent = '';
  const T = tuningFor(id, working);
  const fx = T.feetX * 1000, fy = T.feetY * 1000, cx = T.centerX * 1000, cy = T.centerY * 1000;
  // the ground: a line through the feet, with ticks that slide during the moving-ground test
  svgEl('line', { x1: 0, y1: fy, x2: 1000, y2: fy, stroke: '#d92b2b', 'stroke-width': 3, 'stroke-dasharray': '14 10', opacity: 0.8 }, svg);
  const shift = treadmill && video ? (((-video.currentTime * T.walkSpeed * 1000) % 100) + 100) % 100 : 0;
  if (anim === 'walk') for (let x = shift - 100; x < 1100; x += 100) svgEl('line', { x1: x, y1: fy, x2: x, y2: fy + 26, stroke: '#d92b2b', 'stroke-width': 5 }, svg);
  // middle
  svgEl('circle', { cx, cy, r: 26, fill: 'none', stroke: '#2b6fd9', 'stroke-width': 6 }, svg);
  svgEl('line', { x1: cx - 46, y1: cy, x2: cx + 46, y2: cy, stroke: '#2b6fd9', 'stroke-width': 4 }, svg);
  svgEl('line', { x1: cx, y1: cy - 46, x2: cx, y2: cy + 46, stroke: '#2b6fd9', 'stroke-width': 4 }, svg);
  svgEl('text', { x: cx + 34, y: cy - 30, fill: '#2b6fd9' }, svg).textContent = 'middle';
  // feet
  svgEl('circle', { cx: fx, cy: fy, r: 18, fill: '#d92b2b', stroke: '#fff', 'stroke-width': 5 }, svg);
  svgEl('text', { x: fx + 26, y: fy - 24, fill: '#d92b2b' }, svg).textContent = 'feet';
  // the walk measure
  if (anim === 'walk') {
    if (walkA && walkB) svgEl('line', { x1: walkA.x * 1000, y1: walkA.y * 1000, x2: walkB.x * 1000, y2: walkB.y * 1000, stroke: '#15171c', 'stroke-width': 4, 'stroke-dasharray': '8 8' }, svg);
    for (const [pt, name] of [[walkA, 'A'], [walkB, 'B']]) {
      if (!pt) continue;
      svgEl('circle', { cx: pt.x * 1000, cy: pt.y * 1000, r: 16, fill: '#15171c', stroke: '#fff', 'stroke-width': 5 }, svg);
      svgEl('text', { x: pt.x * 1000 - 10, y: pt.y * 1000 - 28, fill: '#15171c' }, svg).textContent = name;
    }
  }
  // the startle pop, when the clip passes the jump time
  if (performance.now() < popUntil) svgEl('circle', { cx, cy, r: 120, fill: 'none', stroke: '#d92b2b', 'stroke-width': 10, opacity: 0.85 }, svg);
}

function place(x, y, which = tool) {
  x = Math.min(1, Math.max(0, x));
  y = Math.min(1, Math.max(0, y));
  if (which === 'feet') { setValue('feetX', x); setValue('feetY', y); }
  else if (which === 'center') { setValue('centerX', x); setValue('centerY', y); }
  else if (which === 'walkA' || which === 'walkB') {
    const pt = { x, y, t: video ? video.currentTime : 0 };
    if (which === 'walkA') { walkA = pt; tool = 'walkB'; } else walkB = pt;
  }
  renderTools();
}

function boxPoint(e) {
  const r = $('ed-box').getBoundingClientRect();
  return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
}

/** Which point is under the pointer (so it can be dragged), if any. */
function grab(x, y) {
  const T = tuningFor(id, working);
  const near = (px, py) => Math.hypot(px - x, py - y) < 0.05;
  if (near(T.feetX, T.feetY)) return 'feet';
  if (near(T.centerX, T.centerY)) return 'center';
  return null;
}

let dragging = null;
$('ed-box').addEventListener('pointerdown', (e) => {
  const [x, y] = boxPoint(e);
  const g = tool === 'walkA' || tool === 'walkB' ? null : grab(x, y);
  dragging = g || tool;
  if (dragging === 'walkA' || dragging === 'walkB') { place(x, y, dragging); dragging = null; return; }
  $('ed-box').setPointerCapture(e.pointerId);
  place(x, y, dragging);
});
$('ed-box').addEventListener('pointermove', (e) => {
  if (!dragging) return;
  const [x, y] = boxPoint(e);
  place(x, y, dragging);
});
for (const ev of ['pointerup', 'pointercancel']) $('ed-box').addEventListener(ev, () => { dragging = null; });
$('ed-box').addEventListener('keydown', (e) => {
  const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (!d || (tool !== 'feet' && tool !== 'center')) return;
  e.preventDefault();
  const T = tuningFor(id, working);
  const step = e.shiftKey ? 0.02 : 0.005;
  const [x, y] = tool === 'feet' ? [T.feetX, T.feetY] : [T.centerX, T.centerY];
  place(x + d[0] * step, y + d[1] * step);
});

// ---- the clip controls
function syncClock() {
  if (!video) return;
  const t = video.currentTime, d = video.duration || 0;
  $('ed-time').value = String(t);
  $('ed-clock').textContent = `${t.toFixed(2)} / ${d ? d.toFixed(2) : '–'} s`;
  const mark = $('ed-mark');
  mark.hidden = anim !== 'startle' || !d;
  if (!mark.hidden) mark.style.left = `${Math.min(100, (tuningFor(id, working).startleAt / d) * 100)}%`;
}

function tick() {
  if (video) {
    const T = tuningFor(id, working);
    if (anim === 'startle' && !video.paused && lastTime < T.startleAt && video.currentTime >= T.startleAt) popUntil = performance.now() + 350;
    lastTime = video.currentTime;
    syncClock();
  }
  if (preview3d) { try { preview3d.update(1 / 60, performance.now() / 1000); } catch { /* skip a frame */ } }
  if ((video && !video.paused) || treadmill || performance.now() < popUntil + 50) drawPoints();
  raf = requestAnimationFrame(tick);
}

$('ed-play').addEventListener('click', () => {
  if (!video) return;
  if (video.paused) { if (video.ended) video.currentTime = 0; video.play(); } else video.pause();
});
const step = (n) => { if (!video) return; video.pause(); video.currentTime = Math.min(video.duration || 0, Math.max(0, video.currentTime + n / FPS)); };
$('ed-back').addEventListener('click', () => step(-1));
$('ed-fwd').addEventListener('click', () => step(1));
$('ed-time').addEventListener('input', () => { if (video) { video.pause(); video.currentTime = Number($('ed-time').value); } });

// ---------------------------------------------------------------- buttons
for (const b of document.querySelectorAll('[data-act]')) {
  b.addEventListener('click', () => {
    if (!stage) return;
    if (b.dataset.act === 'walk' && view !== 'walk') return say('Pick the Walk view first.');
    stage.act(b.dataset.act);
    if (b.dataset.act === 'walk') b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true'));
  });
}
$('act-talk').addEventListener('click', () => {
  const line = TALK[talkN++ % TALK.length];
  stage?.say(line.text, { to: line.to, q: line.q });
});
for (const r of document.querySelectorAll('input[name="view"]')) {
  r.addEventListener('change', () => { view = r.value; restage(); });
}
for (const r of document.querySelectorAll('input[name="bg"]')) {
  r.addEventListener('change', () => { bg = r.value; restage(false); });
}
$('undo').addEventListener('click', () => {
  working = JSON.parse(JSON.stringify(saved));
  say('');
  renderKnobs();
  stage?.setTuning(working);
  drawPoints();
});
$('reset').addEventListener('click', () => {
  delete working[id];
  say(`${info().name} is back to the starting values. Save to make it stick.`);
  renderKnobs();
  stage?.setTuning(working);
  drawPoints();
});
$('save').addEventListener('click', async () => {
  $('save').disabled = true;
  say('Saving…');
  try {
    const res = await api('/api/tuning', { method: 'PUT', body: { tuning: cleanTuning(working) }, auth: true });
    saved = cleanTuning(res.tuning);
    working = JSON.parse(JSON.stringify(saved));
    say('Saved. Every overlay picks this up within a few minutes.', 'ok');
  } catch (err) {
    say(err.message, 'bad');
  }
  sync();
});
addEventListener('beforeunload', (e) => { if (isDirty()) { e.preventDefault(); e.returnValue = ''; } });

// ---------------------------------------------------------------- who is here
let opened = false, opening = null;
const open = () => (opening ||= openNow().finally(() => { opening = null; }));
async function openNow() {
  if (opened) return;
  if (!currentUser()) {
    $('gate-msg').textContent = authMode() === 'dev'
      ? 'Local test mode: type any email to open the studio.'
      : 'Sign in on your dashboard first (with your pips team account), then come back here.';
    $('dev-form').hidden = authMode() !== 'dev';
    show('gate');
    return;
  }
  let me;
  try {
    me = await api('/api/me', { auth: true });
  } catch (err) {
    $('gate-msg').textContent = err.message;
    show('gate');
    return;
  }
  if (!me.admin) {
    $('gate-msg').textContent = 'This page is for the pips team. Your account isn’t on the team list.';
    $('dev-form').hidden = true;
    show('gate');
    return;
  }
  opened = true;
  saved = cleanTuning(await characterTuning());
  working = JSON.parse(JSON.stringify(saved));
  show('app');
  renderPick();
  renderKnobs();
  renderAnims();
  try {
    await startStage();
  } catch {
    $('stage').textContent = 'The preview couldn’t start in this browser.';
  }
}

$('dev-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  try { await signInEmail($('dev-email').value); } catch (err) { $('gate-msg').textContent = err.message; }
});

(async () => {
  try {
    await initAuth();
  } catch (err) {
    $('gate-msg').textContent = err.message;
    show('gate');
    return;
  }
  onUser(() => open());
  open();
})();

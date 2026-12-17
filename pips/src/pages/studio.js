// The character studio (/studio), for the pips team only: tune how each character moves and sits, watch it in a
// live preview, then save the tuning for every overlay. The server checks who may save (ADMIN_EMAILS); this page
// only hides itself from everyone else.
import { initAuth, onUser, currentUser, authMode, signInEmail } from './auth.js';
import { api, characterTuning } from './api.js';
import { defaults, sanitize } from '../shared/config.js';
import { TUNING_FIELDS, TUNING_DEFAULTS, CHARACTER_TUNING, cleanTuning, tuningFor } from '../shared/tuning.js';
import { CHARACTERS } from '../characters/index.js';
import { createStage } from '../overlay/engine.js';

const $ = (id) => document.getElementById(id);
const show = (name) => { for (const v of ['loading', 'gate', 'app']) $(`view-${v}`).hidden = v !== name; };

// What each knob means, in plain words. fmt turns the stored number into what the knob shows.
const pct = (v) => `${Math.round(v * 100)}%`;
const sec = (v) => `${v.toFixed(2)} s`;
const GROUPS = [
  { title: 'Where it sits', hint: 'Get its feet in the right place first. Use the Island view to check its feet, and Climb in to check the edge.', knobs: [
    ['reach', 'How far in at an edge', 'The most of its body that comes into the screen. Short, stout characters look best at 100%; tall ones like Biz about half.', pct],
    ['feet', 'Feet position', 'Moves it down (+) or up (−) so its feet sit on the island or edge, if its picture has space under its feet.', (v) => `${v > 0 ? '+' : ''}${Math.round(v * 100)}%`],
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
  const mine = { ...(working[id] || {}) };
  // store a field only when it differs from this character's starting point, so "reset" stays meaningful
  const start = { ...TUNING_DEFAULTS, ...(CHARACTER_TUNING[id] || {}) }[field];
  if (v === start) delete mine[field];
  else mine[field] = v;
  if (Object.keys(mine).length) working[id] = mine;
  else delete working[id];
  stage?.setTuning(working);
  sync();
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
});
$('reset').addEventListener('click', () => {
  delete working[id];
  say(`${info().name} is back to the starting values. Save to make it stick.`);
  renderKnobs();
  stage?.setTuning(working);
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

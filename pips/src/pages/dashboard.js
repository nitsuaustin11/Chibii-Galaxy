// The dashboard (dashboard.html): sign in, then edit the buddy with a live preview, save, get the overlay link,
// and buy or manage the plan. Every setting follows src/shared/config.js; the server checks everything again.
// Anything typed by a person is put on the page with textContent only.
import { initAuth, onUser, signInGoogle, signInEmail, signUpEmail, resetPassword, signOut, authMode } from './auth.js';
import { api, characterTuning } from './api.js';
import { defaults, sanitize, designSize, LIMITS, cleanTrigger } from '../shared/config.js';
import { edges, pose } from '../shared/geometry.js';
import { CHARACTERS } from '../characters/index.js';
import { createStage } from '../overlay/engine.js';
import { celebrationLine, celebrationLabel } from '../overlay/chat/celebrate.js';

const $ = (id) => document.getElementById(id);
const SVGNS = 'http://www.w3.org/2000/svg';
const INK = '#15171c', PINK = '#d92b2b', GOLD = '#e0a83c';
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const r4 = (n) => Math.round(n * 10000) / 10000;
const TOKEN_RE = /^[A-Za-z0-9_-]{20,128}$/;

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}
function svg(tag, attrs = {}) {
  const e = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
}

let toastTimer = 0;
function toast(msg, bad = false) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.toggle('bad', bad);
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 4200);
}
function say(id, msg, kind = '') {
  const m = $(id);
  m.textContent = msg || '';
  m.className = `msg ${kind}`;
}

// ================================================================ views
let publicCfg = { price: { label: '' }, billing: false };
function show(view) {
  for (const v of ['loading', 'offline', 'signin', 'app']) $(`view-${v}`).hidden = v !== view;
}

async function boot() {
  show('loading');
  try {
    const { mode, config } = await initAuth();
    publicCfg = config || publicCfg;
    $('dev-signin').hidden = mode !== 'dev';
    $('fb-signin').hidden = mode !== 'firebase';
    $('no-signin').hidden = mode !== 'none';
    if (mode === 'none') show('signin');
  } catch (err) {
    $('offline-msg').textContent = err?.message || 'We couldn’t reach the pips server just now.';
    show('offline');
  }
}

let loadedFor = null;
onUser((user) => {
  $('signout').hidden = !user;
  $('user-chip').textContent = user ? user.email : '';
  if (!user) {
    loadedFor = null;
    if (authMode() !== 'none') show('signin');
    return;
  }
  if (loadedFor === user.uid) return;
  loadedFor = user.uid;
  loadAccount();
});

$('retry').addEventListener('click', boot);
$('signout').addEventListener('click', async () => {
  if (dirty() && !confirm('You have unsaved changes. Sign out anyway?')) return;
  await signOut();
  location.reload();
});

// ================================================================ sign in
let authKind = 'in';
for (const r of document.querySelectorAll('input[name="authmode"]')) {
  r.addEventListener('change', () => {
    authKind = r.value;
    const up = authKind === 'up';
    $('auth-title').textContent = up ? 'Create your account' : 'Welcome back';
    $('email-submit').textContent = up ? 'Create account' : 'Sign in';
    $('password').autocomplete = up ? 'new-password' : 'current-password';
    $('pw-hint').hidden = !up;
    say('auth-msg', '');
  });
}

async function busy(btn, fn) {
  btn.disabled = true;
  try { return await fn(); } finally { btn.disabled = false; }
}

$('google').addEventListener('click', (e) => busy(e.currentTarget, async () => {
  say('auth-msg', '');
  try { await signInGoogle(); } catch (err) { say('auth-msg', err.message, 'bad'); }
}));

$('email-form').addEventListener('submit', (e) => {
  e.preventDefault();
  busy($('email-submit'), async () => {
    say('auth-msg', '');
    const email = $('email').value, pw = $('password').value;
    try {
      if (authKind === 'up') await signUpEmail(email, pw);
      else await signInEmail(email, pw);
    } catch (err) {
      say('auth-msg', err.message, 'bad');
    }
  });
});

$('forgot').addEventListener('click', async () => {
  try {
    await resetPassword($('email').value);
    say('auth-msg', 'If there’s an account for that email, we’ve sent a link to reset your password.', 'ok');
  } catch (err) {
    say('auth-msg', err.message, 'bad');
  }
});

$('dev-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  try { await signInEmail($('dev-email').value); } catch (err) { say('auth-msg', err.message, 'bad'); }
});

// ================================================================ the account
let me = null;
let cfg = defaults(); // the settings being edited (text boxes may hold not-yet-cleaned text)
let savedJson = '';
let stage = null;

async function loadAccount() {
  show('loading');
  try {
    me = await api('/api/me', { auth: true });
  } catch (err) {
    if (err.status === 401) { await signOut().catch(() => {}); show('signin'); say('auth-msg', 'Please sign in again.', 'bad'); return; }
    $('offline-msg').textContent = err.message;
    show('offline');
    loadedFor = null;
    return;
  }
  cfg = sanitize(me.config);
  savedJson = JSON.stringify(cfg);
  $('studio-link').hidden = !me.admin;
  show('app');
  fillForm();
  renderPlan();
  renderLink();
  await startPreview();
  updateDirty();
  maybeBuyFromLink();
}

// ================================================================ live preview + shape editor
const box = $('preview');
const ed = svg('svg', { class: 'editor-svg', 'aria-label': 'Shape editor' });
let sel = { entry: 0, island: 0, vert: null };
let fit = { s: 1, W: 1080, H: 1920 };
let watching = false;

async function startPreview() {
  layoutBox();
  if (!stage) {
    try {
      stage = await createStage(box, sanitize(cfg), { mode: 'edit', tuning: await characterTuning() });
      stage.showGuides(true);
    } catch {
      const n = el('p', 'notice', 'The live preview couldn’t start in this browser. Your settings still save normally.');
      n.style.margin = '12px';
      box.append(n);
    }
  } else {
    stage.setConfig(sanitize(cfg));
  }
  box.append(ed); // on top of the stage
  if (!watching) {
    watching = true;
    if (typeof ResizeObserver === 'function') new ResizeObserver(() => { layoutSvg(); }).observe(box);
    addEventListener('resize', layoutBox);
  }
  selectCurrent();
}

/** Give the preview box a height that suits the overlay's shape. */
function layoutBox() {
  const [W, H] = designSize(cfg);
  const narrow = innerWidth <= 920;
  // desktop: the preview card stays in view while scrolling, so leave room for the header and the test box
  const maxH = narrow ? Math.min(innerHeight * 0.7, 520) : clamp(innerHeight - 400, 300, 600);
  const w = box.clientWidth || 360;
  box.style.height = `${Math.round(Math.min(maxH, (w * H) / W))}px`;
  layoutSvg();
}

/** Lay the editor drawing exactly over the overlay inside the preview (same "contain" fit as the stage). */
function layoutSvg() {
  const [W, H] = designSize(cfg);
  const cw = box.clientWidth, ch = box.clientHeight;
  const s = cw && ch ? Math.min(cw / W, ch / H) : 1;
  fit = { s, W, H };
  Object.assign(ed.style, { left: `${(cw - W * s) / 2}px`, top: `${(ch - H * s) / 2}px`, width: `${W * s}px`, height: `${H * s}px` });
  ed.setAttribute('viewBox', `0 0 ${W} ${H}`);
  drawEditor();
}

const live = () => sanitize(cfg);
const px = (n) => n / (fit.s || 1); // screen pixels -> overlay pixels

function drawEditor() {
  const focusKey = document.activeElement?.dataset?.key;
  ed.textContent = '';
  const c = live();
  const { W, H } = fit;
  if (c.mode === 'edge') {
    const n = c.shape.length;
    // wide invisible lines: click one to add a corner there
    for (let i = 0; i < n; i++) {
      const [x1, y1] = c.shape[i], [x2, y2] = c.shape[(i + 1) % n];
      ed.append(svg('line', { class: 'hit', x1: x1 * W, y1: y1 * H, x2: x2 * W, y2: y2 * H, 'stroke-width': px(18), 'data-edge': i, 'stroke-linecap': 'round' }));
    }
    // corners
    c.shape.forEach(([x, y], i) => {
      const on = sel.vert === i;
      const v = svg('circle', {
        class: 'vert', cx: x * W, cy: y * H, r: px(on ? 9 : 7.5), fill: on ? GOLD : '#fff', stroke: INK, 'stroke-width': px(2.5),
        tabindex: 0, role: 'button', 'aria-label': `Corner ${i + 1}${on ? ' (selected)' : ''}. Arrow keys move it, Delete removes it.`,
        'data-vert': i, 'data-key': `v${i}`,
      });
      ed.append(v);
    });
    // entry handles (A, and B for walks)
    c.entries.forEach((e, i) => {
      const on = sel.entry === i;
      const a = pose(e, 1, 0, c, W, H);
      const ax = a.ex + a.nx * px(10), ay = a.ey + a.ny * px(10);
      if (e.kind === 'walk') {
        const b = pose(e, 1, 1, c, W, H);
        const g = svg('g', { class: 'handle', tabindex: 0, role: 'button', 'aria-label': `Entry ${i + 1}, walk end point B. Arrow keys move it.`, 'data-entry': i, 'data-end': 'b', 'data-key': `b${i}` });
        g.append(svg('circle', { cx: b.ex, cy: b.ey, r: px(10), fill: '#fff', stroke: on ? GOLD : PINK, 'stroke-width': px(3) }));
        const t = svg('text', { x: b.ex, y: b.ey + px(4), 'text-anchor': 'middle', 'font-size': px(11), 'font-weight': 700, fill: INK, 'pointer-events': 'none' });
        t.textContent = 'B';
        g.append(t);
        ed.append(g);
      }
      const g = svg('g', { class: 'handle', tabindex: 0, role: 'button', 'aria-label': `Entry ${i + 1}${e.kind === 'walk' ? ', start point A' : ''}. Arrow keys move it along the edge.`, 'data-entry': i, 'data-end': 'a', 'data-key': `a${i}` });
      g.append(svg('circle', { cx: ax, cy: ay, r: px(12), fill: on ? GOLD : PINK, stroke: INK, 'stroke-width': px(2.5) }));
      const t = svg('text', { x: ax, y: ay + px(4.5), 'text-anchor': 'middle', 'font-size': px(13), 'font-weight': 700, fill: INK, 'pointer-events': 'none' });
      t.textContent = String(i + 1);
      g.append(t);
      ed.append(g);
    });
  } else {
    c.islands.forEach((isl, i) => {
      const on = sel.island === i;
      const w = isl.w * W, cx = isl.x * W, cy = isl.y * H, h = w * 0.45;
      const g = svg('g', { class: 'handle', tabindex: 0, role: 'button', 'aria-label': `Island ${i + 1}. Drag or use arrow keys to move it.`, 'data-island': i, 'data-key': `i${i}` });
      g.append(svg('rect', { x: cx - w / 2, y: cy - h / 2, width: w, height: h, fill: 'transparent', stroke: 'none' }));
      g.append(svg('circle', { cx, cy, r: px(13), fill: on ? GOLD : '#fff', stroke: INK, 'stroke-width': px(2.5) }));
      const t = svg('text', { x: cx, y: cy + px(4.5), 'text-anchor': 'middle', 'font-size': px(13), 'font-weight': 700, fill: INK, 'pointer-events': 'none' });
      t.textContent = String(i + 1);
      g.append(t);
      ed.append(g);
    });
  }
  if (focusKey) ed.querySelector(`[data-key="${focusKey}"]`)?.focus();
}

// ---------- shape math for the editor ----------
function areaOk(shape) {
  let a = 0;
  for (let i = 0; i < shape.length; i++) {
    const [x1, y1] = shape[i], [x2, y2] = shape[(i + 1) % shape.length];
    a += x1 * y2 - x2 * y1;
  }
  return Math.abs(a / 2) > 0.011;
}
/** The closest point on edge i to (ux, uy) (0..1 coordinates), measured in real overlay pixels. */
function projectOnEdge(shape, i, ux, uy) {
  const { W, H } = fit;
  const [x1, y1] = shape[i], [x2, y2] = shape[(i + 1) % shape.length];
  const ax = x1 * W, ay = y1 * H, bx = x2 * W, by = y2 * H, x = ux * W, y = uy * H;
  const L = (bx - ax) ** 2 + (by - ay) ** 2;
  const t = L > 1e-9 ? clamp(((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / L, 0, 1) : 0;
  return { t, d: Math.hypot(ax + (bx - ax) * t - x, ay + (by - ay) * t - y) };
}
function nearestEdge(shape, ux, uy) {
  let best = { edge: 0, t: 0.5, d: Infinity };
  for (let i = 0; i < shape.length; i++) {
    const p = projectOnEdge(shape, i, ux, uy);
    if (p.d < best.d) best = { edge: i, t: p.t, d: p.d };
  }
  return best;
}
const onEdge = (shape, i, t) => {
  const [x1, y1] = shape[i], [x2, y2] = shape[(i + 1) % shape.length];
  return [x1 + (x2 - x1) * t, y1 + (y2 - y1) * t];
};
/** After corners are added or removed, keep every entry point where it was on screen (snapped to the new edges). */
function remapEntries(oldShape, newShape) {
  cfg.entries = cfg.entries.map((e) => {
    const [ax, ay] = onEdge(oldShape, Math.min(e.edge, oldShape.length - 1), e.t);
    const [bx, by] = onEdge(oldShape, Math.min(e.edge, oldShape.length - 1), e.t2 ?? e.t);
    const a = nearestEdge(newShape, ax, ay);
    const t2 = e.kind === 'walk' ? projectOnEdge(newShape, a.edge, bx, by).t : a.t;
    return { ...e, edge: a.edge, t: r4(a.t), t2: r4(t2) };
  });
}
function setShape(next) {
  if (next.length < LIMITS.shapePoints[0] || next.length > LIMITS.shapePoints[1] || !areaOk(next)) return false;
  const old = cfg.shape;
  cfg.shape = next.map(([x, y]) => [r4(clamp(x, 0, 1)), r4(clamp(y, 0, 1))]);
  remapEntries(old, cfg.shape);
  return true;
}

// ---------- dragging in the preview ----------
let drag = null;
let rafPending = false;
function unitFromEvent(ev) {
  const r = ed.getBoundingClientRect();
  return { x: clamp((ev.clientX - r.left) / (r.width || 1), 0, 1), y: clamp((ev.clientY - r.top) / (r.height || 1), 0, 1) };
}

ed.addEventListener('pointerdown', (ev) => {
  if (ev.button !== 0) return;
  const t = ev.target.closest('[data-vert],[data-entry],[data-island],[data-edge]');
  if (!t) return;
  ev.preventDefault();
  const p = unitFromEvent(ev);
  if (t.dataset.edge !== undefined) {
    // click on a line: add a corner there and start dragging it
    const i = Number(t.dataset.edge);
    if (cfg.shape.length >= LIMITS.shapePoints[1]) { toast(`A shape can have at most ${LIMITS.shapePoints[1]} corners.`); return; }
    const pr = projectOnEdge(cfg.shape, i, p.x, p.y);
    const pt = onEdge(cfg.shape, i, pr.t);
    const next = cfg.shape.slice();
    next.splice(i + 1, 0, pt);
    if (!setShape(next)) return;
    sel.vert = i + 1;
    drag = { kind: 'vert', i: i + 1 };
    changed();
  } else if (t.dataset.vert !== undefined) {
    sel.vert = Number(t.dataset.vert);
    drag = { kind: 'vert', i: sel.vert };
    updateVertButton();
    drawEditor();
  } else if (t.dataset.entry !== undefined) {
    selectEntry(Number(t.dataset.entry));
    drag = { kind: 'entry', i: Number(t.dataset.entry), end: t.dataset.end };
  } else if (t.dataset.island !== undefined) {
    selectIsland(Number(t.dataset.island));
    const isl = cfg.islands[Number(t.dataset.island)];
    drag = { kind: 'island', i: Number(t.dataset.island), dx: isl.x - p.x, dy: isl.y - p.y };
  }
  try { ed.setPointerCapture(ev.pointerId); } catch { /* fine without */ }
});

ed.addEventListener('pointermove', (ev) => {
  if (!drag) return;
  const p = unitFromEvent(ev);
  if (drag.kind === 'vert') {
    const next = cfg.shape.map((q) => q.slice());
    next[drag.i] = [p.x, p.y];
    if (next.length && areaOk(next)) cfg.shape = next.map(([x, y]) => [r4(x), r4(y)]); // entries ride along their edges
  } else if (drag.kind === 'entry') {
    const e = cfg.entries[drag.i];
    if (!e) return;
    if (drag.end === 'b') {
      e.t2 = r4(projectOnEdge(cfg.shape, e.edge, p.x, p.y).t);
    } else {
      const near = nearestEdge(cfg.shape, p.x, p.y);
      const moved = near.edge !== e.edge;
      e.edge = near.edge;
      e.t = r4(near.t);
      if (e.kind !== 'walk') e.t2 = e.t;
      else if (moved) e.t2 = r4(clamp(e.t + (e.t < 0.5 ? 0.3 : -0.3), 0, 1));
    }
  } else if (drag.kind === 'island') {
    const isl = cfg.islands[drag.i];
    if (!isl) return;
    isl.x = r4(clamp(p.x + drag.dx, 0.05, 0.95));
    isl.y = r4(clamp(p.y + drag.dy, 0.15, 0.95));
  }
  if (!rafPending) {
    rafPending = true;
    requestAnimationFrame(() => { rafPending = false; changed(); });
  }
});

function endDrag() {
  if (!drag) return;
  drag = null;
  updateEntryLabels();
}
ed.addEventListener('pointerup', endDrag);
ed.addEventListener('pointercancel', endDrag);

// keyboard: arrows nudge the focused corner / entry / island; Delete removes the selected corner
ed.addEventListener('keydown', (ev) => {
  const t = ev.target;
  const step = ev.shiftKey ? 0.05 : 0.01;
  const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key];
  if ((ev.key === 'Delete' || ev.key === 'Backspace') && t.dataset?.vert !== undefined) {
    ev.preventDefault();
    sel.vert = Number(t.dataset.vert);
    removeVert();
    return;
  }
  if ((ev.key === 'Enter' || ev.key === ' ') && t.dataset) {
    ev.preventDefault();
    if (t.dataset.vert !== undefined) { sel.vert = Number(t.dataset.vert); updateVertButton(); drawEditor(); }
    if (t.dataset.entry !== undefined) selectEntry(Number(t.dataset.entry));
    if (t.dataset.island !== undefined) selectIsland(Number(t.dataset.island));
    return;
  }
  if (!dir || !t.dataset) return;
  ev.preventDefault();
  if (t.dataset.vert !== undefined) {
    const i = Number(t.dataset.vert);
    sel.vert = i;
    const next = cfg.shape.map((q) => q.slice());
    next[i] = [clamp(next[i][0] + dir[0] * step, 0, 1), clamp(next[i][1] + dir[1] * step, 0, 1)];
    if (areaOk(next)) cfg.shape = next.map(([x, y]) => [r4(x), r4(y)]);
    updateVertButton();
  } else if (t.dataset.entry !== undefined) {
    const e = cfg.entries[Number(t.dataset.entry)];
    const d = dir[0] + dir[1]; // right/down = further along the edge
    if (t.dataset.end === 'b') e.t2 = r4(clamp(e.t2 + d * step, 0, 1));
    else { e.t = r4(clamp(e.t + d * step, 0, 1)); if (e.kind !== 'walk') e.t2 = e.t; }
  } else if (t.dataset.island !== undefined) {
    const isl = cfg.islands[Number(t.dataset.island)];
    isl.x = r4(clamp(isl.x + dir[0] * step, 0.05, 0.95));
    isl.y = r4(clamp(isl.y + dir[1] * step, 0.15, 0.95));
  }
  changed();
});

// document-level Delete for the selected corner (when not typing in a box)
document.addEventListener('keydown', (ev) => {
  if (ev.key !== 'Delete' || sel.vert === null || $('view-app').hidden) return;
  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || ed.contains(document.activeElement)) return;
  removeVert();
});

function removeVert() {
  if (sel.vert === null) return;
  if (cfg.shape.length <= LIMITS.shapePoints[0]) { toast(`A shape needs at least ${LIMITS.shapePoints[0]} corners.`); return; }
  const next = cfg.shape.filter((_, i) => i !== sel.vert);
  if (!setShape(next)) { toast('Removing that corner would make the shape too small.'); return; }
  sel.vert = null;
  changed({ lists: true });
}
function updateVertButton() {
  $('vert-del').disabled = sel.vert === null || cfg.shape.length <= LIMITS.shapePoints[0];
  $('shape-count').textContent = `${cfg.shape.length} corners (${LIMITS.shapePoints[0]}–${LIMITS.shapePoints[1]})`;
}
$('vert-del').addEventListener('click', removeVert);
$('shape-reset').addEventListener('click', () => {
  setShape(defaults().shape);
  sel.vert = null;
  changed({ lists: true });
});

// ================================================================ entries + islands lists
function edgeName(shape, i) {
  const [W, H] = designSize(cfg);
  const e = edges(shape, W, H)[i];
  if (!e) return 'edge';
  if (e.ny > 0.7) return 'top edge';
  if (e.ny < -0.7) return 'bottom edge';
  if (e.nx > 0.7) return 'left edge';
  if (e.nx < -0.7) return 'right edge';
  return 'slanted edge';
}

function selectCurrent() {
  if (!stage) return;
  stage.preview(cfg.mode === 'edge' ? sel.entry : sel.island);
}
function selectEntry(i) {
  sel.entry = clamp(i, 0, cfg.entries.length - 1);
  markSelection();
  selectCurrent();
  drawEditor();
}
function selectIsland(i) {
  sel.island = clamp(i, 0, cfg.islands.length - 1);
  markSelection();
  selectCurrent();
  drawEditor();
}
function markSelection() {
  $('entry-list').querySelectorAll('.item').forEach((li, i) => li.classList.toggle('sel', i === sel.entry));
  $('island-list').querySelectorAll('.item').forEach((li, i) => li.classList.toggle('sel', i === sel.island));
  $('entry-list').querySelectorAll('.pick').forEach((b, i) => b.setAttribute('aria-pressed', String(i === sel.entry)));
  $('island-list').querySelectorAll('.pick').forEach((b, i) => b.setAttribute('aria-pressed', String(i === sel.island)));
}
function updateEntryLabels() {
  const c = live();
  $('entry-list').querySelectorAll('.pick').forEach((b, i) => {
    const e = c.entries[i];
    if (e) b.textContent = `${e.kind === 'walk' ? 'Walk' : 'Peek'} · ${edgeName(c.shape, e.edge)}`;
  });
}

function rangeRow(id, label, min, max, step, value, fmt, onInput) {
  const row = el('div', 'range-row');
  const wrap = el('div');
  const lab = el('label', 'small', label);
  lab.htmlFor = id;
  const input = el('input');
  Object.assign(input, { type: 'range', id, min: String(min), max: String(max), step: String(step), value: String(value) });
  const out = el('output', '', fmt(value));
  input.addEventListener('input', () => { out.textContent = fmt(Number(input.value)); onInput(Number(input.value)); });
  wrap.append(lab, input);
  row.append(wrap, out);
  return row;
}

function renderEntries() {
  const list = $('entry-list');
  list.textContent = '';
  const c = live();
  cfg.entries.forEach((e, i) => {
    const li = el('li', 'item');
    const top = el('div', 'item-top');
    const pick = el('button', 'pick');
    pick.type = 'button';
    pick.addEventListener('click', () => selectEntry(i));
    const kind = el('select');
    kind.setAttribute('aria-label', `Entry ${i + 1} kind`);
    for (const [v, t] of [['peek', 'Peek'], ['walk', 'Walk']]) {
      const o = el('option', '', t);
      o.value = v;
      kind.append(o);
    }
    kind.value = e.kind;
    kind.addEventListener('change', () => {
      e.kind = kind.value === 'walk' ? 'walk' : 'peek';
      e.t2 = e.kind === 'walk' ? r4(clamp(e.t + (e.t < 0.5 ? 0.3 : -0.3), 0, 1)) : e.t;
      sel.entry = i;
      changed({ lists: true });
      selectCurrent();
    });
    const del = el('button', 'btn btn-ghost btn-sm', 'Remove');
    del.type = 'button';
    del.disabled = cfg.entries.length <= LIMITS.entries[0];
    del.setAttribute('aria-label', `Remove entry ${i + 1}`);
    del.addEventListener('click', () => {
      cfg.entries.splice(i, 1);
      sel.entry = clamp(sel.entry, 0, cfg.entries.length - 1);
      changed({ lists: true });
      selectCurrent();
    });
    top.append(el('span', 'num', String(i + 1)), pick, kind, del);
    li.append(top, rangeRow(`depth-${i}`, 'How far it comes in', LIMITS.depth[0], LIMITS.depth[1], 0.05, c.entries[i]?.depth ?? e.depth,
      (v) => `${Math.round(v * 100)}%`, (v) => { e.depth = v; sel.entry = i; markSelection(); changed(); selectCurrent(); }),
    rangeRow(`angle-${i}`, 'Angle it comes in at', LIMITS.angle[0], LIMITS.angle[1], 5, c.entries[i]?.angle ?? e.angle ?? 0,
      (v) => (v === 0 ? 'Straight' : `${Math.abs(v)}° ${v > 0 ? '↻' : '↺'}`), (v) => { e.angle = v; sel.entry = i; markSelection(); changed(); selectCurrent(); }));
    list.append(li);
  });
  $('entry-add').disabled = cfg.entries.length >= LIMITS.entries[1];
  updateEntryLabels();
  markSelection();
}

$('entry-add').addEventListener('click', () => {
  if (cfg.entries.length >= LIMITS.entries[1]) return;
  // the middle of the edge with the fewest entry points (longest first)
  const [W, H] = designSize(cfg);
  const list = edges(cfg.shape, W, H).map((e) => ({ i: e.i, len: e.len, n: cfg.entries.filter((x) => x.edge === e.i).length }));
  list.sort((a, b) => a.n - b.n || b.len - a.len);
  const edge = list[0]?.i ?? 0;
  const t = cfg.entries.some((x) => x.edge === edge && Math.abs(x.t - 0.5) < 0.1) ? 0.25 : 0.5;
  cfg.entries.push({ edge, t, kind: 'peek', t2: t, depth: 1 });
  sel.entry = cfg.entries.length - 1;
  changed({ lists: true });
  selectCurrent();
});

function renderIslands() {
  const list = $('island-list');
  list.textContent = '';
  cfg.islands.forEach((isl, i) => {
    const li = el('li', 'item');
    const top = el('div', 'item-top');
    const pick = el('button', 'pick', `Island ${i + 1}`);
    pick.type = 'button';
    pick.addEventListener('click', () => selectIsland(i));
    const del = el('button', 'btn btn-ghost btn-sm', 'Remove');
    del.type = 'button';
    del.disabled = cfg.islands.length <= LIMITS.islands[0];
    del.setAttribute('aria-label', `Remove island ${i + 1}`);
    del.addEventListener('click', () => {
      cfg.islands.splice(i, 1);
      sel.island = clamp(sel.island, 0, cfg.islands.length - 1);
      changed({ lists: true });
      selectCurrent();
    });
    top.append(el('span', 'num', String(i + 1)), pick, del);
    li.append(top, rangeRow(`iw-${i}`, 'Width', 0.12, 0.6, 0.01, isl.w, (v) => `${Math.round(v * 100)}%`,
      (v) => { isl.w = v; sel.island = i; markSelection(); changed(); selectCurrent(); }));
    list.append(li);
  });
  $('island-add').disabled = cfg.islands.length >= LIMITS.islands[1];
  markSelection();
}

$('island-add').addEventListener('click', () => {
  if (cfg.islands.length >= LIMITS.islands[1]) return;
  const spots = [{ x: 0.22, y: 0.7, w: 0.28 }, { x: 0.5, y: 0.45, w: 0.26 }, { x: 0.78, y: 0.82, w: 0.3 }];
  const free = spots.find((s) => !cfg.islands.some((i) => Math.hypot(i.x - s.x, i.y - s.y) < 0.15)) || spots[0];
  cfg.islands.push({ ...free });
  sel.island = cfg.islands.length - 1;
  changed({ lists: true });
  selectCurrent();
});

// ================================================================ the form
function setRadio(name, value) {
  for (const r of document.querySelectorAll(`input[name="${name}"]`)) r.checked = r.value === value;
}
function renderCharacters() {
  const grid = $('char-grid');
  if (grid.childElementCount) return;
  for (const c of CHARACTERS) {
    const lab = el('label', 'char-opt');
    const input = el('input');
    Object.assign(input, { type: 'radio', name: 'character', value: c.id });
    input.setAttribute('aria-label', `${c.name}, ${c.blurb}`);
    const face = el('span', 'face');
    const img = el('img');
    img.src = c.thumb;
    img.alt = '';
    img.width = 64;
    img.height = 64;
    face.append(img, el('b', '', c.name));
    lab.append(input, face);
    grid.append(lab);
    input.addEventListener('change', () => {
      const prev = CHARACTERS.find((x) => x.id === cfg.character);
      // keep the default name and trigger in step with the character, unless the streamer changed them
      if (!cfg.name || (prev && cfg.name === prev.name)) { cfg.name = c.name; $('name').value = c.name; }
      if (prev && cfg.ai.trigger === `#${prev.id}`) { cfg.ai.trigger = `#${c.id}`; $('trigger').value = cfg.ai.trigger; }
      cfg.character = c.id;
      changed();
    });
  }
}

function fillForm() {
  renderCharacters();
  setRadio('character', cfg.character);
  $('name').value = cfg.name;
  setRadio('aspect', cfg.aspect);
  $('size').value = String(cfg.size);
  $('size-out').textContent = `${Math.round(cfg.size * 100)}%`;
  setRadio('mode', cfg.mode);
  $('chroma').value = cfg.chroma;
  $('shroud-style').value = cfg.shroud.style;
  $('shroud-color').value = cfg.shroud.color;
  $('persona').value = cfg.ai.persona;
  $('context').value = cfg.ai.context;
  $('note').value = cfg.ai.note;
  setRadio('cadence', cfg.ai.cadence);
  $('trigger').value = cfg.ai.trigger;
  $('mentions').checked = cfg.ai.answerMentions;
  $('platform').value = cfg.chat.platform;
  $('username').value = cfg.chat.username;
  $('voice').checked = cfg.sound.voice;
  $('voice-style').value = cfg.sound.style;
  $('voice-style').disabled = !cfg.sound.voice;
  for (const b of document.querySelectorAll('[data-party]')) b.checked = !!cfg.celebrate[b.dataset.party];
  $('volume').value = String(cfg.sound.volume);
  $('volume-out').textContent = `${Math.round(cfg.sound.volume * 100)}%`;
  syncLook();
  counters();
  renderEntries();
  renderIslands();
  updateVertButton();
}

function syncLook() {
  const island = cfg.mode === 'island';
  $('panel-edge').hidden = island;
  $('panel-island').hidden = !island;
  $('preview-mode-tag').textContent = island ? 'Island mode' : 'Edge mode';
  $('preview-help').textContent = island
    ? 'Drag the numbered islands to move them. Select one to see your pip on it.'
    : 'Drag the corners to shape your screen. Click on a line to add a corner. Drag the numbered dots to move entry points.';
  const chroma = live().chroma;
  for (const b of document.querySelectorAll('[data-chroma]')) b.setAttribute('aria-pressed', String(b.dataset.chroma === chroma));
  $('key-color').textContent = chroma;
  $('shroud-color').disabled = cfg.shroud.style === 'none';
  $('shroud-hint').textContent = {
    none: 'Just your pip, nothing around it.',
    cloud: island ? 'A puffy cloud your pip pops out of. It shows in Edge mode only.' : 'A solid puffy cloud your pip pops out of.',
    outline: 'A solid outline around your pip, like a sticker.',
    aura: 'A soft glowing halo that gently pulses behind your pip.',
  }[cfg.shroud.style];
}

function counters() {
  for (const [id, max] of [['persona', LIMITS.persona], ['context', LIMITS.context], ['note', LIMITS.note]]) {
    const n = $(id).value.length;
    const c = $(`${id}-count`);
    c.textContent = `${n} / ${max}`;
    c.classList.toggle('over', n > max);
  }
}

const bind = (id, ev, fn) => $(id).addEventListener(ev, () => { fn($(id)); changed(); });
bind('name', 'input', (i) => { cfg.name = i.value; });
bind('size', 'input', (i) => { cfg.size = Number(i.value); $('size-out').textContent = `${Math.round(cfg.size * 100)}%`; });
bind('chroma', 'input', (i) => { cfg.chroma = i.value; syncLook(); });
bind('shroud-style', 'change', (i) => { cfg.shroud.style = i.value; syncLook(); });
bind('shroud-color', 'input', (i) => { cfg.shroud.color = i.value; });
bind('persona', 'input', (i) => { cfg.ai.persona = i.value; counters(); });
bind('context', 'input', (i) => { cfg.ai.context = i.value; counters(); });
bind('note', 'input', (i) => { cfg.ai.note = i.value; counters(); });
bind('trigger', 'input', (i) => { cfg.ai.trigger = i.value; });
$('trigger').addEventListener('blur', () => { cfg.ai.trigger = cleanTrigger($('trigger').value, `#${cfg.character}`); $('trigger').value = cfg.ai.trigger; changed(); });
bind('mentions', 'change', (i) => { cfg.ai.answerMentions = i.checked; });
bind('platform', 'change', (i) => { cfg.chat.platform = i.value; });
bind('username', 'input', (i) => { cfg.chat.username = i.value; });
bind('voice', 'change', (i) => { cfg.sound.voice = i.checked; $('voice-style').disabled = !i.checked; });
bind('voice-style', 'change', (i) => { cfg.sound.style = i.value; });
for (const b of document.querySelectorAll('[data-party]')) {
  b.addEventListener('change', () => { cfg.celebrate[b.dataset.party] = b.checked; changed(); });
}
$('party-test').addEventListener('click', () => {
  const kinds = Object.keys(cfg.celebrate).filter((k) => cfg.celebrate[k]);
  const kind = kinds.length ? kinds[Math.floor(Math.random() * kinds.length)] : 'follow';
  const ev = { kind, user: { id: 'test', name: 'Luna' }, gift: kind === 'gift' ? 'Rose' : '' };
  stage?.say(celebrationLine(ev), { to: 'Luna', q: celebrationLabel(ev), party: true });
});
bind('volume', 'input', (i) => { cfg.sound.volume = Number(i.value); $('volume-out').textContent = `${Math.round(cfg.sound.volume * 100)}%`; });

for (const b of document.querySelectorAll('[data-chroma]')) {
  b.addEventListener('click', () => { cfg.chroma = b.dataset.chroma; $('chroma').value = cfg.chroma; syncLook(); changed(); });
}
for (const r of document.querySelectorAll('input[name="aspect"]')) {
  r.addEventListener('change', () => { cfg.aspect = r.value; changed(); layoutBox(); });
}
for (const r of document.querySelectorAll('input[name="mode"]')) {
  r.addEventListener('change', () => { cfg.mode = r.value; sel.vert = null; syncLook(); changed(); selectCurrent(); });
}
for (const r of document.querySelectorAll('input[name="cadence"]')) {
  r.addEventListener('change', () => { cfg.ai.cadence = r.value; changed(); });
}

/** Something changed: update the preview, the editor drawing and the "unsaved" note. */
function changed({ lists = false } = {}) {
  if (lists) { renderEntries(); renderIslands(); updateVertButton(); }
  stage?.setConfig(live());
  drawEditor();
  updateDirty();
}

// ================================================================ save
const dirty = () => !!me && JSON.stringify(live()) !== savedJson;
function updateDirty() {
  const d = dirty();
  const note = $('dirty');
  note.textContent = d ? 'Unsaved changes' : 'All changes saved';
  note.classList.toggle('on', d);
  $('save').disabled = !d;
}
addEventListener('beforeunload', (e) => {
  if (dirty()) { e.preventDefault(); e.returnValue = ''; }
});

$('save').addEventListener('click', () => busy($('save'), async () => {
  const sending = live();
  try {
    const res = await api('/api/config', { method: 'PUT', body: { config: sending }, auth: true });
    const savedCfg = sanitize(res.config);
    savedJson = JSON.stringify(savedCfg);
    // only refresh the form if the server changed something we sent (it cleans every value)
    if (JSON.stringify(sending) !== savedJson) { cfg = savedCfg; fillForm(); stage?.setConfig(live()); drawEditor(); }
    toast('Saved! Your overlay picks this up within a minute.');
  } catch (err) {
    toast(err.message, true);
  }
  updateDirty();
}));

// ================================================================ try it
$('try-form').addEventListener('submit', (e) => {
  e.preventDefault();
  busy($('try-btn'), async () => {
    const text = $('try-text').value.trim().slice(0, 200);
    const name = $('try-name').value.trim().slice(0, 40) || 'viewer';
    if (!text) { say('try-msg', 'Type a comment first.', 'bad'); return; }
    say('try-msg', dirty() ? 'Thinking… (tip: save first so it uses your newest AI settings)' : 'Thinking…');
    try {
      const res = await api('/api/reply-test', { method: 'POST', body: { text, name }, auth: true });
      const reply = typeof res.text === 'string' ? res.text : '';
      if (!reply) { say('try-msg', 'Your pip had nothing to say to that one. Try another comment.'); return; }
      stage?.say(reply, { to: name, q: text });
      say('try-msg', '');
      $('try-text').value = '';
    } catch (err) {
      say('try-msg', err.message, 'bad');
    }
  });
});

// ================================================================ overlay link
let revealed = false;
const overlayUrl = () => (me && TOKEN_RE.test(me.overlayToken || '') ? `${location.origin}/overlay#t=${me.overlayToken}` : '');
function renderLink() {
  const url = overlayUrl();
  $('link-text').textContent = !url ? 'Not available yet' : revealed ? url : `${location.origin}/overlay#t=${'•'.repeat(16)}`;
  $('link-reveal').textContent = revealed ? 'Hide' : 'Show';
  $('link-reveal').setAttribute('aria-pressed', String(revealed));
  for (const id of ['link-reveal', 'link-copy', 'link-open']) $(id).disabled = !url;
}
$('link-reveal').addEventListener('click', () => { revealed = !revealed; renderLink(); });
$('link-copy').addEventListener('click', async () => {
  const url = overlayUrl();
  if (!url) return;
  try {
    await navigator.clipboard.writeText(url);
    toast('Overlay link copied. Keep it private!');
  } catch {
    revealed = true;
    renderLink();
    say('link-msg', 'Your browser blocked copying. Select the link above and copy it by hand.', 'bad');
  }
});
$('link-open').addEventListener('click', () => {
  const url = overlayUrl();
  if (!url) return;
  if (dirty()) toast('Tip: save your changes so the overlay shows them.');
  const size = { '9:16': [405, 720], '16:9': [960, 540], '1:1': [640, 640] }[live().aspect] || [405, 720];
  window.open(`${url}&outline=1`, 'sb_overlay', `popup=yes,width=${size[0]},height=${size[1]},noopener`);
});
$('link-new').addEventListener('click', () => busy($('link-new'), async () => {
  if (!confirm('Make a new overlay link? Your old link stops working right away, so you’ll need to paste the new one into your streaming app.')) return;
  try {
    const res = await api('/api/overlay-token', { method: 'POST', body: {}, auth: true });
    if (!TOKEN_RE.test(res.overlayToken || '')) throw new Error('Something went wrong making a new link. Please try again.');
    me.overlayToken = res.overlayToken;
    renderLink();
    say('link-msg', 'New link made. Paste it into your streaming app.', 'ok');
  } catch (err) {
    say('link-msg', err.message, 'bad');
  }
}));

// ================================================================ plan + billing
const STATUS = { active: 'Active', trialing: 'Trial', past_due: 'Payment problem', unpaid: 'Payment problem', canceled: 'Cancelled', incomplete: 'Not finished' };
function renderPlan() {
  const plan = me?.plan || {};
  const active = plan.active === true;
  const tag = $('plan-tag');
  const status = typeof plan.status === 'string' ? plan.status : '';
  tag.textContent = active ? 'Active' : STATUS[status] || 'No plan yet';
  tag.className = active ? 'tag tag-gold' : 'tag tag-pink';
  let text = '';
  if (active && plan.renewsAt) {
    const d = new Date(plan.renewsAt);
    if (!Number.isNaN(d.getTime())) text = `Renews ${d.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })}`;
  } else if (!active) {
    text = 'Your overlay link starts working as soon as you buy a plan.';
  }
  $('plan-text').textContent = text;
  const label = typeof publicCfg?.price?.label === 'string' ? publicCfg.price.label.trim().slice(0, 60) : '';
  $('buy').textContent = label ? `Buy plan · ${label}` : 'Buy plan';
  $('buy').hidden = active;
  $('buy').disabled = !publicCfg.billing;
  $('portal').hidden = !(active || (status && status !== 'none'));
  if (!publicCfg.billing && !active) say('plan-msg', 'Payments aren’t switched on yet. Please check back soon.');
}

/** Only ever send the browser to Stripe or back to our own site. */
function safeRedirect(url) {
  try {
    const u = new URL(url, location.origin);
    const ok = u.origin === location.origin || (u.protocol === 'https:' && /(^|\.)stripe\.com$/.test(u.hostname));
    if (!ok) throw new Error('bad');
    location.assign(u.href);
  } catch {
    throw new Error('Something went wrong opening the payment page. Please try again.');
  }
}

async function startCheckout() {
  say('plan-msg', 'Opening secure checkout…');
  try {
    const res = await api('/api/checkout', { method: 'POST', body: {}, auth: true });
    safeRedirect(res.url);
  } catch (err) {
    say('plan-msg', err.message, 'bad');
  }
}
$('buy').addEventListener('click', () => busy($('buy'), startCheckout));
$('portal').addEventListener('click', () => busy($('portal'), async () => {
  say('plan-msg', 'Opening billing…');
  try {
    const res = await api('/api/portal', { method: 'POST', body: {}, auth: true });
    safeRedirect(res.url);
  } catch (err) {
    say('plan-msg', err.message, 'bad');
  }
}));

/** "/dashboard#buy" (from the storefront): go straight to checkout once signed in. */
function maybeBuyFromLink() {
  if (location.hash !== '#buy') return;
  history.replaceState(null, '', location.pathname);
  if (me?.plan?.active) { toast('Your plan is already active.'); return; }
  if (publicCfg.billing) startCheckout();
}

boot();

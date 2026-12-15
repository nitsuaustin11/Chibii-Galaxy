// Character Studio: a public page where anyone can build a chibi from the parts library, try its
// moods, and save it. The design is the same small record the game uses (see three/parts.js), so a
// saved chibi can later be linked to a viewer's account and show up on the island.
// For now it saves on this device and as a share code/link; there is no account yet.
import * as THREE from 'three';
import { Chibi, closeupSpec } from './three/chibi.js';
import { toon, inked } from './three/toon.js';
import { MOODS } from './three/face.js';
import { SLOTS, SLOT, PALETTE, STARTERS, normalize, encode, decode, randomDesign } from './three/parts.js';
import { designPortrait } from './three/portrait.js';
import { icon } from './icons.js';

const KEY = 'chibi-galaxy.my-chibi';
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const hex = (n) => `#${n.toString(16).padStart(6, '0')}`;
const MOOD_NAMES = { happy: 'Happy', joy: 'Joy', content: 'Calm', surprised: 'Surprised', sad: 'Sad' };
const TABS = [{ key: 'starters', name: 'Starters' }, ...SLOTS.map((s) => ({ key: s.key, name: s.name }))];

const state = { design: { ...STARTERS[0].design }, name: '', tab: 'starters', mood: 'happy' };

// ------------------------------------------------------------------ saved / shared designs
function readSaved() {
  try { const v = JSON.parse(localStorage.getItem(KEY)); return v?.design ? { name: v.name || '', design: normalize(v.design) } : null; } catch { return null; }
}
function fromLink() {
  const h = new URLSearchParams(location.hash.slice(1));
  const d = decode(h.get('c'));
  return d ? { design: d, name: (h.get('n') || '').slice(0, 16) } : null;
}
const start = fromLink() || readSaved();
if (start) { state.design = start.design; state.name = start.name; }

// ------------------------------------------------------------------ 3D stage
const view = $('#view');
let renderer = null;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  view.prepend(renderer.domElement);
} catch {
  $('#stage').classList.add('nogl-on');
}
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 60);
const turn = new THREE.Group();
scene.add(turn);

// a little grass cushion on a soil base to stand on (rounded, so the ink outline stays clean)
const stand = new THREE.Group();
const ring = (pts) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 72);
const grass = inked(ring([[0, -0.1], [0.94, -0.1], [1.0, -0.07], [1.03, -0.02], [1.0, 0.02], [0.92, 0.04], [0, 0.04]]), toon(0xbfe3a0, { shade: 0x9fcf82 }), 0.025);
const soil = inked(ring([[0, -0.36], [0.82, -0.36], [0.9, -0.33], [0.97, -0.24], [1.0, -0.14], [0.96, -0.09], [0, -0.09]]), toon(0xe8c9a0, { shade: 0xcfa577 }), 0.025);
stand.add(grass, soil);
turn.add(stand);

let chibi = null;
const fit = { y: 0.5, dist: 6, cy: 0.5, cd: 6 };

function rebuild(pop = true) {
  const old = chibi;
  chibi = new Chibi(closeupSpec(state.design));
  chibi.setBaseMood(state.mood);
  turn.add(chibi.root);
  old?.dispose();
  rebuildFit();
  if (pop) { chibi.hop(0.16); chibi.feel('joy', 0.9); }
  $('#code').value = encode(state.design);
}

function resize() {
  if (!renderer) return;
  const r = view.getBoundingClientRect();
  renderer.setSize(r.width, r.height, false);
  camera.aspect = r.width / Math.max(1, r.height);
  camera.updateProjectionMatrix();
  rebuildFit();
}
function rebuildFit() {
  if (!chibi) return;
  const box = new THREE.Box3().setFromObject(chibi.squash);
  const h = Math.max(box.max.y, 1.05), w = Math.max(box.max.x - box.min.x, 2.1);
  const need = Math.max(h * 1.55 + 0.25, (w * 1.15) / camera.aspect);
  fit.y = h * 0.5;
  fit.dist = need / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
}
new ResizeObserver(resize).observe(view);

// drag to spin, tap to boop
let drag = null, spin = 0, idleSince = 0;
view.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, moved: 0 }; view.setPointerCapture(e.pointerId); $('.hint').classList.add('gone'); });
view.addEventListener('pointermove', (e) => {
  if (!drag) return;
  const dx = e.clientX - drag.x;
  drag.x = e.clientX;
  drag.moved += Math.abs(dx);
  turn.rotation.y += dx * 0.012;
  spin = dx * 0.012 * 60;
});
const endDrag = () => {
  if (!drag) return;
  if (drag.moved < 6 && chibi) { chibi.hop(0.3); chibi.feel(state.mood === 'sad' ? 'surprised' : 'joy', 1.2); spin = 0; }
  drag = null;
  idleSince = clock;
};
view.addEventListener('pointerup', endDrag);
view.addEventListener('pointercancel', endDrag);

let clock = 0, last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  clock += dt;
  if (!drag) {
    turn.rotation.y += spin * dt;
    spin *= Math.pow(0.04, dt);
    if (Math.abs(spin) < 0.05 && clock - idleSince > 2.5) {
      // drift back to facing you, with a gentle sway
      const r = turn.rotation.y, home = Math.round(r / (Math.PI * 2)) * Math.PI * 2 + Math.sin(clock * 0.7) * 0.22;
      turn.rotation.y += (home - r) * Math.min(1, dt * 1.6);
    }
  }
  fit.cy += (fit.y - fit.cy) * Math.min(1, dt * 5);
  fit.cd += (fit.dist - fit.cd) * Math.min(1, dt * 5);
  camera.position.set(0, fit.cy + fit.cd * 0.09, fit.cd);
  camera.lookAt(0, fit.cy, 0);
  chibi?.update(dt, clock, camera);
  if (renderer) renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

// ------------------------------------------------------------------ moods
$('#moods').innerHTML = MOODS.map((m) => `<button class="pill" data-mood="${m}" aria-pressed="${m === state.mood}">${MOOD_NAMES[m]}</button>`).join('');
$('#moods').addEventListener('click', (e) => {
  const b = e.target.closest('[data-mood]');
  if (!b) return;
  state.mood = b.dataset.mood;
  for (const x of $('#moods').children) x.setAttribute('aria-pressed', x === b);
  chibi?.setBaseMood(state.mood);
  chibi?.feel(state.mood, 0.01);
});

// ------------------------------------------------------------------ parts picker
$('#tabs').innerHTML = TABS.map((t) => `<button class="tab" role="tab" data-tab="${t.key}" aria-selected="${t.key === state.tab}">${esc(t.name)}</button>`).join('');
$('#tabs').addEventListener('click', (e) => {
  const b = e.target.closest('[data-tab]');
  if (!b) return;
  state.tab = b.dataset.tab;
  for (const x of $('#tabs').children) x.setAttribute('aria-selected', x === b);
  renderGrid();
});

let items = [];
let paintToken = 0;
function renderGrid() {
  const tab = state.tab, d = state.design, code = encode(d);
  if (tab === 'starters') items = STARTERS.map((s, i) => ({ id: String(i), name: s.name, design: s.design, on: encode(s.design) === code }));
  else if (tab === 'color') items = SLOT.color.options.map((o) => ({ id: o.id, name: o.name, swatch: hex(PALETTE[o.id].hex), on: d.color === o.id }));
  else items = SLOT[tab].options.map((o) => ({ id: o.id, name: o.name, design: { ...d, [tab]: o.id }, on: d[tab] === o.id }));
  $('#grid').innerHTML = items.map((it, i) => `<button class="opt${it.on ? ' on' : ''}" data-i="${i}" aria-pressed="${it.on}" title="${esc(it.name)}">
    <span class="pic">${it.swatch ? `<i class="swatch" style="background:${it.swatch}"></i>` : '<i class="wait"></i>'}</span><span class="lbl">${esc(it.name)}</span></button>`).join('');
  paintThumbs(++paintToken);
}

// thumbnails are little renders of your chibi wearing each option; made a few per frame so the page stays smooth
function paintThumbs(token) {
  const cells = [...$('#grid').children];
  let i = 0;
  const step = () => {
    if (token !== paintToken) return;
    const t0 = performance.now();
    while (i < items.length && performance.now() - t0 < 14) {
      const it = items[i], cell = cells[i];
      i++;
      if (!it.design) continue;
      const url = designPortrait(it.design, 168);
      cell.querySelector('.pic').innerHTML = url ? `<img src="${url}" alt="" draggable="false">` : '';
    }
    if (i < items.length) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

$('#grid').addEventListener('click', (e) => {
  const b = e.target.closest('[data-i]');
  if (!b) return;
  const it = items[+b.dataset.i];
  if (state.tab === 'starters') state.design = { ...it.design };
  else state.design = { ...state.design, [state.tab]: it.id };
  rebuild();
  if (state.tab === 'starters') renderGrid();
  else for (const c of $('#grid').children) { const on = c === b; c.classList.toggle('on', on); c.setAttribute('aria-pressed', on); }
});

// ------------------------------------------------------------------ name, buttons, saving
const nameInput = $('#name');
nameInput.value = state.name;
const showName = () => { $('#nametag').textContent = state.name; };
nameInput.addEventListener('input', () => { state.name = nameInput.value.trim().slice(0, 16); showName(); });

$('#random').addEventListener('click', () => { state.design = randomDesign(); rebuild(); renderGrid(); });
$('#reset').addEventListener('click', () => { state.design = { ...STARTERS[0].design }; state.tab = 'starters'; for (const x of $('#tabs').children) x.setAttribute('aria-selected', x.dataset.tab === 'starters'); rebuild(); renderGrid(); });

let toastTimer = 0;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), 2200);
}

function showMine() {
  const saved = readSaved();
  const b = $('#mine');
  b.classList.toggle('on', !!saved);
  if (!saved) return;
  b.querySelector('img').src = designPortrait(saved.design, 96) || '';
  b.querySelector('span').textContent = saved.name || 'My chibi';
}
$('#mine').addEventListener('click', () => {
  const saved = readSaved();
  if (!saved) return;
  state.design = saved.design;
  state.name = nameInput.value = saved.name;
  showName(); rebuild(); renderGrid();
});

$('#save').addEventListener('click', () => {
  try {
    localStorage.setItem(KEY, JSON.stringify({ name: state.name, design: state.design, code: encode(state.design), saved: Date.now() }));
    showMine();
    toast('Saved on this device');
  } catch {
    toast('Could not save here. Copy the link instead');
  }
});

function shareLink() {
  const p = new URLSearchParams({ c: encode(state.design) });
  if (state.name) p.set('n', state.name);
  return `${location.href.split('#')[0]}#${p}`;
}
$('#copy').addEventListener('click', async () => {
  const link = shareLink();
  try { await navigator.clipboard.writeText(link); toast('Link copied'); } catch {
    const c = $('#code');
    c.value = link; c.select();
    toast('Press copy on your keyboard to copy the link');
  }
});
$('#load').addEventListener('click', () => {
  const v = prompt('Paste a chibi code (it starts with CG1-)');
  if (v == null) return;
  const d = decode(v.trim().split(/[#&=]/).find((x) => /^cg1-/i.test(x)) || v);
  if (!d) { toast("That code doesn't look right"); return; }
  state.design = d;
  rebuild(); renderGrid();
  toast('Loaded');
});

// ------------------------------------------------------------------ go
$('#logo').insertAdjacentHTML('afterbegin', icon('sprite'));
showName();
showMine();
rebuild(false);
resize();
renderGrid();
requestAnimationFrame(frame);
document.body.dataset.ready = '1';

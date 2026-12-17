// The overlay stage: the chroma-colored screen the buddy lives on.
//
// Edge mode: the buddy only ever comes in from an edge of the streamer's shape. A "peek" slides straight in (tilted so
// its head points into the screen) and back out; a "walk" comes in and then walks along that same edge. The buddy is
// cut off by the shape (it appears from behind the shape's edges), with a solid puffy cloud behind it.
// Island mode: the buddy sits on a floating island, bobs, now and then hops to another island, and talks from there.
//
// Everything drawn on the chroma color is solid (no shadows, no see-through fades) so the key cuts cleanly.
// Viewer text is only ever put on the page with textContent.
import { designSize, sanitize } from '../shared/config.js';
import { cleanTuning, tuningFor, climbProgress, climbLean } from '../shared/tuning.js';
import { pose, sizePx, centerOf, clipPathFor, islandBox, pointOnEdge, rotationFor } from '../shared/geometry.js';
import { createCharacter, CHARACTERS } from '../characters/index.js';
import { islandSvg } from '../characters/island.js';
import { chirp, boing, tada, soundChip } from './voice.js';

const VISIT = [6, 10]; // seconds a buddy stays when it has nothing to say
const AWAY = [20, 45]; // seconds between idle peeks
const STALE = 20; // replies older than this (seconds) are dropped instead of said
const HOP_EVERY = [12, 25]; // island mode: seconds between hops to another island
const SVGNS = 'http://www.w3.org/2000/svg';
const INK = '#15171c', PINK = '#d92b2b', GOLD = '#e0a83c';
const CONFETTI = ['#d92b2b', '#ffc93c', '#ffffff', '#ff8fb3', '#7fd3ff', '#15171c'];

const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const easeIn = (u) => u * u;
const smooth = (u) => u * u * (3 - 2 * u);
const clip = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

const CSS = `
@font-face { font-family: 'Fredoka'; src: url('/assets/fonts/fredoka-latin.woff2') format('woff2'); font-weight: 300 700; font-display: swap; }
.sb-stage { position: absolute; inset: 0; overflow: hidden; pointer-events: none; }
.sb-frame { position: absolute; left: 0; top: 0; transform-origin: 0 0; overflow: hidden; }
.sb-layer { position: absolute; left: 0; top: 0; width: 100%; height: 100%; }
.sb-shroud { position: absolute; left: 0; top: 0; visibility: hidden; }
.sb-shroud svg, .sb-island svg { display: block; width: 100%; height: 100%; }
.sb-island { position: absolute; left: 0; top: 0; }
.sb-bubble { position: absolute; left: 0; top: 0; width: max-content; box-sizing: border-box;
  max-width: calc(560px * var(--k)); min-width: calc(200px * var(--k));
  background: #fff; color: ${INK}; border: calc(6px * var(--k)) solid ${INK}; border-radius: calc(30px * var(--k));
  padding: calc(8px * var(--k)) calc(22px * var(--k)) calc(12px * var(--k));
  font-family: 'Fredoka', system-ui, sans-serif; visibility: hidden; transform: scale(.6);
  transition: transform .25s cubic-bezier(.3,1.6,.5,1); }
.sb-bubble.show { visibility: visible; transform: none; }
.sb-tail { position: absolute; width: calc(28px * var(--k)); height: calc(28px * var(--k)); background: #fff; margin: calc(-14px * var(--k));
  border: calc(6px * var(--k)) solid ${INK}; border-width: 0 calc(6px * var(--k)) calc(6px * var(--k)) 0; }
.sb-bubble.t-down .sb-tail { top: 100%; left: var(--tail); transform: rotate(45deg); margin-top: calc(-11px * var(--k)); }
.sb-bubble.t-up .sb-tail { top: 0; left: var(--tail); transform: rotate(225deg); margin-top: calc(-17px * var(--k)); }
.sb-bubble.t-left .sb-tail { left: 0; top: var(--tail); transform: rotate(135deg); margin-left: calc(-17px * var(--k)); }
.sb-bubble.t-right .sb-tail { left: 100%; top: var(--tail); transform: rotate(-45deg); margin-left: calc(-11px * var(--k)); }
.sb-who { font-size: calc(20px * var(--k)); font-weight: 600; color: #d92b2b; }
.sb-q { font-size: calc(22px * var(--k)); font-weight: 500; color: #62656b; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: calc(510px * var(--k)); }
.sb-q:empty { display: none; }
.sb-say { font-size: calc(32px * var(--k)); font-weight: 700; line-height: 1.2; min-height: calc(38px * var(--k)); overflow-wrap: anywhere; }
.sb-guides { overflow: visible; }
.sb-bit { position: absolute; left: 0; top: 0; pointer-events: none; }
.sb-guides text { font-family: system-ui, sans-serif; font-weight: 700; }
`;

function injectStyle() {
  if (document.getElementById('sb-stage-style')) return;
  const s = document.createElement('style');
  s.id = 'sb-stage-style';
  s.textContent = CSS;
  document.head.append(s);
}

const div = (cls) => {
  const d = document.createElement('div');
  if (cls) d.className = cls;
  return d;
};
const svgEl = (tag, attrs = {}) => {
  const e = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
};

/** A slightly darker shade of a #rrggbb color, for the cloud's rim. */
function darker(hex, f = 0.9) {
  const n = parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v * f));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

/** A lighter shade of a #rrggbb color (mixed toward white), still fully solid. */
function lighter(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (255 - v) * f));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

/** The aura: stepped solid rings and a ring of little dots that turns. Solid colors only, so the key stays clean. */
export function auraSvg(color) {
  const svg = svgEl('svg', { viewBox: '-115 -115 230 230' });
  for (const [r, fill] of [[100, lighter(color, 0.55)], [84, lighter(color, 0.3)], [68, color]]) {
    svg.append(svgEl('circle', { cx: 0, cy: 0, r, fill }));
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    svg.append(svgEl('circle', { cx: Math.cos(a) * 108, cy: Math.sin(a) * 108, r: i % 2 ? 4 : 6, fill: color }));
  }
  return svg;
}

/** A solid outline around the buddy's own shape: four hard-edged shadows, no blur. */
export const outlineFilter = (w, c) => `drop-shadow(${w}px 0 0 ${c}) drop-shadow(-${w}px 0 0 ${c}) drop-shadow(0 ${w}px 0 ${c}) drop-shadow(0 -${w}px 0 ${c})`;

/** The puffy cloud behind the buddy (drawn "pointing up", turned with the buddy). Solid colors only. */
export function cloudSvg(color) {
  const svg = svgEl('svg', { viewBox: '-115 -115 230 230' });
  const bumps = [[0, 0, 70]];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    bumps.push([Math.cos(a) * 62, Math.sin(a) * 62, i % 2 ? 34 : 40]);
  }
  for (const [fill, grow] of [[darker(color), 5], [color, 0]]) {
    for (const [x, y, r] of bumps) svg.append(svgEl('circle', { cx: x, cy: y, r: r + grow, fill }));
  }
  return svg;
}

export async function createStage(container, cfgIn, { mode = 'live', onEvent, tuning = {} } = {}) {
  const edit = mode === 'edit';
  const studio = mode === 'studio'; // the team's studio page: nothing happens until a button asks for it
  let cfg = sanitize(cfgIn);
  // how this character moves and sits (studio tuning): size and reach go into a scaled copy of the settings
  let saved = cleanTuning(tuning);
  let tune = tuningFor(cfg.character, saved);
  const scaled = () => ({ ...cfg, size: cfg.size * tune.scale, entries: cfg.entries.map((e) => ({ ...e, depth: e.depth * tune.reach })) });
  let scfg = scaled();
  let [W, H] = designSize(cfg);
  let k = Math.min(W, H) / 1080; // text and lines scale with the overlay
  let destroyed = false;
  const emit = (e) => { try { onEvent?.(e); } catch { /* the page's own problem, keep the stage running */ } };

  injectStyle();
  if (getComputedStyle(container).position === 'static') container.style.position = 'relative';

  // ---------- the layers ----------
  const root = div('sb-stage');
  const frame = div('sb-frame');
  const islandLayer = div('sb-layer');
  const clipLayer = div('sb-layer'); // cut to the shape: the buddy appears from behind its edges
  const shroud = div('sb-shroud');
  const bubbleLayer = div('sb-layer'); // not cut: the bubble may go anywhere on screen
  const guides = svgEl('svg', { class: 'sb-layer sb-guides' });
  const bubble = div('sb-bubble');
  const whoEl = div('sb-who'), qEl = div('sb-q'), sayEl = div('sb-say');
  bubble.append(whoEl, qEl, sayEl, document.createElement('i'));
  bubble.lastChild.className = 'sb-tail';
  clipLayer.append(shroud);
  bubbleLayer.append(bubble);
  frame.append(islandLayer, clipLayer, guides, bubbleLayer); // the bubble stays on top of the editor guides
  root.append(frame);
  container.append(root);

  // ---------- fit the design size into the container ("contain") ----------
  function fit() {
    const cw = container.clientWidth, ch = container.clientHeight;
    const s = cw && ch ? Math.min(cw / W, ch / H) : 1;
    frame.style.transform = `translate(${(cw - W * s) / 2}px, ${(ch - H * s) / 2}px) scale(${s})`;
    if (Math.abs(s - scale) > 1e-4) {
      scale = s;
      gk = 0.5 / s; // editor guides keep the same size on screen whatever the overlay's size
      if (ready) drawGuides();
    }
  }
  let scale = 0, gk = 1, ready = false;
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(fit) : null;
  if (ro) ro.observe(container); else addEventListener('resize', fit);

  // ---------- the buddy ----------
  let char = null, wantId = null, loadSeq = 0;
  async function loadCharacter() {
    const seq = ++loadSeq;
    wantId = cfg.character;
    let c = null;
    try {
      c = await createCharacter(cfg.character, { sizePx: Math.round(sizePx(scfg, W, H)) });
    } catch {
      emit({ type: 'error', message: 'The character could not be loaded.' });
    }
    if (seq !== loadSeq || destroyed) { try { c?.destroy(); } catch { /* already gone */ } return; }
    if (char) { char.el.remove(); try { char.destroy(); } catch { /* already gone */ } } // frees its WebGL
    char = c;
    if (!c) return;
    try { c.setTuning?.(tune); } catch { /* an old character without tuning */ }
    Object.assign(c.el.style, { position: 'absolute', left: '0px', top: '0px', transformOrigin: '50% 100%' });
    c.el.style.visibility = 'hidden';
    clipLayer.append(c.el);
  }
  const voicePitch = () => 880 * (CHARACTERS.find((c) => c.id === cfg.character)?.voice || 1);

  // ---------- islands ----------
  let islands = []; // { el, cx, top, w, height, standY }
  function buildIslands() {
    islandLayer.textContent = '';
    islands = [];
    if (cfg.mode !== 'island') return;
    for (const isl of cfg.islands) {
      const b = islandBox(isl, W, H);
      const art = islandSvg(Math.round(b.w));
      const el = div('sb-island');
      el.innerHTML = art.svg; // our own generated island art, never viewer text
      const top = b.cy - art.height / 2;
      Object.assign(el.style, { width: `${b.w}px`, height: `${art.height}px`, left: `${b.cx - b.w / 2}px`, top: `${top}px` });
      islandLayer.append(el);
      islands.push({ el, cx: b.cx, top, w: b.w, height: art.height, standY: art.standY });
    }
  }
  const islandBob = (i, t) => (edit ? 0 : Math.sin(t * 1.3 + i * 1.7) * 6 * k);

  // ---------- visuals that follow the settings ----------
  let shroudLook = null;
  function applyLook() {
    root.style.background = cfg.chroma;
    frame.style.background = cfg.chroma;
    frame.style.width = `${W}px`;
    frame.style.height = `${H}px`;
    frame.style.setProperty('--k', String(k));
    guides.setAttribute('viewBox', `0 0 ${W} ${H}`);
    clipLayer.style.clipPath = cfg.mode === 'edge' ? clipPathFor(cfg.shape, W, H) : 'none';
    const look = `${cfg.shroud.style} ${cfg.shroud.color}`;
    if (shroudLook !== look) {
      shroudLook = look;
      shroud.textContent = '';
      if (cfg.shroud.style === 'cloud') shroud.append(cloudSvg(cfg.shroud.color));
      if (cfg.shroud.style === 'aura') shroud.append(auraSvg(cfg.shroud.color));
    }
    whoEl.textContent = cfg.name;
    fit();
  }

  // ---------- what the buddy is doing ----------
  const st = {
    phase: 'away', // away | entering | in | leaving
    entryIdx: 0, inAmt: 0, u: 0, walkDir: 1, walkPause: 0,
    anim: null, visitStart: 0, leaveAt: 0, nextVisit: 0, nextLook: 0,
    island: 0, hop: null, nextHop: 0, climbAt: 0, walking: false, walkSign: 0,
  };
  let previewIdx = null, guidesOn = edit;
  let clock = performance.now() / 1000;

  function tween(key, to, dur, ease, done) {
    const from = st[key], t0 = clock;
    st.anim = (t) => {
      const u = Math.min(1, (t - t0) / dur);
      st[key] = from + (to - from) * ease(u);
      if (u >= 1) { st.anim = null; done?.(); }
    };
  }

  function enter(t) {
    const n = cfg.entries.length;
    let i = Math.floor(Math.random() * n);
    if (n > 1 && i === st.entryIdx) i = (i + 1) % n;
    Object.assign(st, { entryIdx: i, inAmt: 0, u: 0, walkDir: 1, walkPause: 0.6, phase: 'entering', visitStart: t });
    st.leaveAt = t + rnd(...VISIT) + (cfg.entries[i].kind === 'walk' ? 4 : 0);
    char?.setMood('content');
    char?.look(0);
    st.climbAt = t;
    const pulls = tune.climbPulls;
    tween('inAmt', 1, tune.climbTime, (u) => climbProgress(u, pulls), () => {
      st.phase = 'in';
      char?.setMood('happy');
      if (tune.climbHop) char?.hop();
      boing({ volume: cfg.sound.voice ? cfg.sound.volume : 0 });
    });
    emit({ type: 'enter', entry: i });
  }

  function leave() {
    st.phase = 'leaving';
    setWalk(0);
    char?.talk(false);
    char?.look(0);
    tween('inAmt', 0, tune.leaveTime, easeIn, () => {
      st.phase = 'away';
      st.nextVisit = clock + rnd(...AWAY);
      emit({ type: 'leave' });
    });
  }

  /** Put the buddy straight on screen (island mode, or a frozen preview). */
  function settle() {
    st.anim = null;
    st.hop = null;
    st.inAmt = 1;
    st.u = 0;
    st.phase = 'in';
  }

  // ---------- talking ----------
  const queue = []; // lines waiting for the buddy to be on screen (the newest 2 are kept)
  const talk = { on: false, text: '', shown: -1, start: 0, perChar: 0.04, hideAt: 0, typed: false };

  function speak(item, t) {
    const text = item.text;
    const toName = typeof item.to === 'string' ? item.to : String(item.to?.name || item.to?.nickname || '');
    const q = typeof item.q === 'string' ? item.q : '';
    qEl.textContent = toName ? `@${clip(toName, 18)}${q ? `: ${clip(q, 80)}` : ''}` : clip(q, 80);
    sayEl.textContent = '';
    whoEl.textContent = cfg.name;
    const voiceS = cfg.sound.voice ? chirp(text, { pitch: voicePitch(), volume: cfg.sound.volume, style: cfg.sound.style }) : 0;
    if (item.party) {
      burstDue = true;
      if (cfg.sound.voice) tada({ volume: cfg.sound.volume });
    }
    const perChar = clamp(((voiceS || text.length * 0.04) * 1000) / Math.max(1, text.length), 18, 60) / 1000;
    Object.assign(talk, { on: true, text, shown: 0, start: t, perChar, typed: false });
    talk.hideAt = t + Math.max(4.5, text.length * perChar + 3.2);
    st.leaveAt = Math.max(st.leaveAt, talk.hideAt + rnd(1.5, 3));
    bubble.classList.add('show');
    char?.setMood(item.party ? 'joy' : /\?/.test(text) ? 'surprised' : Math.random() < 0.5 ? 'happy' : 'joy');
    if (item.party) char?.hop();
    setWalk(0);
    char?.look(0);
    char?.talk(true);
    item.resolve(true);
    emit({ type: 'say', text });
  }

  function typeStep(t) {
    const n = Math.min(talk.text.length, Math.floor((t - talk.start) / talk.perChar) + 1);
    if (n !== talk.shown) { talk.shown = n; sayEl.textContent = talk.text.slice(0, n); }
    if (!talk.typed && n >= talk.text.length) { talk.typed = true; char?.talk(false); }
    if (t > talk.hideAt) {
      talk.on = false;
      bubble.classList.remove('show');
      char?.talk(false);
      char?.setMood('content');
    }
  }

  /** The bubble goes beside the buddy's head, toward the middle of the screen, kept fully on screen. */
  let bubbleSide = '';
  function placeBubble(p) {
    const bw = bubble.offsetWidth, bh = bubble.offsetHeight, m = 12 * k, gap = p.size * 0.62;
    const c = cfg.mode === 'edge' ? centerOf(cfg.shape, W, H) : { x: W / 2, y: H / 2 };
    const cl = Math.hypot(c.x - p.hx, c.y - p.hy) || 1;
    let dx = p.nx + (0.6 * (c.x - p.hx)) / cl, dy = p.ny + (0.6 * (c.y - p.hy)) / cl;
    const side = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 't-left' : 't-right') : dy > 0 ? 't-up' : 't-down';
    const vert = dy > 0 ? 't-up' : 't-down', horiz = dx > 0 ? 't-left' : 't-right';
    const flip = { 't-left': 't-right', 't-right': 't-left', 't-up': 't-down', 't-down': 't-up' };
    const order = [side, side === vert ? horiz : vert, flip[side === vert ? horiz : vert], flip[side]];
    const spot = (s) => {
      if (s === 't-left') return [p.hx + gap, p.hy - bh / 2];
      if (s === 't-right') return [p.hx - gap - bw, p.hy - bh / 2];
      if (s === 't-up') return [p.hx - bw / 2 + dx * bw * 0.3, p.hy + gap];
      return [p.hx - bw / 2 + dx * bw * 0.3, p.hy - gap - bh];
    };
    const fits = (s, [l, tp]) => (s === 't-left' || s === 't-right' ? l >= m && l + bw <= W - m : tp >= m && tp + bh <= H - m);
    let pick = order[0], at = spot(pick);
    for (const s of order) {
      const a = spot(s);
      if (fits(s, a)) { pick = s; at = a; break; }
    }
    const left = clamp(at[0], m, Math.max(m, W - bw - m)), top = clamp(at[1], m, Math.max(m, H - bh - m));
    if (pick !== bubbleSide) { bubbleSide = pick; bubble.className = `sb-bubble show ${pick}`; }
    bubble.style.left = `${left}px`;
    bubble.style.top = `${top}px`;
    const sideways = pick === 't-left' || pick === 't-right';
    const along = sideways ? p.hy - top : p.hx - left;
    bubble.style.setProperty('--tail', `${clamp(along, 30 * k, Math.max(30 * k, (sideways ? bh : bw) - 30 * k))}px`);
  }

  // ---------- behaviour, every frame (live mode) ----------
  function behaveEdge(t, dt) {
    if (st.phase === 'away') {
      if (queue.length || t > st.nextVisit) enter(t);
      return;
    }
    if (st.phase !== 'in') return;
    if (!talk.on && queue.length) { speak(queue.shift(), t); return; }
    if (!talk.on && t > st.leaveAt) { leave(); return; }
    const entry = cfg.entries[st.entryIdx];
    if (entry.kind === 'walk' && !talk.on) {
      walkStep(entry, dt, () => rnd(1, 2.5));
    } else if (t > st.nextLook) {
      // little peeking moves: look one way, then the other, now and then a tiny hop
      char?.look([-0.6, 0, 0.6, 0][Math.floor(Math.random() * 4)]);
      if (Math.random() < 0.25) char?.hop();
      st.nextLook = t + rnd(0.9, 2.2);
    }
  }

  /** Studio: no visits, looks or hops of its own; it only talks, walks and settles on islands. */
  function behaveStudio(t, dt) {
    if (cfg.mode === 'island') { if (st.phase !== 'in') settle(); }
    if (st.phase !== 'in') return;
    if (!talk.on && queue.length) { speak(queue.shift(), t); return; }
    const entry = cfg.entries[st.entryIdx];
    if (cfg.mode === 'edge' && entry?.kind === 'walk' && !talk.on && st.walking) walkStep(entry, dt, () => 0.8);
    else setWalk(0);
  }

  /**
   * One frame of walking along the edge between t and t2 (never past the edge's ends), pausing at each end.
   * The buddy is told which way it walks, so a walk clip plays facing that way (or a picture turns that way).
   */
  function walkStep(entry, dt, pauseFor) {
    const e = pointOnEdge(cfg.shape, entry.edge, 0, W, H);
    const len = e.len * Math.abs(entry.t2 - entry.t);
    if (st.walkPause > 0) { st.walkPause -= dt; setWalk(0); return; }
    if (len <= 1) { setWalk(0); return; }
    st.u += (st.walkDir * dt * sizePx(scfg, W, H) * tune.walkSpeed) / len;
    // which way that is for the buddy itself: along the edge, against its own "right" (it stands turned to the edge)
    const along = Math.sign(entry.t2 - entry.t || 1) * st.walkDir;
    const r = rotationFor(e.nx, e.ny);
    setWalk(Math.sign((e.tx * Math.cos(r) + e.ty * Math.sin(r)) * along) || 1);
    if (st.u >= 1 || st.u <= 0) { st.u = clamp(st.u, 0, 1); st.walkDir *= -1; st.walkPause = pauseFor(); setWalk(0); char?.look(0); }
  }
  function setWalk(d) {
    if (st.walkSign === d) return;
    st.walkSign = d;
    try { char?.walk?.(d); } catch { /* a buddy that can't walk */ }
  }

  function behaveIsland(t) {
    if (st.phase !== 'in') settle();
    if (st.hop) return;
    if (!talk.on && queue.length) { speak(queue.shift(), t); return; }
    if (!talk.on && islands.length > 1 && t > st.nextHop) {
      let to = Math.floor(Math.random() * islands.length);
      if (to === st.island) to = (to + 1) % islands.length;
      st.hop = { from: st.island, to, t0: t, dur: 0.9 };
      char?.hop();
      boing({ volume: cfg.sound.voice ? cfg.sound.volume : 0 });
      st.nextHop = t + rnd(...HOP_EVERY);
    } else if (t > st.nextLook) {
      char?.look([-0.5, 0, 0.5, 0][Math.floor(Math.random() * 4)]);
      st.nextLook = t + rnd(1.2, 3);
    }
  }

  /** Where the buddy is this frame: feet (x, y), turn, inward direction, head and size. */
  function currentPose(t) {
    const size = sizePx(scfg, W, H);
    if (cfg.mode === 'edge') {
      const entry = cfg.entries[Math.min(st.entryIdx, cfg.entries.length - 1)];
      const p = pose(entry, st.inAmt, st.u, scfg, W, H);
      if (!edit && st.phase === 'entering') p.rot += climbLean((t - st.climbAt) / tune.climbTime, tune.climbPulls);
      return feet(p);
    }
    if (!islands.length) return null;
    const spot = (i) => {
      const isl = islands[clamp(i, 0, islands.length - 1)];
      return [isl.cx, isl.top + isl.standY + islandBob(i, t)];
    };
    let [x, y] = spot(st.island);
    if (st.hop) {
      const u = clamp((t - st.hop.t0) / st.hop.dur, 0, 1), e = smooth(u);
      const [ax, ay] = spot(st.hop.from), [bx, by] = spot(st.hop.to);
      x = ax + (bx - ax) * e;
      y = ay + (by - ay) * e - (size * 0.8 + Math.abs(by - ay) * 0.3) * 4 * u * (1 - u);
      if (u >= 1) { st.island = st.hop.to; st.hop = null; }
    }
    return feet({ x, y, rot: 0, nx: 0, ny: -1, hx: x, hy: y - size * 0.55, size });
  }

  /** (x, y) is where its feet touch: the middle of its body (hx, hy) comes from its studio center point. */
  function feet(p) {
    const vx = (tune.centerX - tune.feetX) * p.size, vy = (tune.centerY - tune.feetY) * p.size;
    const c = Math.cos(p.rot), s = Math.sin(p.rot);
    return { ...p, hx: p.x + vx * c - vy * s, hy: p.y + vx * s + vy * c };
  }

  function draw(t, dt) {
    const p = currentPose(t);
    const shown = st.phase !== 'away' && !!p;
    for (let i = 0; i < islands.length; i++) islands[i].el.style.transform = `translateY(${islandBob(i, t)}px)`;
    // the cloud is for edge mode (he pops out of it); the aura goes behind him anywhere
    const style = cfg.shroud.style;
    const useShroud = shown && ((style === 'cloud' && cfg.mode === 'edge') || style === 'aura');
    shroud.style.visibility = useShroud ? 'visible' : 'hidden';
    if (useShroud) {
      const aura = style === 'aura';
      const d = p.size * (aura ? 1.35 + (edit ? 0 : Math.sin(t * 2.2) * 0.05) : 1.9);
      const spin = aura && !edit ? t * 0.4 : p.rot;
      shroud.style.width = shroud.style.height = `${d}px`;
      shroud.style.transform = `translate(${p.hx - d / 2}px, ${p.hy - d / 2}px) rotate(${spin}rad)`;
    }
    if (char) {
      const outline = shown && style === 'outline' ? outlineFilter(Math.max(2, Math.round(p.size * 0.014)), cfg.shroud.color) : '';
      if (char.el.style.filter !== outline) char.el.style.filter = outline;
      char.el.style.visibility = shown ? 'visible' : 'hidden';
      if (shown) {
        // the box is placed so its feet point sits on (x, y), and it turns around that point
        const origin = `${tune.feetX * 100}% ${tune.feetY * 100}%`;
        if (char.el.style.transformOrigin !== origin) char.el.style.transformOrigin = origin;
        char.el.style.transform = `translate(${p.x - tune.feetX * p.size}px, ${p.y - tune.feetY * p.size}px) rotate(${p.rot}rad)`;
        try { char.update(dt, t); } catch { /* one bad frame should not stop the stage */ }
      }
    }
    if (talk.on && p) placeBubble(p);
    if (burstDue && p && shown) { burstDue = false; confetti(p); }
  }

  // ---------- celebrations: a little confetti pop around the head ----------
  let burstDue = false;
  function confetti(p) {
    const near = (a, b) => {
      const x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16);
      return Math.abs((x >> 16) - (y >> 16)) + Math.abs(((x >> 8) & 255) - ((y >> 8) & 255)) + Math.abs((x & 255) - (y & 255)) < 120;
    };
    const colors = CONFETTI.filter((c) => !near(c, cfg.chroma)); // never the key colour, or bits would vanish
    for (let i = 0; i < 22; i++) {
      const el = div('sb-bit');
      const r = (8 + Math.random() * 8) * k;
      Object.assign(el.style, { width: `${r}px`, height: `${r * (i % 3 ? 1 : 0.5)}px`, background: colors[i % colors.length],
        borderRadius: i % 2 ? '50%' : '2px', transform: `translate(${p.hx}px, ${p.hy}px)` });
      frame.append(el);
      const a = (i / 22) * Math.PI * 2 + Math.random() * 0.3, d = p.size * (0.5 + Math.random() * 0.6);
      const tx = p.hx + Math.cos(a) * d, ty = p.hy + Math.sin(a) * d;
      const anim = el.animate?.([
        { transform: `translate(${p.hx}px, ${p.hy}px) scale(.4)`, opacity: 1 },
        { transform: `translate(${tx}px, ${ty}px) rotate(${180 + Math.random() * 360}deg)`, opacity: 1, offset: 0.55 },
        { transform: `translate(${tx}px, ${ty + p.size * 0.35}px) rotate(${360 + Math.random() * 360}deg)`, opacity: 0 },
      ], { duration: 1300 + Math.random() * 500, easing: 'cubic-bezier(.2,.7,.3,1)' });
      if (anim) anim.onfinish = () => el.remove(); else setTimeout(() => el.remove(), 1500);
    }
  }

  // ---------- edit-mode guides ----------
  function arrow(g, ax, ay, bx, by, color) {
    const len = Math.hypot(bx - ax, by - ay) || 1, ux = (bx - ax) / len, uy = (by - ay) / len, h = 22 * gk;
    g.append(svgEl('line', { x1: ax, y1: ay, x2: bx - ux * h * 0.6, y2: by - uy * h * 0.6, stroke: '#fff', 'stroke-width': 10 * gk, 'stroke-linecap': 'round' }));
    g.append(svgEl('line', { x1: ax, y1: ay, x2: bx - ux * h * 0.6, y2: by - uy * h * 0.6, stroke: color, 'stroke-width': 5 * gk, 'stroke-dasharray': `${14 * gk} ${10 * gk}` }));
    const pts = [[bx, by], [bx - ux * h - uy * h * 0.6, by - uy * h + ux * h * 0.6], [bx - ux * h + uy * h * 0.6, by - uy * h - ux * h * 0.6]];
    g.append(svgEl('polygon', { points: pts.map((q) => q.join(',')).join(' '), fill: color, stroke: '#fff', 'stroke-width': 3 * gk }));
  }
  function dot(g, x, y, label, fill, r = 20 * gk) {
    g.append(svgEl('circle', { cx: x, cy: y, r, fill, stroke: '#fff', 'stroke-width': 4 * gk }));
    const tx = svgEl('text', { x, y, fill: '#fff', 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-size': 22 * gk });
    tx.textContent = String(label);
    g.append(tx);
  }
  function drawGuides() {
    guides.textContent = '';
    guides.style.display = edit ? '' : 'none';
    if (!edit) return;
    const g = svgEl('g');
    guides.append(g);
    const size = sizePx(scfg, W, H);
    if (cfg.mode === 'edge') {
      if (guidesOn) {
        const pts = cfg.shape.map(([x, y]) => `${x * W},${y * H}`).join(' ');
        g.append(svgEl('polygon', { points: pts, fill: 'none', stroke: '#fff', 'stroke-width': 9 * gk, 'stroke-linejoin': 'round' }));
        g.append(svgEl('polygon', { points: pts, fill: 'none', stroke: INK, 'stroke-width': 4 * gk, 'stroke-dasharray': `${18 * gk} ${12 * gk}`, 'stroke-linejoin': 'round' }));
        cfg.entries.forEach((e, i) => {
          const a = pose(e, 1, 0, scfg, W, H);
          if (e.kind === 'walk') {
            const b = pose(e, 1, 1, scfg, W, H);
            g.append(svgEl('circle', { cx: b.ex, cy: b.ey, r: 10 * gk, fill: '#fff', stroke: i === previewIdx ? GOLD : PINK, 'stroke-width': 5 * gk }));
          }
          if (i === previewIdx) return; // the frozen buddy and its gold arrow mark this one
          const r = 20 * gk; // just inside the edge, so it is never cut off
          dot(g, a.ex + a.nx * r, a.ey + a.ny * r, i + 1, PINK, r);
        });
      }
      if (previewIdx !== null) {
        const e = cfg.entries[previewIdx];
        const a = pose(e, 1, 0, scfg, W, H);
        if (e.kind === 'walk') {
          // A -> B along the edge, drawn just inside it
          const b = pose(e, 1, 1, scfg, W, H), inset = 26 * gk;
          arrow(g, a.ex + a.nx * inset, a.ey + a.ny * inset, b.ex + b.nx * inset, b.ey + b.ny * inset, GOLD);
          dot(g, a.ex + a.nx * inset, a.ey + a.ny * inset, 'A', INK, 16 * gk);
          dot(g, b.ex + b.nx * inset, b.ey + b.ny * inset, 'B', INK, 16 * gk);
        } else {
          // the way it slides in: from the edge, into the screen, as deep as it goes, beside the buddy
          const side = size * 0.62, d = e.depth * size;
          const sx = a.ex + a.tx * side, sy = a.ey + a.ty * side;
          arrow(g, sx, sy, sx + a.nx * d, sy + a.ny * d, GOLD);
        }
      }
    } else {
      islands.forEach((isl, i) => {
        if (guidesOn || i === previewIdx) {
          const pad = 10 * gk;
          g.append(svgEl('rect', { x: isl.cx - isl.w / 2 - pad, y: isl.top - size - pad, width: isl.w + pad * 2, height: isl.height + size + pad * 2,
            rx: 24 * gk, fill: 'none', stroke: i === previewIdx ? GOLD : INK, 'stroke-width': 4 * gk, 'stroke-dasharray': `${18 * gk} ${12 * gk}` }));
          dot(g, isl.cx - isl.w / 2, isl.top - size, i + 1, i === previewIdx ? GOLD : PINK);
        }
      });
    }
  }

  // ---------- one loop for everything ----------
  let raf = 0, lastMs = performance.now();
  function tick(ms) {
    if (destroyed) return;
    raf = requestAnimationFrame(tick);
    const dt = clamp((ms - lastMs) / 1000, 0, 0.05);
    lastMs = ms;
    const t = (clock = ms / 1000);
    while (queue.length && t - queue[0].at > STALE) queue.shift().resolve(false); // too old to answer now
    if (talk.on) typeStep(t);
    if (st.anim) st.anim(t);
    if (edit) {
      if (!talk.on && queue.length && st.phase === 'in') speak(queue.shift(), t);
    } else if (studio) behaveStudio(t, dt);
    else if (cfg.mode === 'edge') behaveEdge(t, dt);
    else behaveIsland(t);
    draw(t, dt);
  }

  // ---------- the stage's own controls ----------
  let chip = null;
  function syncChip() {
    const want = !edit && cfg.sound.voice;
    if (want && !chip) chip = soundChip(root);
    if (!want && chip) { chip.remove(); chip = null; }
  }

  function resetForMode() {
    st.anim = null;
    st.hop = null;
    st.island = 0;
    st.entryIdx = 0;
    st.nextHop = clock + rnd(...HOP_EVERY);
    if (cfg.mode === 'island') settle();
    else { st.phase = 'away'; st.inAmt = 0; st.nextVisit = clock + rnd(2, 4); }
  }

  const stage = {
    setConfig(next) {
      if (destroyed) return;
      const prev = cfg, prevSize = sizePx(scfg, W, H);
      cfg = sanitize(next);
      tune = tuningFor(cfg.character, saved);
      scfg = scaled();
      [W, H] = designSize(cfg);
      k = Math.min(W, H) / 1080;
      applyLook();
      if (cfg.character !== wantId) loadCharacter();
      else {
        if (char && Math.round(sizePx(scfg, W, H)) !== Math.round(prevSize)) char.setSize(Math.round(sizePx(scfg, W, H)));
        try { char?.setTuning?.(tune); } catch { /* an old character without tuning */ }
      }
      buildIslands();
      if (cfg.mode !== prev.mode) resetForMode();
      if (st.entryIdx >= cfg.entries.length) { st.entryIdx = 0; if (!edit && cfg.mode === 'edge') { st.phase = 'away'; st.anim = null; st.inAmt = 0; } }
      if (st.island >= islands.length) { st.island = 0; st.hop = null; }
      if (edit && previewIdx !== null) stage.preview(previewIdx);
      else drawGuides();
      syncChip();
    },

    say(text, { to, q, party = false } = {}) {
      const s = String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, 300);
      if (!s || destroyed) return Promise.resolve(false);
      if (edit && previewIdx === null) stage.preview(0);
      return new Promise((resolve) => {
        queue.push({ text: s, to, q: typeof q === 'string' ? q.slice(0, 200) : '', party: !!party, at: performance.now() / 1000, resolve });
        while (queue.length > 2) queue.shift().resolve(false);
      });
    },

    preview(i) {
      if (!edit || destroyed) return;
      const n = cfg.mode === 'edge' ? cfg.entries.length : islands.length;
      if (i === null || i === undefined || !Number.isFinite(Number(i)) || Number(i) < 0 || !n) {
        previewIdx = null;
        st.phase = 'away';
      } else {
        previewIdx = clamp(Math.floor(Number(i)), 0, n - 1);
        settle();
        if (cfg.mode === 'edge') st.entryIdx = previewIdx;
        else st.island = previewIdx;
      }
      drawGuides();
    },

    /** New tuning for every character (from the studio, or the overlay's next settings refresh). */
    setTuning(all) {
      if (destroyed) return;
      const prevSize = sizePx(scfg, W, H);
      saved = cleanTuning(all);
      tune = tuningFor(cfg.character, saved);
      scfg = scaled();
      if (char && Math.round(sizePx(scfg, W, H)) !== Math.round(prevSize)) char.setSize(Math.round(sizePx(scfg, W, H)));
      try { char?.setTuning?.(tune); } catch { /* an old character without tuning */ }
      drawGuides();
    },

    /** Studio buttons: 'enter' | 'leave' | 'walk' | 'startle' | 'hop' | 'happy' | 'look-left' | 'look-right'. */
    act(name) {
      if (!studio || destroyed) return;
      if (name === 'enter' && cfg.mode === 'edge') {
        st.anim = null;
        st.phase = 'away';
        st.walking = false;
        enter(clock);
      } else if (name === 'leave' && cfg.mode === 'edge' && st.phase === 'in') {
        st.walking = false;
        leave();
      } else if (name === 'walk') {
        st.walking = !st.walking;
        st.walkPause = 0;
      } else if (name === 'startle') char?.setMood('surprised');
      else if (name === 'hop') char?.hop();
      else if (name === 'happy') char?.setMood('joy');
      else if (name === 'look-left') char?.look(-1);
      else if (name === 'look-right') char?.look(1);
    },

    /** What the studio shows next to its buttons. */
    get phase() { return st.phase; },

    showGuides(on) {
      guidesOn = !!on;
      drawGuides();
    },

    /** Turns a click on the page into overlay coordinates (0..1), for the editor. */
    toDesign(clientX, clientY) {
      const r = frame.getBoundingClientRect();
      return { x: clamp((clientX - r.left) / (r.width || 1), 0, 1), y: clamp((clientY - r.top) / (r.height || 1), 0, 1) };
    },

    destroy() {
      if (destroyed) return;
      destroyed = true;
      cancelAnimationFrame(raf);
      if (ro) ro.disconnect(); else removeEventListener('resize', fit);
      chip?.remove();
      while (queue.length) queue.shift().resolve(false);
      loadSeq++;
      if (char) { try { char.destroy(); } catch { /* already gone */ } char = null; }
      root.remove();
    },
  };

  applyLook();
  await loadCharacter();
  if (destroyed) return stage;
  buildIslands();
  resetForMode();
  if (edit) stage.preview(0);
  else drawGuides();
  syncChip();
  ready = true;
  raf = requestAnimationFrame(tick);
  return stage;
}

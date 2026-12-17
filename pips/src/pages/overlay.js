// The overlay page (overlay.html). The streamer opens their private link (…/overlay#t=<key>) in a browser
// window or an OBS / TikTok LIVE Studio browser source. This page:
//   1. reads the key from the link's # part (browsers never send that part to any server or log),
//   2. asks our server for the overlay's settings (and whether the plan is active),
//   3. shows the character, listens to the live chat, and asks our server for a short reply now and then.
// The AI's instructions and all secret keys stay on the server; this page only ever holds the overlay key.
import { createStage } from '../overlay/engine.js';
import { connectChat } from '../overlay/chat/index.js';
import { createResponder } from '../overlay/chat/responder.js';
import { createParty, celebrationLine, celebrationLabel } from '../overlay/chat/celebrate.js';
import { designSize } from '../shared/config.js';

const REFRESH_MS = 60_000; // pick up dashboard changes once a minute
const TICK_MS = 500; // how often we check for a comment to answer
const PILL_MS = 5_000; // the status pill hides again after this long, so it doesn't sit on stream

const container = document.getElementById('overlay');
const hash = new URLSearchParams(location.hash.slice(1));
const token = hash.get('t') || '';
const demo = hash.get('demo') === '1';

let stage = null, chat = null, responder = null, party = null, cfg = null, cfgKey = '', chatKey = '';
let starting = false, stopped = false, busy = false, pauseUntil = 0, failures = 0;
let demoTimer = null, refreshTimer = null, tickTimer = null;

// ---------------------------------------------------------------- small helpers
function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text; // always plain text, never HTML
  return e;
}

let noteEl = null;
function note(title, body) {
  if (!noteEl) { noteEl = el('div', 'sb-note'); container.append(noteEl); }
  noteEl.replaceChildren(el('b', '', title), el('span', '', body));
}
function clearNote() { noteEl?.remove(); noteEl = null; }

const pill = el('div', 'sb-pill');
container.append(pill);
let pillTimer = null;
function showPill(text, ms = PILL_MS) {
  pill.textContent = text;
  pill.classList.add('on');
  clearTimeout(pillTimer);
  pillTimer = setTimeout(() => pill.classList.remove('on'), ms);
}

// ---------------------------------------------------------------- crop outline
// A thin dark line around the pip's area, so a window capture can be cropped to it. On when the link has
// &outline=1 (the dashboard's "Open overlay window" adds it); the O key turns it on and off.
const crop = el('div', 'sb-crop');
const diagEl = el('div', 'sb-diag');
crop.append(el('span', '', 'Crop just inside this line · press O to hide it'), diagEl);

// What the chat connection is doing, shown inside the outline (setup only) and in the Terminal on your own computer.
// Counts and names only: no chat text leaves this page for it.
const diag = { status: 'starting', frames: 0, shape: '', heard: 0, last: '', replies: 0, problem: '' };
function showDiag() {
  if (!cropOn) return;
  const c = cfg?.chat || {};
  const where = c.platform === 'tiktok' ? `TikTok @${c.username || '?'}` : c.platform === 'twitch' ? `Twitch ${c.username || '?'}` : 'no chat platform chosen';
  const when = cfg?.ai?.cadence === 'called' ? `only when someone types ${cfg?.ai?.trigger || '#pip'} or @name` : `about every ${cfg?.ai?.cadence === '10s' ? 10 : 5} seconds`;
  diagEl.replaceChildren(
    el('b', '', `Chat: ${where} · ${demo ? 'demo mode' : diag.status}`),
    el('div', '', `Messages from ${c.platform === 'twitch' ? 'Twitch' : 'TikTok'}: ${diag.frames}${diag.shape ? ` (last: ${diag.shape})` : ''}`),
    el('div', '', `Comments heard: ${diag.heard}${diag.last ? ` · last from ${diag.last}` : ''}`),
    el('div', '', `Pip replies: ${diag.replies} · answers ${when}${diag.problem ? ` · problem: ${diag.problem}` : ''}`),
  );
}
const isLocal = ['localhost', '127.0.0.1'].includes(location.hostname);
let sentDiag = '';
setInterval(() => {
  showDiag();
  if (!isLocal || stopped) return;
  const msg = JSON.stringify({ ...diag, platform: cfg?.chat?.platform || '', user: cfg?.chat?.username || '', cadence: cfg?.ai?.cadence || '' });
  if (msg === sentDiag) return;
  sentDiag = msg;
  fetch('/api/dev-status', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: msg, credentials: 'omit' }).catch(() => {});
}, 2_000);
let cropOn = hash.get('outline') === '1';
function placeCrop() {
  if (!cropOn) { crop.remove(); return; }
  if (!crop.isConnected) container.append(crop);
  showDiag();
  const [W, H] = designSize(cfg);
  const cw = container.clientWidth, ch = container.clientHeight;
  const k = Math.min(cw / W, ch / H) || 1, w = W * k, h = H * k;
  Object.assign(crop.style, { left: `${(cw - w) / 2}px`, top: `${(ch - h) / 2}px`, width: `${w}px`, height: `${h}px` });
}
if (typeof ResizeObserver === 'function') new ResizeObserver(placeCrop).observe(container);
else addEventListener('resize', placeCrop);
addEventListener('keydown', (e) => {
  if (e.key !== 'o' && e.key !== 'O') return;
  cropOn = !cropOn;
  placeCrop();
});
placeCrop();

function setBackground(color) {
  if (typeof color === 'string' && /^#[0-9a-fA-F]{6}$/.test(color)) {
    document.documentElement.style.background = color;
    document.body.style.background = color;
  }
}

/** POST JSON to our own server. Returns { status, body } (status 0 = network problem). */
async function post(path, data) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15_000);
  try {
    const res = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
      credentials: 'omit',
      cache: 'no-store',
      signal: ctrl.signal,
    });
    let body = null;
    try { body = await res.json(); } catch { body = null; }
    return { status: res.status, body: body && typeof body === 'object' ? body : {} };
  } catch {
    return { status: 0, body: {} };
  } finally {
    clearTimeout(timer);
  }
}

// ---------------------------------------------------------------- settings from the server
async function load() {
  clearTimeout(refreshTimer);
  const { status, body } = await post('/api/overlay', { t: token });
  if (status === 401 || status === 403 || status === 404) {
    stop();
    note('This overlay link no longer works', 'It was replaced by a new link (or mistyped). Copy the current overlay link from your pips dashboard.');
    return; // a replaced link never comes back, so stop checking
  }
  if (status === 402 || (status === 200 && body.active === false)) {
    stop();
    note('Your pips plan is paused', 'Renew it in your dashboard and your pip comes back here by itself.');
  } else if (status === 200 && body.config && typeof body.config === 'object') {
    if (stage) { apply(body.config); applyTuning(body.tuning); }
    else await start(body.config, body.tuning);
  } else if (!stage) {
    note('Getting your pip ready…', 'We can’t reach pips right now. Trying again in a moment.');
    refreshTimer = setTimeout(load, 10_000);
    return;
  }
  if (!stopped) refreshTimer = setTimeout(load, REFRESH_MS);
}

async function start(config, tuning) {
  if (starting) return;
  starting = true;
  try {
    cfg = config;
    cfgKey = JSON.stringify(config);
    setBackground(config.chroma);
    placeCrop();
    try {
      tuningKey = JSON.stringify(tuning || {});
      stage = await createStage(container, config, { mode: 'live', tuning: tuning || {} });
    } catch {
      note('Your pip couldn’t start here', 'This browser may have graphics turned off. In OBS, turn on browser source hardware acceleration, or try Chrome.');
      return;
    }
    clearNote();
    responder = createResponder(config);
    party = createParty(config);
    startChat();
    tickTimer = tickTimer || setInterval(tick, TICK_MS);
  } finally {
    starting = false;
  }
}

/** New character tuning from the studio: applied on the next settings refresh, no reload needed. */
let tuningKey = '';
function applyTuning(tuning) {
  const key = JSON.stringify(tuning || {});
  if (key === tuningKey) return;
  tuningKey = key;
  stage.setTuning(tuning || {});
}

/** New settings from the dashboard: apply them without reopening the overlay. */
function apply(config) {
  const key = JSON.stringify(config);
  if (key === cfgKey) return;
  cfg = config;
  cfgKey = key;
  setBackground(config.chroma);
  placeCrop();
  stage.setConfig(config);
  responder.setConfig(config);
  party.setConfig(config);
  if (chatKeyOf(config) !== chatKey) startChat(); // they changed platform or username
}

function stop() {
  clearInterval(tickTimer); tickTimer = null;
  stopChat();
  if (stage) { try { stage.destroy(); } catch { /* already gone */ } stage = null; }
}

// ---------------------------------------------------------------- chat
const chatKeyOf = (c) => `${c?.chat?.platform}|${c?.chat?.username}`;

const STATUS_TEXT = {
  connecting: 'connecting to chat…',
  live: 'chat connected ✓',
  offline: 'chat offline, retrying…',
};

function startChat() {
  stopChat();
  chatKey = chatKeyOf(cfg);
  if (demo) {
    showPill('demo mode: pretend viewers', 8_000);
    demoTimer = setTimeout(demoComment, 1_500);
    return;
  }
  const hear = (c) => { diag.heard++; diag.last = c.user.name; responder?.hear(c); };
  diag.status = ['tiktok', 'twitch'].includes(cfg?.chat?.platform) ? 'connecting' : 'off: choose TikTok or Twitch in the dashboard';
  chat = connectChat(cfg, {
    token,
    onComment: hear,
    onEvent: (e) => party?.hear(e),
    onFrame: (shape) => { diag.frames++; diag.shape = shape; },
    onStatus: (s) => {
      const text = STATUS_TEXT[s] || (s.startsWith('error: ') ? s.slice(7) : s);
      diag.status = text;
      showPill(text, s.startsWith('error') ? 10_000 : PILL_MS);
    },
  });
}

function stopChat() {
  clearTimeout(demoTimer); demoTimer = null;
  if (chat) { try { chat.close(); } catch { /* ignore */ } chat = null; }
}

// ---------------------------------------------------------------- answering
async function tick() {
  if (busy || !stage || !responder) return;
  // a follow, gift, sub, ... comes first; its line is made right here, so it costs no AI use
  const ev = party?.next();
  if (ev) {
    const line = celebrationLine(ev);
    busy = true;
    try { if (line) await stage.say(line, { to: ev.user.name, q: celebrationLabel(ev), party: true }); } finally { busy = false; }
    return;
  }
  if (Date.now() < pauseUntil) return;
  const c = responder.next();
  if (!c) return;
  busy = true; // never more than one request at a time
  try {
    let text = '';
    if (demo) text = demoReply(c.user.name);
    else {
      const { status, body } = await post('/api/reply', { t: token, name: c.user.name, text: c.text });
      if (status !== 200) diag.problem = typeof body.error === 'string' ? body.error.slice(0, 120) : `server said ${status || 'nothing'}`;
      if (status === 200 && typeof body.text === 'string') { text = body.text; diag.replies++; diag.problem = ''; }
      else if (status === 401 || status === 402 || status === 403) { load(); return; } // plan or link changed
      else if (status === 429) { pauseUntil = Date.now() + 20_000; return; } // too many: take a short break
      else { failures++; pauseUntil = Date.now() + Math.min(60_000, 2_000 * 2 ** failures); return; }
    }
    failures = 0;
    if (text && stage) await stage.say(text, { to: c.user.name, q: c.text });
  } catch {
    failures++;
    pauseUntil = Date.now() + Math.min(60_000, 2_000 * 2 ** failures);
  } finally {
    busy = false;
  }
}

// ---------------------------------------------------------------- demo mode (#t=…&demo=1)
// Pretend viewers chat every few seconds, so the streamer can line up the capture without going live.
// Demo replies are made right here (no AI use).
const DEMO_NAMES = ['sunnybee', 'Mochi Cat', 'pixel_fox', 'Luna', 'gamer_gran', 'Taco Time'];
const DEMO_LINES = ['hi!! first time here', 'what are you playing today?', 'this stream is so cozy', 'how is everyone doing', 'love the little pip', 'good morning chat', 'can you say hi to my sister?', 'what is your favorite snack?'];
const DEMO_REPLIES = ['Hi {name}, so happy you’re here!', 'Ooh, great question {name}, stick around and see!', 'Aww thank you {name}, you’re the best!', 'Hehe, hello {name}, grab a snack and stay a while!', 'Welcome in {name}, the more the merrier!'];
const rnd = (a) => a[Math.floor(Math.random() * a.length)];

function demoComment() {
  if (!responder || !cfg) return;
  const name = rnd(DEMO_NAMES);
  const called = cfg.ai?.cadence === 'called' || Math.random() < 0.3;
  const text = `${called ? `${cfg.ai?.trigger || '#pip'} ` : ''}${rnd(DEMO_LINES)}`;
  responder.hear({ user: { id: `demo:${name}`, name }, text, ts: Date.now() });
  if (Math.random() < 0.2) { // now and then a pretend follow or gift, to show the celebration
    const kind = cfg.chat?.platform === 'twitch' ? rnd(['sub', 'raid']) : rnd(['follow', 'gift', 'share']);
    party?.hear({ kind, user: { id: `demo:${name}:${Date.now()}`, name }, gift: kind === 'gift' ? 'Rose' : undefined, ts: Date.now() });
  }
  demoTimer = setTimeout(demoComment, 3_000 + Math.random() * 3_000);
}
const demoReply = (name) => rnd(DEMO_REPLIES).replace('{name}', name);

// ---------------------------------------------------------------- go
addEventListener('hashchange', () => location.reload()); // a different link pasted into the same window
if (!/^[A-Za-z0-9_-]{20,128}$/.test(token)) {
  stopped = true;
  note('Almost there!', 'This overlay link is missing its private key. Copy the full overlay link from your pips dashboard.');
} else {
  load();
}

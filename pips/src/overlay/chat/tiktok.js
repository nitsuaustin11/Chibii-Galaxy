// Reads a TikTok LIVE's chat through Euler Stream's WebSocket.
// Our server makes a short-lived pass (JWT) that only works for this streamer's saved TikTok username, so no
// secret key ever reaches the browser. The exact message layout isn't documented to us, so the reader below
// looks through whatever JSON arrives and picks out anything that looks like a chat message.

const MAX_FRAME = 1_000_000; // ignore absurdly big messages
const MAX_DEPTH = 8;
const MAX_NODES = 5_000;

const isObj = (v) => v !== null && typeof v === 'object';
const str = (v) => (typeof v === 'string' ? v : typeof v === 'number' && Number.isFinite(v) ? String(v) : '');
const TYPE_KEYS = ['type', 'event', 'name', 'method', 'eventType', 'msgType', 'messageType', 'kind'];
const TEXT_KEYS = ['comment', 'content', 'text', 'message'];
const NOT_CHAT = /(gift|like|member|join|social|follow|share|room|control|emote|subscribe)/i;

function typeOf(o, keys = TYPE_KEYS) {
  for (const k of keys) { const v = o[k]; if (typeof v === 'string' && v) return v; }
  return '';
}
// the stricter list (no 'name' / 'kind', which may just be someone's name) for skipping non-chat events
const EVENT_KEYS = ['type', 'event', 'method', 'eventType', 'msgType', 'messageType'];

function textOf(o) {
  for (const k of TEXT_KEYS) { const v = o[k]; if (typeof v === 'string' && v.trim()) return v; }
  return '';
}

function userOf(o) {
  const u = isObj(o.user) ? o.user : isObj(o.userInfo) ? o.userInfo : isObj(o.author) ? o.author : {};
  const handle = str(u.uniqueId) || str(u.unique_id) || str(u.displayId) || str(u.username) || str(o.uniqueId) || str(o.unique_id) || '';
  const name = str(u.nickname) || str(u.nickName) || str(o.nickname) || handle;
  const id = str(u.userId) || str(u.user_id) || str(u.id) || str(o.userId) || handle;
  return name && id ? { id: `tt:${id}`, name } : null;
}

// a chat message itself, or the object around it ({ type: 'chat', data: { comment, user } })
function asChat(o) {
  const type = typeOf(o);
  const chatType = /chat/i.test(type) && !NOT_CHAT.test(type.replace(/chat/gi, ''));
  const bodies = [o];
  if (chatType) for (const k of ['data', 'payload', 'message', 'msg', 'event', 'body']) if (isObj(o[k])) bodies.push(o[k]);
  for (const b of bodies) {
    const text = textOf(b);
    if (!text) continue;
    // a typed chat message, or the tiktok-live-connector shape { comment, user: {...} } with no type at all
    const looksChat = chatType || (typeof b.comment === 'string' && isObj(b.user) && !NOT_CHAT.test(typeOf(b, EVENT_KEYS)));
    if (!looksChat) continue;
    const user = userOf(b) || (b !== o ? userOf(o) : null);
    if (user) return { user, text };
  }
  return null;
}

/** All chat messages found in one WebSocket message (string or already-parsed JSON). Never throws. */
export function parseTikTokFrame(data) {
  let root = data;
  if (typeof data === 'string') {
    if (data.length > MAX_FRAME) return [];
    try { root = JSON.parse(data); } catch { return []; }
  }
  if (!isObj(root)) return [];
  const out = [];
  let nodes = 0;
  const walk = (node, depth) => {
    if (!isObj(node) || depth > MAX_DEPTH || ++nodes > MAX_NODES) return;
    if (Array.isArray(node)) { for (const n of node) walk(n, depth + 1); return; }
    const type = typeOf(node, EVENT_KEYS);
    if (type && !/chat/i.test(type) && NOT_CHAT.test(type)) return; // a gift, like, join, … event: nothing inside is chat
    const chat = asChat(node);
    if (chat) {
      const text = chat.text.replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
      if (text) out.push({ user: chat.user, text });
      return;
    }
    for (const k of Object.keys(node)) if (isObj(node[k])) walk(node[k], depth + 1);
  };
  walk(root, 0);
  return out;
}

// ---------------------------------------------------------------- stream moments (follow, share, gift)
const BODY_KEYS = ['data', 'payload', 'message', 'msg', 'event', 'body'];
const DISPLAY_KEYS = ['displayType', 'display_type', 'label', 'action'];

function giftNameOf(b) {
  const g = isObj(b.giftDetails) ? b.giftDetails : isObj(b.gift) ? b.gift : isObj(b.extendedGiftInfo) ? b.extendedGiftInfo : {};
  return (str(g.giftName) || str(g.name) || str(b.giftName)).slice(0, 30);
}

// a gift that is part of a still-running streak (TikTok sends one per tap): only the last one counts
function giftStillGoing(b) {
  const type = Number(b.giftType ?? (isObj(b.giftDetails) ? b.giftDetails.giftType : undefined));
  const end = b.repeatEnd ?? b.repeat_end;
  return type === 1 && (end === false || end === 0);
}

function eventOf(node) {
  const type = typeOf(node, EVENT_KEYS);
  if (!type || /chat/i.test(type)) return null;
  const bodies = [node];
  for (const k of BODY_KEYS) if (isObj(node[k])) bodies.push(node[k]);
  let kind = /gift/i.test(type) ? 'gift' : /follow/i.test(type) ? 'follow' : /share/i.test(type) ? 'share' : '';
  if (!kind && /social/i.test(type)) {
    const shown = bodies.map((b) => DISPLAY_KEYS.map((k) => str(b[k])).join(' ') + ' ' + str(isObj(b.common) ? b.common.displayText?.defaultPattern ?? '' : '')).join(' ');
    kind = /follow/i.test(shown) ? 'follow' : /share/i.test(shown) ? 'share' : '';
  }
  if (!kind) return null;
  for (const b of bodies) {
    const user = userOf(b);
    if (!user) continue;
    if (kind === 'gift' && giftStillGoing(b)) return { skip: true };
    const ev = { kind, user };
    if (kind === 'gift') { const g = giftNameOf(b).replace(/[\u0000-\u001f\u007f<>]/g, '').trim(); if (g) ev.gift = g; }
    return ev;
  }
  return { skip: true };
}

/** Follows, shares and finished gifts found in one WebSocket message: [{ kind, user: {id, name}, gift? }]. Never throws. */
export function parseTikTokEvents(data) {
  let root = data;
  if (typeof data === 'string') {
    if (data.length > MAX_FRAME) return [];
    try { root = JSON.parse(data); } catch { return []; }
  }
  if (!isObj(root)) return [];
  const out = [];
  let nodes = 0;
  const walk = (node, depth) => {
    if (!isObj(node) || depth > MAX_DEPTH || ++nodes > MAX_NODES || out.length >= 20) return;
    if (Array.isArray(node)) { for (const n of node) walk(n, depth + 1); return; }
    const ev = eventOf(node);
    if (ev) { if (!ev.skip) out.push(ev); return; }
    for (const k of Object.keys(node)) if (isObj(node[k])) walk(node[k], depth + 1);
  };
  walk(root, 0);
  return out;
}

/** Turns expiresAt (seconds, milliseconds or a date string) into milliseconds. */
export function expiryMs(v) {
  if (typeof v === 'number' && Number.isFinite(v)) return v < 1e11 ? v * 1000 : v;
  if (typeof v === 'string') { const n = Number(v); if (Number.isFinite(n)) return expiryMs(n); const d = Date.parse(v); if (Number.isFinite(d)) return d; }
  return Date.now() + 50 * 60_000; // unknown: assume a bit under the usual hour
}

/** What kind of message TikTok sent, without any chat text: top-level keys and event types. For the setup panel. */
export function frameShape(data) {
  if (typeof data !== 'string') return 'binary';
  let root;
  try { root = JSON.parse(data.length > MAX_FRAME ? '' : data); } catch { return 'not JSON'; }
  if (!isObj(root)) return typeof root;
  const types = new Set();
  let nodes = 0;
  const walk = (n, d) => {
    if (!isObj(n) || d > 4 || ++nodes > 400 || types.size >= 6) return;
    if (Array.isArray(n)) { for (const x of n) walk(x, d + 1); return; }
    const t = typeOf(n, EVENT_KEYS);
    if (t) types.add(t.replace(/[^A-Za-z0-9_.:-]/g, '').slice(0, 40));
    for (const k of Object.keys(n)) if (isObj(n[k])) walk(n[k], d + 1);
  };
  walk(root, 0);
  const keys = Object.keys(root).slice(0, 5).map((k) => k.replace(/[^A-Za-z0-9_]/g, '').slice(0, 20)).join(',');
  return `{${keys}} ${[...types].join(' ')}`.trim();
}

class StopError extends Error {}

/** Ask our server for a fresh pass. Throws StopError when retrying won't help (plan off, link replaced, ...). */
async function getPass(token, fetchImpl) {
  const res = await fetchImpl('/api/tiktok-token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ t: token }),
    credentials: 'omit',
    cache: 'no-store',
  });
  let body = null;
  try { body = await res.json(); } catch { body = null; }
  if (!res.ok) {
    const why = body && typeof body.error === 'string' ? body.error.slice(0, 160) : `the server said ${res.status}`;
    if ([400, 401, 402, 403, 404].includes(res.status)) throw new StopError(why);
    throw new Error(why);
  }
  const ok = body && typeof body.jwt === 'string' && body.jwt.length < 4_000 && typeof body.uniqueId === 'string' && typeof body.wsUrl === 'string';
  if (!ok) throw new Error('the server sent an unexpected answer');
  let url;
  try { url = new URL(body.wsUrl); } catch { throw new Error('bad connection address'); }
  if (url.protocol !== 'wss:') throw new Error('bad connection address'); // only ever an encrypted socket
  return { jwt: body.jwt, uniqueId: body.uniqueId, wsUrl: body.wsUrl, expires: expiryMs(body.expiresAt) };
}

/**
 * Connects to the streamer's TikTok LIVE chat. Calls onComment({ user, text, ts }), onEvent({ kind, user, gift?, ts })
 * for follows, shares and gifts, and onStatus(...).
 * Reconnects with a growing wait and gets a fresh pass shortly before the old one runs out. Returns { close() }.
 */
export function connectTikTok({ token, onComment = () => {}, onEvent = () => {}, onStatus = () => {}, onFrame = () => {}, WebSocketImpl, fetchImpl } = {}) {
  const WS = WebSocketImpl || globalThis.WebSocket;
  const doFetch = fetchImpl || ((...a) => globalThis.fetch(...a));
  let ws = null, pass = null, closed = false, retry = 0, timer = null, refreshTimer = null, status = '';
  const say = (s) => { if (s !== status) { status = s; onStatus(s); } };

  // fixedMs: wait exactly this long (e.g. while the streamer isn't live yet); otherwise wait longer each time
  function schedule(why, fixedMs = 0) {
    if (closed) return;
    clearTimeout(timer);
    const wait = fixedMs || Math.min(60_000, 2_000 * 2 ** retry) + Math.random() * 1_000;
    if (!fixedMs) retry = Math.min(retry + 1, 6);
    say(why ? (fixedMs ? why : `error: ${why}`) : 'offline');
    timer = setTimeout(open, wait);
  }

  // get the next pass a couple of minutes before this one runs out, so a reconnect never waits on it
  function planRefresh() {
    clearTimeout(refreshTimer);
    if (!pass) return;
    const inMs = Math.max(30_000, pass.expires - Date.now() - 120_000);
    refreshTimer = setTimeout(async () => {
      if (closed) return;
      try { pass = await getPass(token, doFetch); planRefresh(); } catch { pass = null; /* fetched again on reconnect */ }
    }, Math.min(inMs, 2 ** 31 - 1));
  }

  async function open() {
    if (closed) return;
    say('connecting');
    try {
      if (!pass || pass.expires - Date.now() < 60_000) { pass = await getPass(token, doFetch); planRefresh(); }
    } catch (e) {
      if (e instanceof StopError) { say(`error: ${e.message}`); closed = true; return; }
      schedule('could not reach TikTok, trying again');
      return;
    }
    if (closed) return;
    const url = `${pass.wsUrl}${pass.wsUrl.includes('?') ? '&' : '?'}uniqueId=${encodeURIComponent(pass.uniqueId)}&jwtKey=${encodeURIComponent(pass.jwt)}`;
    let me;
    try { me = new WS(url); } catch { schedule(); return; }
    ws = me;
    me.binaryType = 'arraybuffer';
    let heard = false;
    me.onopen = () => say('connected, waiting for TikTok to send your LIVE…');
    me.onmessage = (ev) => {
      if (!heard) { heard = true; retry = 0; say('live'); } // TikTok is sending: the LIVE is really on
      try { onFrame(frameShape(ev.data)); } catch { /* only for the setup panel */ }
      if (typeof ev.data !== 'string') return; // binary messages are ignored
      for (const c of parseTikTokFrame(ev.data)) onComment({ ...c, ts: Date.now() });
      for (const e of parseTikTokEvents(ev.data)) onEvent({ ...e, ts: Date.now() });
    };
    me.onclose = (ev) => {
      if (ws !== me) return;
      ws = null;
      const code = ev ? ev.code : 0;
      const reason = ev && typeof ev.reason === 'string' ? ev.reason.slice(0, 120) : '';
      // Euler's close codes (from its official WebSocket SDK)
      if (code === 4404 || code === 4005 || code === 4006 || code === 4557) {
        // not live yet, the LIVE just ended, or TikTok went quiet: keep checking, so it connects as soon as you go live
        schedule(`waiting for @${pass?.uniqueId || 'you'} to go LIVE (checking every 15 seconds)`, 15_000);
        return;
      }
      if (code === 1008 || code === 4401) pass = null; // the pass was refused: get a new one first
      if (code === 4401) { schedule('Euler refused the pass, getting a new one'); return; }
      if (code === 4403) { schedule('your Euler Stream plan does not allow this connection (check your Euler account)', 60_000); return; }
      if (code === 4400) { schedule('Euler says the TikTok username is not right: check it in the dashboard', 60_000); return; }
      if (code === 4429) { schedule('too many TikTok connections at once: close any other overlay windows', 30_000); return; }
      if (code >= 4000 && /jwt|auth|token|expired/i.test(reason)) pass = null;
      schedule(code >= 4000 && reason ? reason : '');
    };
    me.onerror = () => { /* onclose follows and handles it */ };
  }

  open();
  return {
    close() {
      closed = true;
      clearTimeout(timer);
      clearTimeout(refreshTimer);
      if (ws) { const w = ws; ws = null; try { w.close(); } catch { /* ignore */ } }
    },
  };
}

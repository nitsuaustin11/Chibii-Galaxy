// Reads a Twitch channel's chat without logging in (Twitch allows anonymous read-only chat).
// It never sends anything into the chat: it only joins and listens.

export const TWITCH_URL = 'wss://irc-ws.chat.twitch.tv:443';

// Twitch escapes some characters inside tag values
const unescapeTag = (v) => v.replace(/\\(.)/g, (_, c) => ({ s: ' ', ':': ';', '\\': '\\', r: '\r', n: '\n' }[c] ?? c)).replace(/\\$/, '');

/** Splits one IRC line into { tags, prefix, command, params, trailing }. Returns null for junk. */
export function parseIrcLine(line) {
  let rest = String(line ?? '').replace(/[\r\n]+$/, '');
  if (!rest || rest.length > 10_000) return null;
  const tags = {};
  if (rest[0] === '@') {
    const sp = rest.indexOf(' ');
    if (sp < 0) return null;
    for (const kv of rest.slice(1, sp).split(';')) {
      const eq = kv.indexOf('=');
      if (eq < 0) tags[kv] = '';
      else tags[kv.slice(0, eq)] = unescapeTag(kv.slice(eq + 1));
    }
    rest = rest.slice(sp + 1).trimStart();
  }
  let prefix = '';
  if (rest[0] === ':') {
    const sp = rest.indexOf(' ');
    if (sp < 0) return null;
    prefix = rest.slice(1, sp);
    rest = rest.slice(sp + 1).trimStart();
  }
  let trailing = null;
  const ti = rest.indexOf(' :');
  if (ti >= 0) { trailing = rest.slice(ti + 2); rest = rest.slice(0, ti); }
  const parts = rest.split(' ').filter(Boolean);
  const command = (parts.shift() || '').toUpperCase();
  if (!command) return null;
  return { tags, prefix, command, params: parts, trailing };
}

/** A chat message from one IRC line, as { user: {id, name}, text }, or null if the line is not a chat message. */
export function parseTwitchChat(line) {
  const m = parseIrcLine(line);
  if (!m || m.command !== 'PRIVMSG' || m.trailing === null) return null;
  let text = m.trailing;
  const action = text.match(/^\u0001ACTION (.*)\u0001?$/); // "/me waves" messages
  if (action) text = action[1];
  text = text.replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
  const login = m.prefix.split('!')[0] || '';
  const name = (m.tags['display-name'] || login).trim();
  const id = m.tags['user-id'] || login;
  if (!text || !name || !id) return null;
  return { user: { id: `tw:${id}`, name }, text };
}

const SUB_IDS = new Set(['sub', 'resub', 'subgift', 'submysterygift', 'primepaidupgrade', 'giftpaidupgrade']);

/** A sub or raid from one IRC line, as { kind: 'sub'|'raid', user: {id, name} }, or null. */
export function parseTwitchEvent(line) {
  const m = parseIrcLine(line);
  if (!m || m.command !== 'USERNOTICE') return null;
  const id = m.tags['msg-id'] || '';
  const kind = SUB_IDS.has(id) ? 'sub' : id === 'raid' ? 'raid' : '';
  if (!kind) return null;
  const name = (kind === 'raid' ? m.tags['msg-param-displayName'] || m.tags['display-name'] : m.tags['display-name'] || m.tags.login || '').trim();
  const uid = m.tags['user-id'] || m.tags.login || name;
  if (!name || !uid) return null;
  return { kind, user: { id: `tw:${uid}`, name } };
}

/**
 * Connects to a channel's chat. Calls onComment({ user, text, ts }) for each message and onStatus(...) on changes.
 * Reconnects by itself with a growing wait. Returns { close() }.
 */
export function connectTwitch(channel, { onComment = () => {}, onEvent = () => {}, onStatus = () => {}, WebSocketImpl } = {}) {
  const WS = WebSocketImpl || globalThis.WebSocket;
  const chan = String(channel ?? '').trim().replace(/^[@#]/, '').toLowerCase();
  if (!/^[a-z0-9_]{3,25}$/.test(chan)) {
    onStatus('error: add your Twitch username in the dashboard');
    return { close() {} };
  }
  let ws = null, closed = false, retry = 0, timer = null, watchdog = null, status = '';
  const say = (s) => { if (s !== status) { status = s; onStatus(s); } };

  function schedule() {
    if (closed) return;
    clearTimeout(timer);
    const wait = Math.min(60_000, 1_000 * 2 ** retry) + Math.random() * 1_000;
    retry = Math.min(retry + 1, 6);
    say('offline');
    timer = setTimeout(open, wait);
  }

  // if Twitch says nothing for 6 minutes (it PINGs about every 5), the line is dead: reconnect
  function feed() {
    clearTimeout(watchdog);
    watchdog = setTimeout(() => { try { ws && ws.close(); } catch { /* already closed */ } }, 360_000);
  }

  function open() {
    if (closed) return;
    say('connecting');
    try { ws = new WS(TWITCH_URL); } catch { schedule(); return; }
    const me = ws;
    me.onopen = () => {
      me.send('CAP REQ :twitch.tv/tags twitch.tv/commands'); // commands: USERNOTICE (subs, raids)
      me.send('PASS SCHMOOPIIE');
      me.send(`NICK justinfan${10000 + Math.floor(Math.random() * 80000)}`);
      me.send(`JOIN #${chan}`);
      feed();
    };
    me.onmessage = (ev) => {
      if (typeof ev.data !== 'string') return; // Twitch only sends text
      feed();
      for (const line of ev.data.split('\r\n')) {
        if (!line) continue;
        if (line.startsWith('PING')) { me.send(line.replace(/^PING/, 'PONG')); continue; }
        const chat = parseTwitchChat(line);
        if (chat) { onComment({ ...chat, ts: Date.now() }); continue; }
        const party = parseTwitchEvent(line);
        if (party) { onEvent({ ...party, ts: Date.now() }); continue; }
        const m = parseIrcLine(line);
        if (!m) continue;
        if (m.command === '366' || m.command === 'ROOMSTATE') { retry = 0; say('live'); } // joined the channel
        else if (m.command === 'RECONNECT') { try { me.close(); } catch { /* ignore */ } }
        else if (m.command === 'NOTICE' && /improperly formatted auth|login authentication failed/i.test(m.trailing || '')) say('error: Twitch refused the connection');
      }
    };
    me.onclose = () => {
      clearTimeout(watchdog);
      if (ws === me) { ws = null; schedule(); }
    };
    me.onerror = () => { /* onclose follows and handles it */ };
  }

  open();
  return {
    close() {
      closed = true;
      clearTimeout(timer);
      clearTimeout(watchdog);
      if (ws) { const w = ws; ws = null; try { w.close(); } catch { /* ignore */ } }
    },
  };
}

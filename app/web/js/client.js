// Live connection to the local server. Every window uses this; it reconnects on its own.
const listeners = { state: new Set(), fx: new Set(), status: new Set(), conn: new Set(), bunny: new Set(), bunnyStatus: new Set() };
let ws = null;
let nextId = 1;
const pending = new Map();
export let state = null;
export let status = null;
export let connected = false;

function connect() {
  ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
  ws.onopen = () => { connected = true; listeners.conn.forEach((f) => f(true)); };
  ws.onclose = () => {
    connected = false;
    listeners.conn.forEach((f) => f(false));
    setTimeout(connect, 1500);
  };
  ws.onmessage = (e) => {
    const msg = JSON.parse(e.data);
    if (msg.t === 'state') { state = msg.state; listeners.state.forEach((f) => f(state)); }
    else if (msg.t === 'status') { status = msg.status; listeners.status.forEach((f) => f(status)); }
    else if (msg.t === 'fx') msg.items.forEach((it) => listeners.fx.forEach((f) => f(it)));
    else if (msg.t === 'bunny') listeners.bunny.forEach((f) => f(msg.say));
    else if (msg.t === 'bunnyStatus') listeners.bunnyStatus.forEach((f) => f(msg.status));
    else if (msg.t === 'ack' && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.ok ? resolve() : reject(new Error(msg.error));
    }
  };
}
connect();

export const on = (kind, fn) => {
  listeners[kind].add(fn);
  if (kind === 'state' && state) fn(state);
  if (kind === 'status' && status) fn(status);
  return () => listeners[kind].delete(fn);
};

/** Send a control op (control panel only). Resolves when the server has done it. */
export function op(name, payload = {}) {
  return new Promise((resolve, reject) => {
    if (!ws || ws.readyState !== 1) return reject(new Error('Server not connected'));
    const id = nextId++;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ op: name, id, key: localStorage.getItem('cg-control-key') || undefined, ...payload }));
  });
}

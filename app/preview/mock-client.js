// Stand-in for web/js/client.js: runs the real GameEngine in the browser with pretend viewers,
// so the windows can be previewed without the server, TikTok or Firebase.
import { GameEngine } from '../server/engine/game.js';
import { centralStage } from '../server/engine/math.js';
import { BUNNY, TIPS, chatOk, builtinReply, fill, pick } from '../server/bunny-lines.js';

class MemStore {
  constructor() { this.v = {}; this.meta = null; }
  async loadStreamer() { return this.meta; }
  async loadViewer(_s, id) { return this.v[id] ? structuredClone(this.v[id]) : null; }
  async topViewers() { return []; }
  async save(_s, ps, meta) { ps.forEach((p) => { this.v[p.id] = structuredClone(p); }); if (meta) this.meta = meta; }
  async wipe() {}
  get label() { return 'preview (in memory)'; }
}

const listeners = { state: new Set(), fx: new Set(), status: new Set(), conn: new Set(), bunny: new Set(), bunnyStatus: new Set() };
export let state = null;
export let status = { state: 'connected', message: 'Preview with pretend viewers' };
export let connected = true;

const engine = new GameEngine({ store: new MemStore() });
let dirty = true;
engine.on('changed', () => { dirty = true; });
engine.on('feed', () => { dirty = true; });
engine.on('fx', (f) => listeners.fx.forEach((fn) => fn(f)));
await engine.open('preview');
// lots of sprites already, and the first villain a little hurt, so a K.O. comes quickly
engine.community.totalSprites = 22_000;
engine.community.villainDamage = 600; // Grumble starts a little hurt
setInterval(() => {
  if (!dirty) return;
  dirty = false;
  state = engine.publicState();
  listeners.state.forEach((f) => f(state));
}, 200);
setInterval(() => { dirty = true; }, 2000);

// Pip in the preview: the free built-in replies only (the real server can also use a local AI or Claude)
const waiting = new Map(), answered = new Map();
let lastSaid = 0;
engine.on('chat', (c) => { if (chatOk(c.text)) waiting.set(c.user.id, c); });
const pipCtx = (user) => {
  const st = centralStage(engine.community.villainDamage);
  return { name: String(user?.nickname || 'friend').slice(0, 16), lv: user?.lv || 1, villain: st.name, hp: Math.max(0, Math.ceil(st.nextAt - engine.community.villainDamage)).toLocaleString('en-US'), hpMax: st.hp.toLocaleString('en-US') };
};
setInterval(() => {
  const now = Date.now();
  for (const [id, m] of waiting) if (now - m.ts > BUNNY.freshMs) waiting.delete(id);
  const all = [...waiting.values()];
  const m = pick(all.filter((x) => !answered.has(x.user.id)).length ? all.filter((x) => !answered.has(x.user.id)) : all);
  let say = null;
  if (m) {
    waiting.delete(m.user.id);
    answered.set(m.user.id, now);
    say = { text: builtinReply(m.text, pipCtx(m.user)), to: m.user, q: m.text.slice(0, 70), brain: 'builtin' };
  } else if (now - lastSaid > BUNNY.idleAfterMs) say = { text: fill(pick(TIPS), pipCtx(null)), to: null, q: '', brain: 'builtin' };
  if (!say) return;
  lastSaid = now;
  listeners.bunny.forEach((f) => f(say));
}, BUNNY.everyMs);

export const on = (kind, fn) => {
  listeners[kind].add(fn);
  if (kind === 'state' && state) fn(state);
  if (kind === 'status') fn(status);
  return () => listeners[kind].delete(fn);
};

const NAMES = ['mochi_moo', 'pudding.pop', 'sunnybun', 'leafy_lu', 'tofu_tummy', 'peachy_paws', 'bao_bean', 'kiwi_kit', 'dango_daisy', 'cocoa_cub', 'marshy', 'yuzu_yay'];
const rand = (a) => a[Math.floor(Math.random() * a.length)];
// the pretend crowd grows by one viewer every 2 seconds, up to 110, so the island can be seen growing
const POOL = NAMES.slice(0, 6);
const EXTRA = ['boba', 'nori', 'sesame', 'momo', 'pocky', 'taiyaki', 'mango', 'latte', 'kinako', 'puff', 'sprinkle', 'honey'];
setInterval(() => {
  if (POOL.length >= 110) return;
  const i = POOL.length;
  POOL.push(i < NAMES.length ? NAMES[i] : `${EXTRA[i % EXTRA.length]}_${i}`);
}, 2000);
export function sim({ user, ...ev }) {
  // newest viewers show up more often, so each one gets a first like (and a welcome card) soon after joining
  const name = user || (Math.random() < 0.25 ? POOL[POOL.length - 1 - Math.floor(Math.random() * 3)] : rand(POOL));
  return engine.handle({ ...ev, user: { id: `sim_${name}`, handle: name, nickname: name, avatar: '' }, ts: Date.now(), source: 'preview' });
}
export function randomEvent() {
  const r = Math.random();
  const ev = r < 0.78 ? { type: 'like', count: 1 + Math.floor(Math.random() * 15) }
    : r < 0.9 ? { type: 'comment', text: rand(['so cute!!', 'hiii chibi', 'go go go', 'love this stream', 'hi pip!', 'how do I play?', 'what level am i', 'who is the villain?', '#profile', '#usemulti 1', '#useidle 1']) }
    : r < 0.95 ? { type: 'share' } : r < 0.98 ? { type: 'follow' } : { type: 'gift', diamonds: rand([1, 1, 5, 99]), giftName: rand(['Rose', 'Finger Heart', 'Doughnut']) };
  return sim(ev);
}
export const op = async () => {};

/** Sprites still needed to beat the villain on the field now. */
export const villainHpLeft = () => { const st = engine.publicState().community.stage; return Math.max(1, Math.ceil(st.nextAt - st.at - st.progress * (st.nextAt - st.at))); };

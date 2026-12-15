// Chibi Galaxy server (runs on your computer: app/mac/launch.sh starts it on a Mac).
// - Serves every mini window as its own page (/w/<name>) plus the studio layout and control panel.
// - Runs the game engine and pushes live state to all open windows over a WebSocket.
// - Connects to a TikTok LIVE through a swappable EventSource.
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocketServer } from 'ws';
import { createStore } from './store/index.js';
import { GameEngine } from './engine/game.js';
import { TikTokConnectorSource } from './sources/TikTokConnectorSource.js';
import { ACHIEVEMENTS } from './engine/achievements.js';
import { GAME } from './config/game.js';
import { Bunny } from './bunny.js';

const APP_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WEB_DIR = path.join(APP_DIR, 'web');
const ASSET_DIR = path.join(WEB_DIR, 'assets');
if (fs.existsSync(path.join(APP_DIR, '.env'))) process.loadEnvFile(path.join(APP_DIR, '.env'));

const PORT = Number(process.env.PORT || 4747);
const HOST = process.env.HOST || '127.0.0.1'; // local only unless HOST says otherwise (hosted: 0.0.0.0)
const TEST_STREAMER = 'test-lab';
// When set (always, when hosted), every control action needs this password. The panes only watch, so they don't.
const CONTROL_PASSWORD = process.env.CONTROL_PASSWORD || '';
const passwordOk = (given) => {
  if (!CONTROL_PASSWORD) return true;
  const a = Buffer.from(String(given || '')), b = Buffer.from(CONTROL_PASSWORD);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};
// while a LIVE is wanted but not connected, try again every 30s for 10 minutes, then every 2 minutes
const retryDelay = (n) => (n < 20 ? 30_000 : 120_000);

const { store, warning } = await createStore({ appDir: APP_DIR });
if (warning) console.warn('[store]', warning);
console.log('[store] saving to', store.label);

const engine = new GameEngine({ store, saveEveryMs: store.label.startsWith('Firestore') ? GAME.saveEveryMsFirestore : GAME.saveEveryMs });
const source = new TikTokConnectorSource({ apiKey: process.env.EULER_API_KEY });
let sourceStatus = { state: 'idle', message: 'Not connected', source: source.name };
const setStatus = (s) => {
  sourceStatus = { source: source.name, ...s };
  broadcast({ t: 'status', status: statusPayload() });
};
source.on('status', (s) => {
  setStatus(s);
  // the LIVE ended or dropped: keep trying, so it reconnects by itself next time you go live
  if (want && (s.state === 'offline' || (s.state === 'error' && !connecting))) scheduleRetry();
});
source.on('event', (ev) => engine.handle(ev));

// Pip, the helper bunny that answers the chat (its own pane: /w/bunny)
const bunny = new Bunny({ engine, dataDir: path.join(APP_DIR, 'data') });

// ---------- staying connected ----------
// Press Connect once: the server remembers the LIVE you want (also across restarts and updates) and keeps
// trying every 30 seconds until it's connected, so it doesn't matter whether you go live first or connect first.
let want = null; // the TikTok username we want to be connected to
let connecting = false, retryTimer = null, attempts = 0;
const APP_DOC = '_app'; // a small record in the save store: { autoConnect: username|null }
const remember = (streamer) => store.save(APP_DOC, [], { autoConnect: streamer || null }).catch((e) => console.error('[store]', e.message));
function scheduleRetry() {
  clearTimeout(retryTimer);
  if (want) retryTimer = setTimeout(tryConnect, retryDelay(attempts));
}
async function tryConnect() {
  clearTimeout(retryTimer);
  if (!want || connecting || (source.conn && sourceStatus.state === 'connected')) return;
  connecting = true;
  const streamer = want;
  try {
    if (engine.streamer !== streamer) await engine.open(streamer);
    await source.start({ streamer });
    attempts = 0;
  } catch (e) {
    attempts++;
    const every = retryDelay(attempts) / 1000;
    if (want === streamer) setStatus({ state: 'waiting', message: `${String(e.message).split('\n')[0]}. Trying again every ${every >= 60 ? `${every / 60} minutes` : `${every} seconds`}…` });
    scheduleRetry();
  } finally {
    connecting = false;
  }
}

const saved = await store.loadStreamer(APP_DOC).catch(() => null);
want = saved?.autoConnect || null;
await engine.open(want || process.env.DEFAULT_STREAMER || TEST_STREAMER);

// ---------- HTTP ----------
const app = express();
app.disable('x-powered-by');
app.use(express.json());
app.use(express.static(WEB_DIR, { extensions: ['html'] }));
// three.js (the 3D library), served from node_modules so the game works offline on stream day
app.use('/vendor/three', express.static(path.join(APP_DIR, 'node_modules/three/build'), { maxAge: '1h' }));
app.get('/w/:name', (_req, res) => res.sendFile(path.join(WEB_DIR, 'window.html')));
app.get('/api/health', (_req, res) => res.json({ ok: true }));

// List of asset files that exist, so windows can swap placeholders for austin's art.
app.get('/api/assets', (_req, res) => {
  const files = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full);
      else if (/\.(png|webp|gif|jpe?g|svg|woff2?|ttf|otf|mp3|ogg|wav)$/i.test(e.name)) files.push(path.relative(ASSET_DIR, full).split(path.sep).join('/'));
    }
  };
  if (fs.existsSync(ASSET_DIR)) walk(ASSET_DIR);
  res.set('Cache-Control', 'no-store').json({ files });
});
app.get('/api/config', (_req, res) => res.json({ game: GAME, achievements: ACHIEVEMENTS.map(({ id, name }) => ({ id, name })) }));

const server = http.createServer(app);

// ---------- WebSocket hub ----------
const wss = new WebSocketServer({ server, path: '/ws' });
const send = (ws, msg) => ws.readyState === 1 && ws.send(JSON.stringify(msg));
const broadcast = (msg) => {
  const data = JSON.stringify(msg);
  for (const ws of wss.clients) if (ws.readyState === 1) ws.send(data);
};
const statusPayload = () => ({ ...sourceStatus, streamer: engine.streamer, store: store.label, storeWarning: warning, testStreamer: TEST_STREAMER, defaultStreamer: want || process.env.DEFAULT_STREAMER || '', want, needsPassword: !!CONTROL_PASSWORD });

// state: at most 5 updates a second; fx: batched every 80ms
let stateDirty = true;
engine.on('changed', () => { stateDirty = true; });
engine.on('feed', () => { stateDirty = true; });
setInterval(() => {
  if (!stateDirty || !wss.clients.size) return;
  stateDirty = false;
  broadcast({ t: 'state', state: engine.publicState() });
}, 200);
let fxQueue = [];
engine.on('fx', (f) => fxQueue.push(f));
setInterval(() => {
  if (!fxQueue.length) return;
  broadcast({ t: 'fx', items: fxQueue });
  fxQueue = [];
}, 80);
bunny.on('say', (say) => broadcast({ t: 'bunny', say }));
bunny.on('status', () => broadcast({ t: 'bunnyStatus', status: bunny.publicStatus() }));
bunny.start();
// keep rates (likes/min, sprites/sec) decaying on screen even when nothing happens
setInterval(() => { stateDirty = true; }, 1000); // one new rate slice per second

const cleanName = (s) => String(s || '').trim().replace(/^@/, '').replace(/^https?:\/\/(www\.)?tiktok\.com\/@/, '').split(/[/?#]/)[0];

async function handleOp(ws, msg) {
  switch (msg.op) {
    case 'connect': {
      const streamer = cleanName(msg.streamer);
      if (!streamer) throw new Error('Enter a TikTok username');
      want = streamer;
      attempts = 0;
      remember(streamer);
      await source.stop();
      if (engine.streamer !== streamer) await engine.open(streamer);
      broadcast({ t: 'status', status: statusPayload() });
      await tryConnect(); // not live yet? it keeps trying every 30 seconds
      return;
    }
    case 'disconnect':
      want = null;
      clearTimeout(retryTimer);
      remember(null);
      await source.stop();
      return;
    case 'open': {
      // switch save file without connecting (test the windows with the simulator)
      want = null;
      clearTimeout(retryTimer);
      remember(null);
      await source.stop();
      await engine.open(cleanName(msg.streamer) || TEST_STREAMER);
      broadcast({ t: 'status', status: statusPayload() });
      return;
    }
    case 'sim': {
      const e = msg.event || {};
      const name = cleanName(typeof e.user === 'object' ? e.user?.nickname || e.user?.handle : e.user) || 'sim_viewer';
      await engine.handle({
        type: e.type,
        user: { id: `sim_${name.toLowerCase()}`, handle: name, nickname: name, avatar: '' },
        count: Number(e.count) || 1,
        text: e.text || '',
        diamonds: Number(e.diamonds) || 0,
        giftName: e.giftName || 'Rose',
        ts: Date.now(),
        source: 'simulator',
      });
      return;
    }
    case 'wipe': {
      // only the test save can be wiped from the panel, so a real streamer's data is safe
      if (engine.streamer !== TEST_STREAMER) throw new Error(`Only the ${TEST_STREAMER} save can be wiped from here`);
      await engine.close();
      await store.wipe(TEST_STREAMER);
      await engine.open(TEST_STREAMER);
      return;
    }
    case 'save':
      await engine.flush();
      return;
    case 'bunny':
      // the bunny's brain and on/off; a Claude key typed here is saved on this computer only
      await bunny.configure(msg);
      return;
    case 'bunnySay':
      // control page test: Pip answers a pretend viewer right away
      bunny.hear({ user: { id: 'sim_pip_test', nickname: 'tester', handle: 'tester', lv: 1 }, text: String(msg.text || 'hi Pip!'), ts: Date.now() });
      bunny.answered.delete('sim_pip_test');
      await bunny.tick();
      return;
    default:
      throw new Error(`Unknown op ${msg.op}`);
  }
}

wss.on('connection', (ws) => {
  send(ws, { t: 'status', status: statusPayload() });
  send(ws, { t: 'state', state: engine.publicState() });
  send(ws, { t: 'bunnyStatus', status: bunny.publicStatus() });
  ws.on('message', async (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    try {
      if (!passwordOk(msg.key)) throw new Error('Control password needed (or wrong)');
      await handleOp(ws, msg);
      send(ws, { t: 'ack', id: msg.id, ok: true });
    } catch (e) {
      send(ws, { t: 'ack', id: msg.id, ok: false, error: e.message });
    }
    stateDirty = true;
  });
});

server.listen(PORT, HOST, () => {
  console.log(`\n  Chibi Galaxy running${CONTROL_PASSWORD ? ' (control password on)' : ''}`);
  if (want) { console.log(`  Reconnecting to @${want} (remembered from last time)`); tryConnect(); }
  console.log(`  Control panel:  http://localhost:${PORT}/control`);
  console.log(`  Studio layout:  http://localhost:${PORT}/studio`);
  console.log(`  All windows:    http://localhost:${PORT}/\n`);
});

const shutdown = async () => {
  console.log('\nSaving...');
  bunny.stop();
  await source.stop().catch(() => {});
  await engine.close().catch((e) => console.error(e));
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
process.on('SIGHUP', shutdown); // the Terminal window was closed: save first

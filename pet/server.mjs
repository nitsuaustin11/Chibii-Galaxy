// A tiny local server for the pet: serves public/ and answers POST /api/brain with Claude Haiku.
// The Claude key lives only here (in the ANTHROPIC_API_KEY environment variable or a .env file next to this one),
// never in the page. With no key the page still works, using its offline keyword brain.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Anthropic from '@anthropic-ai/sdk';
import { createDecartClient } from '@decartai/sdk';
import { build } from 'esbuild';

const here = path.dirname(fileURLToPath(import.meta.url));
if (fs.existsSync(path.join(here, '.env'))) process.loadEnvFile(path.join(here, '.env'));
const PORT = Number(process.env.PORT) || 8899;
const MODEL = (process.env.CLAUDE_MODEL || '').trim() || 'claude-haiku-5-5';
const PUBLIC = path.join(here, 'public');

// ---------------------------------------------------------------- dream mode (live AI restyle of the scene)
// The page streams its own drawing to a realtime video model, which sends back a restyled video. Two providers:
//   - fal.ai (FAL_KEY): Decart's Lucy 2.6 or 2.5 hosted by fal, about $0.02 a second
//   - Decart directly (DECART_API_KEY): Lucy Restyle 2, about $0.01 a second
// If both keys are set, Decart is used (cheaper). The key stays here: the page gets a short-lived ticket per session.
// Guard rails, so a forgotten tab can't run up a bill:
//   - the page stops a session after DREAM_MINUTES (default 2, at most 10) and whenever the tab is hidden
//   - this server hands out at most DREAM_SESSIONS tickets (default 10) per start; restart to reset
const DREAM_MINUTES = Math.min(10, Math.max(0.5, Number(process.env.DREAM_MINUTES) || 2));
const DREAM_SESSIONS = Math.min(50, Math.max(1, Number(process.env.DREAM_SESSIONS) || 10));
const EDEN_APP = 'vast/eden-live-5b-video';
const EDEN_14B = 'vast/eden-live-14b-video'; // sharper, slower, $0.01 a second
// the "game" versions: no video goes in; the model runs one of its own little games (there's a cat and a puppy
// one) from a description and an opening picture, steered by forward/left/jump-style commands
const EDEN_GAME = 'vast/eden-live-5b-game', EDEN_GAME_14B = 'vast/eden-live-14b-game';
const EDEN_APPS = [EDEN_APP, EDEN_14B, EDEN_GAME, EDEN_GAME_14B];
// the page picks one; nothing else is reachable with the key. Eden Live is cheapest (about $0.0035 a second)
// the game versions are left out of the list (austin, 2026-12-18: they can't run our own game); add them back to try
const FAL_APPS = [EDEN_APP, EDEN_14B, 'decart/lucy-2-6/realtime', 'decart/lucy-2-5/realtime'];
const RATES = { [EDEN_APP]: 0.0035, [EDEN_14B]: 0.01, [EDEN_GAME]: 0.0035, [EDEN_GAME_14B]: 0.01 };
const FAL_APP = FAL_APPS[0];
const PROVIDER = process.env.DECART_API_KEY ? 'decart' : process.env.FAL_KEY ? 'fal' : null;
const RATE = { decart: 0.01, fal: 0.02 };
let dreamTokens = 0;

// ---------------------------------------------------------------- Xmax (a second live video service, optional)
// XMAX_API_KEY in pet/.env. The page never sees it: for each session this server asks Xmax for a temporary key that
// only allows one session, expires soon after the chosen length, and carries a points cap, so a session can't run
// up more than it was meant to. Billing is per second from the moment it connects: X2.2 1 point a second,
// X2.2 Flash half. XMAX_RATE is the dollar price of one point (about $0.0017 at their published $6 an hour).
const XMAX_KEY = process.env.XMAX_API_KEY || '';
const XMAX_BASES = { global: 'https://api.xmax.cloud/open/api/v1', china: 'https://cloud.xmax.22duck.cn/open/api/v1' };
let xmaxRegion = process.env.XMAX_REGION === 'china' ? 'china' : 'global';
const XMAX_RATE = Number(process.env.XMAX_RATE) || 0.0017;
const XMAX_POINTS = { 'x2.2': 1, 'x2.2-flash': 0.5 };
let xmaxLast = null; // the last temporary key handed out, so it can be switched off when the session ends
async function xmaxCall(method, pathPart, body, region = xmaxRegion) {
  const r = await fetch(XMAX_BASES[region] + pathPart, {
    method,
    headers: { 'X-Api-Key': XMAX_KEY, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(12000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.success === false) { const e = new Error(j.message || `Xmax said ${r.status}`); e.code = j.code; e.status = r.status; throw e; }
  return j.data;
}
async function xmaxTempKey(model, seconds) {
  const rate = XMAX_POINTS[model] || 1;
  const body = { expireSeconds: Math.round(seconds + 240), pointsLimit: Math.ceil((seconds + 60) * rate), temporaryApiKeySessionLimit: 1 };
  try {
    return { data: await xmaxCall('POST', '/temporary-api-key', body), region: xmaxRegion };
  } catch (err) {
    // a key made on the other region's site is refused here: try the other region once, and stay there if it works
    const other = xmaxRegion === 'global' ? 'china' : 'global';
    const data = await xmaxCall('POST', '/temporary-api-key', body, other).catch(() => { throw err; });
    xmaxRegion = other;
    return { data, region: other };
  }
}
// The starting picture: your character art and the room's layout, redrawn once by an image model (FLUX.2 klein 4B
// on fal, $0.01 a megapixel, so about 1¢ a picture). Dream mode then holds the video to that picture.
const PICTURE_APP = 'fal-ai/flux-2/klein/4b/edit';
const DREAM_PICTURES = Math.min(50, Math.max(1, Number(process.env.DREAM_PICTURES) || 10));
let picturesMade = 0;
let decart = null;
let vendor = null; // the SDKs bundled for the browser, built once at start
async function bundleVendor() {
  try {
    const out = await build({ entryPoints: [path.join(here, 'dream', 'sdk-entry.js')], bundle: true, format: 'esm', platform: 'browser', target: 'es2022', minify: true, write: false, logLevel: 'silent' });
    vendor = out.outputFiles[0].contents;
  } catch (err) {
    console.error('dream mode: could not bundle the video SDKs:', err?.message || err);
  }
}
async function dreamToken(scope) {
  if (PROVIDER === 'decart') {
    decart ||= createDecartClient({ apiKey: process.env.DECART_API_KEY });
    const { apiKey } = await decart.tokens.create({ expiresIn: 120 });
    return apiKey;
  }
  // fal: a short-lived token that only opens the Lucy realtime app. First the route fal's own JS and Python clients
  // use (allowed_apps holds the app's short name, like "lucy-2-6"); then the newer realtime route as a backup.
  const alias = scope.split('/')[1] || scope;
  const tries = [
    ['https://rest.fal.ai/tokens/', { allowed_apps: [alias], token_expiration: 120 }],
    ['https://rest.fal.ai/tokens/realtime', { app: scope, allowed_apps: [scope], duration: 120 }],
  ];
  let last = '';
  for (const [url, body] of tries) {
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Key ${process.env.FAL_KEY}` },
      body: JSON.stringify(body),
    });
    const text = await r.text();
    if (r.ok) {
      let data = text;
      try { data = JSON.parse(text); } catch { /* a bare token */ }
      const token = typeof data === 'string' ? data : data.token || data.detail;
      if (token) return token;
    }
    last = `fal said ${r.status}: ${text.replace(/\s+/g, ' ').slice(0, 160)}`;
    console.error(`dream token (${url}): ${last}`);
    if (r.status === 401 || r.status === 403) break; // the key itself was refused: no point trying the other route
  }
  const err = new Error(last || 'fal sent no token');
  err.falReason = last;
  throw err;
}

const ACTIONS = ['come_to_you', 'sit', 'beg', 'play_ball', 'fetch', 'eat', 'sleep', 'hop_on_box', 'spin', 'zoomies', 'look_at_you', 'sniff_around', 'shy_away', 'idle'];
const MOODS = ['happy', 'excited', 'curious', 'sleepy', 'sad', 'shy', 'grumpy', 'calm'];
const EMOTES = ['heart', 'exclaim', 'question', 'zzz', 'note', 'sweat', 'anger', 'none'];
const SCHEMA = {
  type: 'object',
  properties: {
    mood: { type: 'string', enum: MOODS },
    action: { type: 'string', enum: ACTIONS },
    emote: { type: 'string', enum: EMOTES },
    thought: { type: 'string', description: 'What the pet thinks or does, in a few words, like a narrator caption. No speech: it is an animal.' },
  },
  required: ['mood', 'action', 'emote', 'thought'],
  additionalProperties: false,
};
const SYSTEM = `You are the inner mind of a small, chubby, affectionate pet critter (part cat, part bunny) living in a cozy room.
Its owner just said something to it. The pet cannot talk, but it understands tone and simple words the way a clever pet does.
Decide how it feels and what it does next, from these actions:
come_to_you, sit, beg, play_ball (chase and bat the ball), fetch (bring the ball back), eat (from its bowl), sleep (on its cushion),
hop_on_box, spin (a happy trick), zoomies (run around wildly), look_at_you (tilt head, listen), sniff_around, shy_away, idle.
Stay in character: it's playful and loving, a little cheeky, and its needs matter (a hungry pet thinks about food, a tired one about naps).
"thought" is a short narrator caption in lowercase, max 12 words, e.g. "ears up — did you just say ball?"`;

let client = null;
const ai = () => (client ||= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, maxRetries: 1, timeout: 12000 }));

// a gentle limit so a stuck key in a loop can't run up a bill
const hits = [];
function allowed() {
  const now = Date.now();
  while (hits.length && now - hits[0] > 60000) hits.shift();
  if (hits.length >= 30) return false;
  hits.push(now);
  return true;
}

async function think(body) {
  const message = String(body?.message || '').slice(0, 200);
  const pet = JSON.stringify(body?.pet || {}).slice(0, 600);
  const history = (Array.isArray(body?.history) ? body.history : []).slice(-6)
    .map((h) => `owner: ${String(h?.you || '').slice(0, 200)}\npet: ${String(h?.pet || '').slice(0, 120)}`).join('\n');
  const res = await ai().messages.create({
    model: MODEL,
    max_tokens: 1024,
    output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
    system: SYSTEM,
    messages: [{ role: 'user', content: `${history ? `Earlier:\n${history}\n\n` : ''}The pet right now: ${pet}\n\nThe owner says: "${message}"` }],
  });
  if (res.stop_reason === 'refusal') return null;
  const text = res.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  const r = JSON.parse(text);
  if (!ACTIONS.includes(r.action) || !MOODS.includes(r.mood) || !EMOTES.includes(r.emote)) return null;
  return { mood: r.mood, action: r.action, emote: r.emote, thought: String(r.thought || '').slice(0, 120) };
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp' };
const SECURITY = {
  // connect-src is wide for dream mode: Decart picks the streaming server for each session
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; style-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; connect-src 'self' https: wss:; base-uri 'none'; frame-ancestors 'none'; object-src 'none'",
  'X-Content-Type-Options': 'nosniff',
};

// Eden Live speaks fal's WebRTC bridge (wma.fal.run). fal's browser library sends those requests here with the real
// address in a header; this adds the key and passes them on. Locked down: only the bridge's own routes, only for
// Eden Live, and every new session counts against DREAM_SESSIONS.
const PROXY_TARGETS = new Set(['https://wma.fal.run/ice', 'https://wma.fal.run/session', 'https://wma.fal.run/session/heartbeat', ...EDEN_APPS.map((a) => `https://fal.run/${a}/ice`)]);
async function falProxy(req, res) {
  if (!process.env.FAL_KEY) return json(res, 503, { error: 'No FAL_KEY in pet/.env.' });
  if (req.method !== 'POST' && req.method !== 'GET') { res.writeHead(405); return res.end(); }
  const target = String(req.headers['x-fal-target-url'] || '');
  if (!PROXY_TARGETS.has(target.split('?')[0])) return json(res, 403, { error: 'That address is not allowed here.' });
  let raw = '';
  for await (const chunk of req) { raw += chunk; if (raw.length > 200000) { res.writeHead(413); return res.end(); } }
  if (req.method === 'POST' && target.startsWith('https://wma.fal.run/') && !target.endsWith('/heartbeat')) {
    let body = {};
    try { body = JSON.parse(raw || '{}'); } catch { return json(res, 400, { error: 'Bad request.' }); }
    if (!EDEN_APPS.includes(body.app_id)) return json(res, 403, { error: 'That model is not allowed here.' });
    if (target.endsWith('/session')) {
      if (dreamTokens >= DREAM_SESSIONS) return json(res, 429, { error: `That's all ${DREAM_SESSIONS} dream sessions for this run. Restart the server to allow more.` });
      dreamTokens++;
      console.log(`dream: ${body.app_id} session ${dreamTokens}/${DREAM_SESSIONS}`);
    }
  }
  try {
    const r = await fetch(target, {
      method: req.method,
      headers: { Authorization: `Key ${process.env.FAL_KEY}`, ...(raw ? { 'Content-Type': 'application/json' } : {}) },
      body: req.method === 'POST' ? raw : undefined,
    });
    const text = await r.text();
    if (!r.ok) console.error(`dream (${target.replace('https://', '')}): fal said ${r.status}: ${text.replace(/\s+/g, ' ').slice(0, 200)}`);
    res.writeHead(r.status, { 'Content-Type': r.headers.get('content-type') || 'application/json', 'Cache-Control': 'no-store' });
    return res.end(text);
  } catch (err) {
    console.error('dream proxy:', err?.message || err);
    return json(res, 502, { error: `Could not reach fal (${err?.cause?.code || err?.message || 'network error'}).` });
  }
}

// a data: URL of a picture, or nothing
const pictureData = (v) => (typeof v === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v) ? v : null);
async function makePicture(req, res) {
  if (req.method !== 'POST') { res.writeHead(405); return res.end(); }
  if (!process.env.FAL_KEY) return json(res, 503, { error: 'Starting pictures need FAL_KEY in pet/.env.' });
  if (picturesMade >= DREAM_PICTURES) return json(res, 429, { error: `That's all ${DREAM_PICTURES} starting pictures for this run. Restart the server to allow more.` });
  let raw = '';
  for await (const chunk of req) { raw += chunk; if (raw.length > 4000000) { res.writeHead(413); return res.end(); } }
  let body = {};
  try { body = JSON.parse(raw || '{}'); } catch { return json(res, 400, { error: 'Bad request.' }); }
  const scene = pictureData(body.scene), character = pictureData(body.character);
  const width = Number(body.width), height = Number(body.height);
  if (!scene || !character) return json(res, 400, { error: 'Send the room picture and your character picture.' });
  if (![width, height].every((n) => Number.isInteger(n) && n >= 256 && n <= 1536 && n % 16 === 0)) return json(res, 400, { error: 'Bad picture size.' });
  const style = String(body.style || '').replace(/\s+/g, ' ').slice(0, 400);
  const prompt = 'Image 1 is a rough layout of a scene from a video game. Image 2 is the character design. '
    + 'Redraw image 1 as one finished picture. Keep its exact camera, framing and layout: every object (walls, window, floor, rug, '
    + 'cushion, food bowl, cardboard box, ball) stays in the same place, at the same size. The brightest creature in image 1 is '
    + 'the character from image 2: draw it in exactly that design (same colors, face, ears, body shape and line style) at the same '
    + 'spot, size and pose, sitting and facing the viewer. If the room in image 1 looks dark, that is only a guide: draw it bright and cozy. '
    + `Only one character, no text, no border. Art style: ${style || 'the same art style as image 2'}`;
  picturesMade++;
  console.log(`dream: starting picture ${picturesMade}/${DREAM_PICTURES} (about $${(0.01 * Math.ceil((width * height) / 1e6)).toFixed(2)})`);
  try {
    const r = await fetch(`https://fal.run/${PICTURE_APP}`, {
      method: 'POST',
      headers: { Authorization: `Key ${process.env.FAL_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, image_urls: [scene, character], image_size: { width, height }, seed: 7, output_format: 'jpeg', sync_mode: true }),
      signal: AbortSignal.timeout(90000),
    });
    const text = await r.text();
    if (!r.ok) {
      console.error(`dream picture: fal said ${r.status}: ${text.replace(/\s+/g, ' ').slice(0, 200)}`);
      return json(res, 502, { error: `fal could not make the picture (${r.status}).` });
    }
    let url = JSON.parse(text)?.images?.[0]?.url;
    if (typeof url === 'string' && url.startsWith('https://')) {
      // fal sent a link instead of the picture itself: fetch it here, because the page only shows pictures from this server
      const img = await fetch(url, { signal: AbortSignal.timeout(30000) });
      url = `data:${img.headers.get('content-type') || 'image/jpeg'};base64,${Buffer.from(await img.arrayBuffer()).toString('base64')}`;
    }
    if (!pictureData(url)) return json(res, 502, { error: 'fal sent back no picture.' });
    return json(res, 200, { image: url, left: DREAM_PICTURES - picturesMade });
  } catch (err) {
    console.error('dream picture:', err?.message || err);
    return json(res, 502, { error: `Could not reach fal (${err?.cause?.code || err?.name || err?.message || 'network error'}).` });
  }
}

const json = (res, status, body) => { res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(body)); };

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/vendor/decart.js') {
    if (!vendor) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-cache', ...SECURITY });
    return res.end(vendor);
  }
  // three.js add-ons (the GLB loader for Pip v2), with their bare 'three' import pointed at our copy
  const addon = url.pathname.match(/^\/vendor\/three\/addons\/((?:[a-z]+\/)?[A-Za-z0-9_]+\.js)$/);
  if (addon) {
    const file = path.join(here, 'node_modules', 'three', 'examples', 'jsm', addon[1]);
    if (!fs.existsSync(file)) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('missing'); }
    const src = fs.readFileSync(file, 'utf8').replace(/from 'three'/g, "from '/vendor/three/three.module.js'");
    res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'max-age=3600', ...SECURITY });
    return res.end(src);
  }
  // Pip v2's 3D parts: the first time a part is asked for, it is downloaded from Higgsfield (the address is in
  // public/models/pip-v2/parts.json) and kept in that folder, so it's only downloaded once
  const part = url.pathname.match(/^\/models\/pip-v2\/([a-z-]+)\.glb$/);
  if (part) {
    const dir = path.join(here, 'public', 'models', 'pip-v2'), file = path.join(dir, `${part[1]}.glb`);
    try {
      if (!fs.existsSync(file)) {
        const list = JSON.parse(fs.readFileSync(path.join(dir, 'parts.json'), 'utf8'));
        const src = list[part[1]];
        if (!src || !/^https:\/\/[a-z0-9.-]+\.cloudfront\.net\//.test(src)) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('no such part'); }
        const r = await fetch(src, { signal: AbortSignal.timeout(60000) });
        if (!r.ok) throw new Error(`download said ${r.status}`);
        fs.writeFileSync(file, Buffer.from(await r.arrayBuffer()));
        console.log(`Pip v2: downloaded the ${part[1]} part`);
      }
      res.writeHead(200, { 'Content-Type': 'model/gltf-binary', 'Cache-Control': 'no-cache', ...SECURITY });
      return fs.createReadStream(file).pipe(res);
    } catch (err) {
      console.error(`Pip v2 part ${part[1]}:`, err?.message || err);
      res.writeHead(502, { 'Content-Type': 'text/plain' });
      return res.end('could not get that part');
    }
  }
  // three.js for the 3D bunny page, straight from node_modules
  const three = url.pathname.match(/^\/vendor\/three\/(three\.(?:module|core)\.js)$/);
  if (three) {
    const file = path.join(here, 'node_modules', 'three', 'build', three[1]);
    if (!fs.existsSync(file)) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('three.js missing: run npm install in the pet folder'); }
    res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'max-age=3600', ...SECURITY });
    return fs.createReadStream(file).pipe(res);
  }
  // the Xmax browser kit, straight from node_modules (its own files only)
  const xm = url.pathname.match(/^\/vendor\/xmax\/((?:chunks\/)?[A-Za-z0-9._-]+\.js)$/);
  if (xm) {
    const file = path.join(here, 'node_modules', '@xmaxai', 'web-sdk', 'dist', 'browser', xm[1]);
    if (!fs.existsSync(file)) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Xmax kit missing: run npm install in the pet folder'); }
    res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'max-age=3600', ...SECURITY });
    return fs.createReadStream(file).pipe(res);
  }
  if (url.pathname === '/api/xmax-key') {
    if (req.method !== 'POST') { res.writeHead(405); return res.end(); }
    if (!XMAX_KEY) return json(res, 503, { error: 'No Xmax key: add XMAX_API_KEY to pet/.env and restart.' });
    if (dreamTokens >= DREAM_SESSIONS) return json(res, 429, { error: `That's all ${DREAM_SESSIONS} dream sessions for this run. Restart the server to allow more.` });
    const model = XMAX_POINTS[url.searchParams.get('model')] ? url.searchParams.get('model') : 'x2.2-flash';
    const seconds = Math.min(DREAM_MINUTES * 60, Math.max(10, Number(url.searchParams.get('seconds')) || 10));
    try {
      const { data, region } = await xmaxTempKey(model, seconds);
      dreamTokens++;
      xmaxLast = { key: data.temporaryApiKey, region };
      console.log(`dream: Xmax session ${dreamTokens}/${DREAM_SESSIONS} (${model}, up to ${data.pointsLimit} points, ${region})`);
      return json(res, 200, { apiKey: data.temporaryApiKey, environment: region, points: data.pointsLimit, minutes: DREAM_MINUTES });
    } catch (err) {
      console.error('xmax key:', err?.code || '', err?.message || err);
      return json(res, 502, { error: `Xmax would not give a session key (${err?.message || 'network error'}). Check XMAX_API_KEY in pet/.env.` });
    }
  }
  if (url.pathname === '/api/xmax-end') {
    if (req.method !== 'POST') { res.writeHead(405); return res.end(); }
    const last = xmaxLast;
    xmaxLast = null;
    if (last && XMAX_KEY) xmaxCall('PUT', `/temporary-api-key/${encodeURIComponent(last.key)}/inactive`, null, last.region).catch(() => {});
    return json(res, 200, { ok: true });
  }
  if (url.pathname === '/api/dream') {
    return json(res, 200, { xmax: !!XMAX_KEY, xmaxRate: XMAX_RATE, xmaxPoints: XMAX_POINTS, ready: !!PROVIDER && !!vendor, key: !!PROVIDER, provider: PROVIDER, app: FAL_APP, apps: FAL_APPS, rates: RATES, rate: RATE[PROVIDER] || 0, minutes: DREAM_MINUTES, sessionsLeft: DREAM_SESSIONS - dreamTokens, pictures: !!process.env.FAL_KEY, picturesLeft: DREAM_PICTURES - picturesMade });
  }
  if (url.pathname === '/api/fal/proxy') return falProxy(req, res);
  if (url.pathname === '/api/dream-picture') return makePicture(req, res);
  if (url.pathname === '/api/dream-token') {
    if (req.method !== 'POST') { res.writeHead(405); return res.end(); }
    if (!PROVIDER) return json(res, 503, { error: 'No key: add FAL_KEY (or DECART_API_KEY) to pet/.env and restart.' });
    // fal tokens are scoped to one app: only ever the Lucy realtime one
    const scope = url.searchParams.get('app') || FAL_APP;
    if (PROVIDER === 'fal' && !FAL_APPS.includes(scope)) return json(res, 400, { error: 'That model is not allowed here.' });
    if (dreamTokens >= DREAM_SESSIONS) return json(res, 429, { error: `That's all ${DREAM_SESSIONS} dream sessions for this run. Restart the server to allow more.` });
    try {
      const apiKey = await dreamToken(scope);
      dreamTokens++;
      console.log(`dream: session token ${dreamTokens}/${DREAM_SESSIONS}`);
      return json(res, 200, { apiKey, minutes: DREAM_MINUTES });
    } catch (err) {
      console.error('dream token:', err?.message || err);
      const fal = err?.falReason ? `fal refused the ticket (${err.falReason}). Check FAL_KEY in pet/.env.`
        : `Could not reach fal (${err?.cause?.code || err?.message || 'network error'}). Check your internet connection.`;
      return json(res, 502, { error: PROVIDER === 'fal' ? fal : 'Decart refused the key. Check DECART_API_KEY.' });
    }
  }
  if (url.pathname === '/api/brain') {
    if (req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify({ ai: !!process.env.ANTHROPIC_API_KEY }));
    }
    if (req.method !== 'POST') { res.writeHead(405); return res.end(); }
    if (!process.env.ANTHROPIC_API_KEY) { res.writeHead(503, { 'Content-Type': 'application/json' }); return res.end('{"error":"no key"}'); }
    if (!allowed()) { res.writeHead(429, { 'Content-Type': 'application/json' }); return res.end('{"error":"slow down"}'); }
    let raw = '';
    for await (const chunk of req) { raw += chunk; if (raw.length > 8000) { res.writeHead(413); return res.end(); } }
    try {
      const r = await think(JSON.parse(raw || '{}'));
      if (!r) throw new Error('no answer');
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify(r));
    } catch (err) {
      console.error('brain:', err?.message || err);
      res.writeHead(502, { 'Content-Type': 'application/json' });
      return res.end('{"error":"the brain is napping"}');
    }
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
  let p = decodeURIComponent(url.pathname);
  if (p === '/') p = '/index.html';
  const file = path.resolve(PUBLIC, `.${path.posix.normalize(p)}`);
  if (!file.startsWith(PUBLIC + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404, { 'Content-Type': 'text/plain', ...SECURITY });
    return res.end('Not found');
  }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache', ...SECURITY });
  fs.createReadStream(file).pipe(res);
});

await bundleVendor();
server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\nPudding is already running in another Terminal window (port ${PORT} is taken).`);
    console.error('Close that window (or press Control+C in it), then start Pudding again.\n');
    process.exit(1);
  }
  throw err;
});
server.listen(PORT, () => {
  console.log(`Pudding is at http://localhost:${PORT}`);
  console.log(process.env.ANTHROPIC_API_KEY ? `Brain: ${MODEL}` : 'Brain: offline keywords (no ANTHROPIC_API_KEY set)');
  console.log(PROVIDER ? `Dream mode: on with ${PROVIDER === 'fal' ? 'fal.ai' : 'Decart'} (${DREAM_MINUTES} min a session, ${DREAM_SESSIONS} sessions)` : 'Dream mode: off (no FAL_KEY or DECART_API_KEY set)');
  console.log(XMAX_KEY ? `Xmax: on (pick it under Model in dream mode; ${xmaxRegion} servers)` : 'Xmax: off (no XMAX_API_KEY set)');
});

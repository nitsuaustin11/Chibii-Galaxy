// Runs the whole site on your computer: serves dist/ and answers /api/* with the same handlers as Netlify,
// but with pretend services: a JSON-file database in dev-data/, sign-in with "dev:<email>" and a pretend
// checkout that turns the plan on. Real keys are optional and stay on this computer, in pips/.env (or the
// Claude key already saved in pet/.env): ANTHROPIC_API_KEY gives real Claude replies, and EULER_API_KEY +
// EULER_ACCOUNT_ID turn on real TikTok LIVE chat. Without them: built-in replies and no TikTok.
// Start: npm run dev   then open http://localhost:8888
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { ROUTES } from './server/routes.js';
import { memoryDb } from './server/db.js';
import { builtinReply } from './server/builtin.js';
import { PublicError } from './server/http.js';
import { createEuler } from './server/euler.js';

const root = path.dirname(new URL(import.meta.url).pathname);

// Keys from pips/.env, then (for any still missing) from pet/.env. Only these names are read; nothing is printed.
const KEY_NAMES = ['ANTHROPIC_API_KEY', 'EULER_API_KEY', 'EULER_ACCOUNT_ID', 'CLAUDE_MODEL'];
export function readKeys(files, env = process.env) {
  for (const file of files) {
    let text = '';
    try { text = fs.readFileSync(file, 'utf8'); } catch { continue; }
    for (const line of text.split(/\r?\n/)) {
      const m = /^\s*(?:export\s+)?([A-Z_]+)\s*=\s*(.*?)\s*$/.exec(line);
      if (!m || !KEY_NAMES.includes(m[1]) || env[m[1]]) continue;
      const v = m[2].replace(/^(['"])(.*)\1$/, '$2');
      if (v) env[m[1]] = v;
    }
  }
  return env;
}
const dist = path.join(root, 'dist');
const PORT = Number(process.env.PORT) || 8888;
const HOST = process.env.HOST || '127.0.0.1'; // only this computer can reach it

// ---------------------------------------------------------------- pretend services (dev only)
export function devDeps({ file = path.join(root, 'dev-data', 'db.json'), env = process.env } = {}) {
  const db = memoryDb({ file });
  // made when first needed, and again if the key changes (the Keys page can save a new one while running)
  let realAi = null, aiKey = '';
  const realEuler = createEuler(env);
  return {
    env: { ...env, SITE_URL: '' },
    devAdmin: true, // on your own computer, everyone may use the studio (/studio)
    now: () => Date.now(),
    db,
    auth: {
      // "dev:you@example.com" signs in as that email. The uid is made from the email.
      async verify(token) {
        const m = /^dev:([^\s@]{1,64}@[^\s@]{1,190})$/.exec(String(token));
        if (!m) throw new Error('not a dev token');
        const email = m[1].toLowerCase();
        return { uid: `dev_${crypto.createHash('sha256').update(email).digest('hex').slice(0, 20)}`, email, emailVerified: true };
      },
    },
    billing: {
      // Pretend checkout: turns the plan on right away and sends you to the success page.
      async checkout(uid) {
        await db.set(`users/${uid}`, { plan: { status: 'active', customerId: `cus_dev${uid.slice(4, 14)}`, currentPeriodEnd: Date.now() + 30 * 86400_000 } }, { merge: true });
        return '/success.html';
      },
      async portal() {
        return '/dashboard';
      },
      async parseWebhook() {
        throw new Error('no webhooks in dev');
      },
    },
    ai: {
      async reply(input) {
        if (env.ANTHROPIC_API_KEY) {
          if (!realAi || aiKey !== env.ANTHROPIC_API_KEY) { aiKey = env.ANTHROPIC_API_KEY; realAi = import('./server/ai.js').then((m) => m.createAi(env)); }
          return (await realAi).reply(input);
        }
        return builtinReply(input.text, { name: input.name, buddy: input.charName });
      },
    },
    euler: {
      async jwt(args) {
        if (env.EULER_API_KEY && env.EULER_ACCOUNT_ID) return realEuler.jwt(args);
        throw new PublicError(503, 'TikTok chat needs your Euler Stream keys: add them at http://localhost:8888/keys. Add &demo=1 to the overlay address to see pretend chat.');
      },
    },
  };
}

// ---------------------------------------------------------------- the Keys page (this computer only)
// http://localhost:8888/keys: paste keys into boxes; they're saved to pips/.env on this computer and used at once.
// The page never shows a saved key back, only whether one is saved and whether it looks right.
const KEYS_FILE = path.join(root, '.env');
const KEY_FIELDS = [
  { name: 'ANTHROPIC_API_KEY', label: 'Claude API key', hint: 'Starts with sk-ant-api03-. From console.anthropic.com, API Keys.', ok: (v) => /^sk-ant-api\d\d-[A-Za-z0-9_-]{20,300}$/.test(v) },
  { name: 'EULER_API_KEY', label: 'Euler Stream API key', hint: 'From your Euler Stream dashboard, API keys.', ok: (v) => /^[A-Za-z0-9_.-]{8,300}$/.test(v) },
  { name: 'EULER_ACCOUNT_ID', label: 'Euler Stream account ID', hint: 'Just a number, from your Euler Stream dashboard.', ok: (v) => /^\d{1,20}$/.test(v) },
];
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function saveKeys(values) {
  let lines = [];
  try { lines = fs.readFileSync(KEYS_FILE, 'utf8').split(/\r?\n/); } catch { /* no file yet */ }
  for (const [k, v] of Object.entries(values)) {
    lines = lines.filter((l) => !new RegExp(`^\\s*(?:export\\s+)?${k}\\s*=`).test(l));
    lines.push(`${k}=${v}`);
    process.env[k] = v; // used right away, no restart needed
  }
  fs.writeFileSync(KEYS_FILE, `${lines.filter((l, i) => l.trim() || i < lines.length - 1).join('\n').trim()}\n`, { mode: 0o600 });
}

async function keysPage(req, res, port) {
  const head = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', ...SECURITY };
  let note = '';
  if (req.method === 'POST') {
    // only this page may save (a form on another website can't, even though it could reach localhost)
    const origin = String(req.headers.origin || '');
    if (![`http://localhost:${port}`, `http://127.0.0.1:${port}`].includes(origin)) {
      res.writeHead(403, head);
      return res.end('Keys can only be saved from this page.');
    }
    let body = '';
    for await (const c of req) { body += c; if (body.length > 8000) break; }
    const form = new URLSearchParams(body);
    const save = {}, bad = [];
    for (const f of KEY_FIELDS) {
      const v = String(form.get(f.name) || '').replace(/\s+/g, '');
      if (!v) continue;
      if (f.ok(v)) save[f.name] = v; else bad.push(f.label);
    }
    if (Object.keys(save).length) saveKeys(save);
    note = bad.length
      ? `<p class="bad">Not saved, doesn't look right: ${esc(bad.join(', '))}. Check you copied the whole thing.</p>`
      : Object.keys(save).length ? '<p class="good">Saved. They work right away; no restart needed.</p>' : '<p>Nothing new to save.</p>';
    if (Object.keys(save).length) console.log(`Keys page: saved ${Object.keys(save).map((k) => KEY_FIELDS.find((f) => f.name === k).label).join(', ')}.`);
  } else if (req.method !== 'GET') {
    res.writeHead(405, head);
    return res.end('Method not allowed');
  }
  const rows = KEY_FIELDS.map((f) => {
    const cur = String(process.env[f.name] || '').trim();
    const state = !cur ? '<span class="bad">not saved</span>' : f.ok(cur) ? '<span class="good">saved ✓</span>' : '<span class="bad">saved, but doesn\'t look right: paste it again</span>';
    return `<label><b>${esc(f.label)}</b> ${state}<input type="password" name="${f.name}" autocomplete="off" spellcheck="false" placeholder="Paste here (leave empty to keep the saved one)"><small>${esc(f.hint)}</small></label>`;
  }).join('');
  res.writeHead(200, head);
  res.end(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>pips keys</title>
<style>body{font:16px/1.5 system-ui,sans-serif;background:#fbfbf9;color:#17141f;max-width:560px;margin:40px auto;padding:0 20px}h1{font-size:28px;margin:0 0 4px}
label{display:block;margin:18px 0}input{display:block;width:100%;box-sizing:border-box;margin:6px 0 2px;padding:12px;font:inherit;border:1.5px solid #17141f;border-radius:12px}
small{color:#6b6577}button{font:inherit;font-weight:700;padding:12px 22px;border-radius:999px;border:0;background:#17141f;color:#fff;cursor:pointer}
.good{color:#1d7a3a;font-weight:700}.bad{color:#c0392b;font-weight:700}p.good,p.bad{padding:10px 14px;border-radius:12px;background:#fff;border:1.5px solid currentColor}</style></head>
<body><h1>Your keys</h1><p>They're saved only on this computer (in pips/.env) and never shown again here.</p>${note}
<form method="post" action="/keys">${rows}<button type="submit">Save</button></form>
<p><a href="/dashboard">Back to the dashboard</a></p></body></html>`);
}

// ---------------------------------------------------------------- static files
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif',
  '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.txt': 'text/plain; charset=utf-8',
  '.glb': 'model/gltf-binary', '.webm': 'video/webm', '.mp4': 'video/mp4', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.map': 'application/json',
};
const PRETTY = { '/': '/index.html', '/dashboard': '/dashboard.html', '/overlay': '/overlay.html', '/studio': '/studio.html' };
// Same security headers as netlify.toml, but without forcing https on localhost.
const SECURITY = {
  'Content-Security-Policy': "default-src 'self'; script-src 'self' https://apis.google.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://www.googleapis.com https://apis.google.com wss://ws.eulerstream.com wss://irc-ws.chat.twitch.tv; frame-src https://*.firebaseapp.com https://accounts.google.com; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; object-src 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
};

function sendFile(res, urlPath, dist, range = '') {
  let p;
  try {
    p = decodeURIComponent(urlPath);
  } catch {
    p = '';
  }
  if (!p || p.includes('\0')) return notFound(res);
  p = PRETTY[p] || p;
  const file = path.resolve(dist, `.${path.posix.normalize(p)}`);
  // never serve anything outside dist/
  if (file !== dist && !file.startsWith(dist + path.sep)) return notFound(res);
  let target = file;
  try {
    if (fs.statSync(target).isDirectory()) target = path.join(target, 'index.html');
    if (!fs.statSync(target).isFile()) return notFound(res);
  } catch {
    if (!path.extname(file) && fs.existsSync(`${file}.html`)) target = `${file}.html`;
    else return notFound(res);
  }
  const head = { 'Content-Type': TYPES[path.extname(target).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache', 'Accept-Ranges': 'bytes', ...SECURITY };
  // byte ranges, so the studio can scrub through a clip (browsers only seek in video they can fetch in parts)
  const size = fs.statSync(target).size;
  const m = /^bytes=(\d*)-(\d*)$/.exec(range);
  if (m && size && (m[1] || m[2])) {
    let start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
    let end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
    if (start >= size || start > end) {
      res.writeHead(416, { 'Content-Range': `bytes */${size}`, ...SECURITY });
      return res.end();
    }
    res.writeHead(206, { ...head, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': String(end - start + 1) });
    return fs.createReadStream(target, { start, end }).pipe(res);
  }
  res.writeHead(200, { ...head, 'Content-Length': String(size) });
  fs.createReadStream(target).pipe(res);
}

function notFound(res) {
  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', ...SECURITY });
  res.end('Not found');
}

// ---------------------------------------------------------------- the dev handlers (public-config is special here)
export function devHandlers(deps) {
  const out = {};
  for (const [p, r] of Object.entries(ROUTES)) out[p] = r.handler(deps);
  out['/api/public-config'] = async (req) => {
    if (req.method !== 'GET') return Response.json({ error: 'That method is not allowed here.' }, { status: 405 });
    return Response.json(
      { firebase: null, devAuth: true, price: { label: process.env.PUBLIC_PRICE_LABEL || '$9.99 / month' }, billing: true },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  };
  // The overlay window reports how its chat connection is doing (counts and names, no chat text), so the
  // Terminal can show it while the overlay itself stays clean on stream.
  let lastKey = '', lastAt = 0, lastLine = '';
  out['/api/dev-status'] = async (req) => {
    if (req.method !== 'POST') return Response.json({ error: 'That method is not allowed here.' }, { status: 405 });
    let d = {};
    try { d = JSON.parse((await req.text()).slice(0, 4000)) || {}; } catch { /* ignore */ }
    const s = (v, n = 60) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, n);
    const where = d.platform === 'tiktok' ? `TikTok @${s(d.user, 40)}` : d.platform === 'twitch' ? `Twitch ${s(d.user, 40)}` : 'no chat platform';
    const line = `[chat] ${where}: ${s(d.status, 120)} | messages in: ${Number(d.frames) || 0}${d.shape ? ` (${s(d.shape, 120)})` : ''}`
      + ` | comments heard: ${Number(d.heard) || 0}${d.last ? ` (last from ${s(d.last, 40)})` : ''}`
      + ` | pip replies: ${Number(d.replies) || 0}${d.problem ? ` | problem: ${s(d.problem, 120)}` : ''}`;
    // a new line when the connection, a reply or a problem changes, or every 30 s while messages keep coming
    const key = [d.status, d.replies, d.problem, d.platform, d.user].join('|');
    if (key !== lastKey || (Date.now() - lastAt > 30_000 && line !== lastLine)) {
      lastKey = key; lastAt = Date.now(); lastLine = line;
      console.log(`${new Date().toLocaleTimeString()} ${line}`);
    }
    return new Response(null, { status: 204 });
  };
  return out;
}

async function toRequest(req) {
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > 1024 * 1024) break; // the handlers refuse big bodies themselves; this just caps memory
    chunks.push(c);
  }
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v);
  const hasBody = !['GET', 'HEAD'].includes(req.method);
  return new Request(`http://${req.headers.host || `localhost:${PORT}`}${req.url}`, { method: req.method, headers, body: hasBody ? Buffer.concat(chunks) : undefined });
}

export function startDevServer({ port = PORT, host = HOST, deps = devDeps(), dir = dist } = {}) {
  const api = devHandlers(deps);
  const server = http.createServer(async (req, res) => {
    try {
      const urlPath = (req.url || '/').split('?')[0].split('#')[0];
      if (urlPath === '/keys') return keysPage(req, res, port);
      if (urlPath.startsWith('/api/')) {
        const h = api[urlPath];
        if (!h) {
          res.writeHead(404, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          return res.end(JSON.stringify({ error: 'No such API.' }));
        }
        const out = await h(await toRequest(req), {});
        const headers = Object.fromEntries(out.headers);
        res.writeHead(out.status, { ...headers, 'Cache-Control': 'no-store' });
        return res.end(Buffer.from(await out.arrayBuffer()));
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405, { 'Content-Type': 'text/plain' });
        return res.end('Method not allowed');
      }
      return sendFile(res, urlPath, dir, req.headers.range);
    } catch {
      if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'text/plain' });
      res.end('Server error');
    }
  });
  return new Promise((resolve) => server.listen(port, host, () => resolve(server)));
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  if (!fs.existsSync(dist)) console.warn('No dist/ folder yet: run "npm run build" first (npm run dev does both).');
  readKeys([path.join(root, '.env'), path.join(root, '..', 'pet', '.env')]);
  await startDevServer();
  const env = process.env;
  console.log(`pips dev site: http://localhost:${PORT}  (sign in with any email; payments are pretend)`);
  console.log(`Add or fix keys at http://localhost:${PORT}/keys`);
  console.log(env.ANTHROPIC_API_KEY ? 'Claude key: found. Your pip answers chat with real Claude.' : 'Claude key: not found, so your pip uses built-in replies.');
  console.log(env.EULER_API_KEY && env.EULER_ACCOUNT_ID ? 'TikTok keys: found. Real TikTok LIVE chat is on.' : 'TikTok keys: not found, so TikTok chat is off (Twitch chat needs no keys).');
  if (env.EULER_ACCOUNT_ID && !/^\d+$/.test(String(env.EULER_ACCOUNT_ID).trim())) {
    console.log('  Heads up: your EULER_ACCOUNT_ID should be just a number (the account ID on your Euler Stream dashboard),');
    console.log(`  but the saved one is ${String(env.EULER_ACCOUNT_ID).trim().length} characters with letters or symbols in it. Save it again.`);
  }
  if (env.ANTHROPIC_API_KEY && !String(env.ANTHROPIC_API_KEY).trim().startsWith('sk-ant-api')) {
    console.log('  Heads up: your Claude key should start with sk-ant-api. The saved one does not, so replies may fail.');
  }
}

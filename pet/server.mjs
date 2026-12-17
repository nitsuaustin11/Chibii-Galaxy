// A tiny local server for the pet: serves public/ and answers POST /api/brain with Claude Haiku.
// The Claude key lives only here (in the ANTHROPIC_API_KEY environment variable or a .env file next to this one),
// never in the page. With no key the page still works, using its offline keyword brain.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Anthropic from '@anthropic-ai/sdk';

const here = path.dirname(fileURLToPath(import.meta.url));
if (fs.existsSync(path.join(here, '.env'))) process.loadEnvFile(path.join(here, '.env'));
const PORT = Number(process.env.PORT) || 8899;
const MODEL = (process.env.CLAUDE_MODEL || '').trim() || 'claude-haiku-5-5';
const PUBLIC = path.join(here, 'public');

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

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' };
const SECURITY = {
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; object-src 'none'",
  'X-Content-Type-Options': 'nosniff',
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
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

server.listen(PORT, () => {
  console.log(`Pudding is at http://localhost:${PORT}`);
  console.log(process.env.ANTHROPIC_API_KEY ? `Brain: ${MODEL}` : 'Brain: offline keywords (no ANTHROPIC_API_KEY set)');
});

// Small helpers every endpoint uses: JSON answers, safe body reading, sign-in checks, rate limits.
// Error answers are always one plain sentence: never a stack trace or a secret.
import crypto from 'node:crypto';

export const MAX_BODY = 16 * 1024; // 16 KB: far more than any real request needs

const HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
};

/** A JSON answer. */
export function json(status, data) {
  return new Response(JSON.stringify(data), { status, headers: HEADERS });
}

/** An error answer: { error: "plain sentence" }. */
export function fail(status, message, extra = {}) {
  return json(status, { error: message, ...extra });
}

/** An error whose message is safe to show to the visitor (everything else becomes a generic message). */
export class PublicError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
    this.public = true;
  }
}

/** Read a request body as text, refusing anything bigger than `max` bytes (checked before parsing). */
export async function readText(req, max = MAX_BODY) {
  const declared = Number(req.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > max) throw new PublicError(413, 'That request is too big.');
  if (!req.body) return '';
  const reader = req.body.getReader();
  const parts = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      try { await reader.cancel(); } catch {}
      throw new PublicError(413, 'That request is too big.');
    }
    parts.push(value);
  }
  return Buffer.concat(parts.map((p) => Buffer.from(p))).toString('utf8');
}

/** Read a JSON object body (max 16 KB). An empty body counts as {}. */
export async function readJson(req, max = MAX_BODY) {
  const type = req.headers.get('content-type') || '';
  const text = await readText(req, max);
  if (!text.trim()) return {};
  if (!/^application\/json\b/i.test(type)) throw new PublicError(415, 'Please send JSON.');
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new PublicError(400, 'That request was not valid JSON.');
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new PublicError(400, 'That request was not valid.');
  return data;
}

/** The Firebase ID token from "Authorization: Bearer <token>", or ''. */
export function bearer(req) {
  const h = req.headers.get('authorization') || '';
  const m = h.match(/^Bearer\s+([A-Za-z0-9._:@+-]{10,4096})$/);
  return m ? m[1] : '';
}

/** Check who is signed in. Returns { uid, email } or throws a 401. */
export async function signedIn(deps, req) {
  const token = bearer(req);
  if (!token) throw new PublicError(401, 'Please sign in first.');
  let who;
  try {
    who = await deps.auth.verify(token);
  } catch (e) {
    if (e && e.public && e.status >= 500) throw e; // e.g. accounts not set up yet
    throw new PublicError(401, 'Your sign-in has expired. Please sign in again.');
  }
  if (!who || !validUid(who.uid)) throw new PublicError(401, 'Please sign in first.');
  return { uid: who.uid, email: typeof who.email === 'string' ? who.email.slice(0, 200) : '', emailVerified: who.emailVerified === true };
}

/** A user id we are willing to use inside a database path. */
export const validUid = (v) => typeof v === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(v);

/** A short, non-reversible label for a rate-limit key (so raw ids never end up in key names). */
export const keyHash = (s) => crypto.createHash('sha256').update(String(s)).digest('hex').slice(0, 32);

/**
 * Count one use of `name` for `who`; throws a 429 if over the limit.
 * rule = { limit, windowMs, message }
 */
export async function limit(deps, name, who, rule) {
  const r = await deps.db.hit(`${name}_${keyHash(who)}`, rule.limit, rule.windowMs, deps.now());
  if (!r.ok) throw new PublicError(429, rule.message || 'Too many requests. Please wait a little and try again.');
}

const HOUR = 3600_000;
const DAY = 24 * HOUR;
export const RULES = {
  replyBurst: { limit: 1, windowMs: 3000, message: 'Too many replies at once. Please wait a moment.' },
  replyDay: { limit: 1500, windowMs: DAY, message: 'Your pip has answered a lot today. Replies start again tomorrow.' },
  replyTest: { limit: 25, windowMs: DAY, message: 'That is all the test replies for today. Try again tomorrow.' },
  replyTestBurst: { limit: 1, windowMs: 2000, message: 'One test at a time, please.' },
  tiktok: { limit: 20, windowMs: HOUR, message: 'Too many TikTok connection attempts. Please wait a little.' },
  billing: { limit: 10, windowMs: HOUR, message: 'Too many billing requests. Please wait a little and try again.' },
  overlay: { limit: 120, windowMs: HOUR, message: 'Too many overlay requests. Please wait a little.' },
  config: { limit: 300, windowMs: HOUR, message: 'Too many saves. Please wait a little and try again.' },
  rotate: { limit: 20, windowMs: HOUR, message: 'Too many new links. Please wait a little and try again.' },
};

/**
 * Wrap an endpoint: method check, generic errors, no-store. `fn(req, context)` returns a Response or plain data.
 */
export function endpoint(methods, fn) {
  const allowed = Array.isArray(methods) ? methods : [methods];
  return async (req, context) => {
    if (!allowed.includes(req.method)) {
      const res = fail(405, 'That method is not allowed here.');
      res.headers.set('Allow', allowed.join(', '));
      return res;
    }
    try {
      const out = await fn(req, context);
      return out instanceof Response ? out : json(200, out);
    } catch (e) {
      if (e && e.public) return fail(e.status || 400, e.message);
      // Log only the kind of error, never request bodies, chat text or keys.
      console.error('[api] error:', e && e.name ? e.name : 'Error', e && e.code ? String(e.code).slice(0, 40) : '');
      return fail(500, 'Something went wrong on our side. Please try again.');
    }
  };
}

/**
 * Our own site address for Stripe's return pages: SITE_URL if set, else the request's address.
 * If SITE_URL is set, a browser request from any other site is refused.
 */
export function siteFor(req, env = {}) {
  const own = new URL(req.url).origin;
  const site = String(env.SITE_URL || '').trim().replace(/\/+$/, '');
  if (!site) return own;
  let fixed;
  try {
    fixed = new URL(site).origin;
  } catch {
    return own;
  }
  const origin = req.headers.get('origin');
  if (origin && origin !== fixed) throw new PublicError(403, 'This request came from another website.');
  return fixed;
}

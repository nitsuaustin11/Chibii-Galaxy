// TikTok LIVE chat through Euler Stream. The real Euler key stays here on the server; the overlay only gets a
// short-lived pass (JWT) that works for ONE TikTok username and ONE connection, for about an hour.
import { PublicError } from './http.js';

export const EULER_WS = 'wss://ws.eulerstream.com';

/** Turn Euler's expiry (seconds, milliseconds or a date string) into milliseconds. */
export function expiryMs(v, fallback) {
  if (typeof v === 'number' && Number.isFinite(v)) return v < 1e12 ? v * 1000 : v;
  if (typeof v === 'string' && v) {
    if (/^\d+$/.test(v)) return expiryMs(Number(v), fallback);
    const t = Date.parse(v);
    if (Number.isFinite(t)) return t;
  }
  return fallback;
}

/** Make the Euler dependency: { jwt({ username, uid }) -> { jwt, expiresAt } }. */
export function createEuler(env = process.env, fetchImpl = globalThis.fetch, now = Date.now) {
  return {
    async jwt({ username, uid }) {
      const account = String(env.EULER_ACCOUNT_ID || '').trim();
      if (!env.EULER_API_KEY || !/^[A-Za-z0-9_-]{1,64}$/.test(account)) {
        throw new PublicError(503, 'TikTok chat is not set up on this site yet.');
      }
      if (!/^[A-Za-z0-9_.]{1,40}$/.test(username)) throw new PublicError(400, 'Please save a valid TikTok username first.');
      let res;
      try {
        res = await fetchImpl(`https://tiktok.eulerstream.com/accounts/${encodeURIComponent(account)}/jwt/create`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-api-key': env.EULER_API_KEY },
          // The shape of Euler's JWTConfiguration (from its official API client, tiktok-api-sdk):
          // no REST API use, and one WebSocket, for this one TikTok username only.
          body: JSON.stringify({
            metadata: { version: 'v2', name: `sb-${String(uid).slice(0, 8)}`, expireAfter: 3600 },
            api: { enabled: false },
            websockets: { enabled: true, config: { allowedCreators: [username], maxWebSockets: 1 } },
          }),
          signal: AbortSignal.timeout(8000),
        });
      } catch {
        throw new PublicError(502, 'Could not reach TikTok chat right now. Please try again soon.');
      }
      let body = null;
      try { body = await res.json(); } catch {}
      if (!res.ok || !body || typeof body.token !== 'string' || !body.token) {
        // Euler's own message says what it didn't like (it never contains the key)
        const why = body && typeof body.message === 'string' ? body.message.replace(/[\u0000-\u001f]/g, ' ').slice(0, 300) : '';
        console.warn('[euler] JWT request failed with status', res.status, why);
        throw new PublicError(502, 'TikTok chat is not available right now. Please try again soon.');
      }
      return { jwt: body.token, expiresAt: expiryMs(body.config?.expiresAt, now() + 3600_000) };
    },
  };
}

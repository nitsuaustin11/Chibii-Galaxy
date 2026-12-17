// Talks to our own server (/api/...). Adds the signed-in person's login token when asked, and turns every
// problem into one friendly sentence (err.message) plus the status number (err.status, 0 = no connection).
import { idToken } from './auth.js';

const TIMEOUT_MS = 20_000;
const OFFLINE = "We couldn't reach the pips server. Check your connection and try again in a moment.";

function problem(message, status) {
  const err = new Error(message);
  err.status = status;
  return err;
}

/**
 * api('/api/me', { auth: true }) -> the answer as an object, or throws Error(message) with .status.
 * Only ever calls our own /api/ paths (never another site), so the login token can't leak elsewhere.
 */
export async function api(path, { method = 'GET', body, auth = false } = {}) {
  if (typeof path !== 'string' || !/^\/api\/[a-z0-9-]+$/.test(path)) throw problem('That is not a valid request.', 0);
  const headers = { Accept: 'application/json' };
  if (auth) {
    const token = await idToken();
    if (!token) throw problem('Please sign in first.', 401);
    headers.Authorization = `Bearer ${token}`;
  }
  const init = { method, headers, credentials: 'same-origin', cache: 'no-store' };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(body);
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  init.signal = ctrl.signal;

  let res;
  try {
    res = await fetch(path, init);
  } catch {
    throw problem(OFFLINE, 0);
  } finally {
    clearTimeout(timer);
  }

  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null; // not JSON: the server isn't there (e.g. a plain static preview)
  }
  if (!res.ok || !data || typeof data !== 'object') {
    const msg = data && typeof data.error === 'string' && data.error ? data.error.slice(0, 300) : res.ok || res.status === 404 ? OFFLINE : 'Something went wrong on our side. Please try again.';
    throw problem(msg, res.status);
  }
  return data;
}

/** How every character moves (studio tuning). Never fails: no answer means the built-in defaults. */
export async function characterTuning() {
  try {
    const r = await api('/api/tuning');
    return r && typeof r.tuning === 'object' && r.tuning ? r.tuning : {};
  } catch {
    return {};
  }
}

let publicCfg = null;
/** The public site settings (sign-in setup, price label). Asked once, then remembered. */
export function publicConfig() {
  if (!publicCfg) {
    publicCfg = api('/api/public-config').catch((err) => {
      publicCfg = null; // let a later call try again
      throw err;
    });
  }
  return publicCfg;
}

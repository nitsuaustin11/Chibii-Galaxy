// Accounts, plans and overlay links (tokens).
// An overlay token is 32 random bytes (base64url). The database only keys it by its SHA-256 hash
// (tokens/{hash}), so a leaked tokens list can't be turned back into working links.
import crypto from 'node:crypto';
import { defaults, sanitize } from '../src/shared/config.js';
import { PublicError } from './http.js';

export const newToken = () => crypto.randomBytes(32).toString('base64url');
export const hashToken = (t) => crypto.createHash('sha256').update(String(t)).digest('hex');
/** A string shaped like one of our tokens (43 base64url characters). */
export const tokenShape = (t) => typeof t === 'string' && /^[A-Za-z0-9_-]{43}$/.test(t);

/** Plan is active when Stripe says the subscription is active or in a trial. */
export const planActive = (plan) => !!plan && (plan.status === 'active' || plan.status === 'trialing');

/** What the dashboard sees about the plan. */
export function planView(plan) {
  const p = plan && typeof plan === 'object' ? plan : {};
  const end = Number(p.currentPeriodEnd);
  return {
    active: planActive(p),
    status: typeof p.status === 'string' ? p.status : 'none',
    renewsAt: Number.isFinite(end) && end > 0 ? new Date(end).toISOString() : null,
  };
}

/** Get the user's record, making it (with a first overlay token) on the very first visit. */
export async function ensureUser(deps, { uid, email }) {
  const path = `users/${uid}`;
  const found = await deps.db.get(path);
  if (found) return found;
  const token = newToken();
  const now = deps.now();
  const user = { email: email || '', createdAt: now, plan: { status: 'none' }, config: defaults(), overlayToken: token };
  await deps.db.set(`tokens/${hashToken(token)}`, { uid, createdAt: now });
  const made = await deps.db.create(path, user);
  if (made) return user;
  // Someone else (another tab) made the record a moment ago: drop our spare token and use theirs.
  await deps.db.del(`tokens/${hashToken(token)}`);
  return (await deps.db.get(path)) || user;
}

/** Make a new overlay token; the old one stops working at once. */
export async function rotateToken(deps, uid) {
  const user = await deps.db.get(`users/${uid}`);
  const token = newToken();
  await deps.db.set(`tokens/${hashToken(token)}`, { uid, createdAt: deps.now() });
  await deps.db.set(`users/${uid}`, { overlayToken: token }, { merge: true });
  if (user && tokenShape(user.overlayToken)) await deps.db.del(`tokens/${hashToken(user.overlayToken)}`);
  return token;
}

/**
 * Find the account behind an overlay token from a request body ({ t }).
 * Returns { uid, user, config }; throws 401 for an unknown or replaced token.
 */
export async function byToken(deps, t) {
  if (!tokenShape(t)) throw new PublicError(401, 'This overlay link is not valid.');
  const rec = await deps.db.get(`tokens/${hashToken(t)}`);
  if (!rec || typeof rec.uid !== 'string') throw new PublicError(401, 'This overlay link is not valid.');
  const user = await deps.db.get(`users/${rec.uid}`);
  // Double check against the user's current token, so a replaced link never works again.
  if (!user || user.overlayToken !== t) throw new PublicError(401, 'This overlay link is not valid.');
  return { uid: rec.uid, user, config: sanitize(user.config) };
}

/** Throw a 402 unless the plan is active. */
export function needPlan(user) {
  if (!planActive(user.plan)) throw new PublicError(402, 'This needs an active pips plan.');
}

/**
 * Is this signed-in person on the pips team? Only emails listed in ADMIN_EMAILS (comma separated) that their
 * sign-in provider has verified. The local test site (dev-server) treats everyone as the team.
 */
export function isAdmin(deps, who) {
  if (deps.devAdmin === true) return true;
  const list = String(deps.env?.ADMIN_EMAILS || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  const email = String(who?.email || '').toLowerCase();
  return !!email && who?.emailVerified === true && list.includes(email);
}

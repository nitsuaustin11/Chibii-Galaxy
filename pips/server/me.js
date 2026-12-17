// GET /api/me: the signed-in user's account (made on the first visit, with a first overlay link).
import { sanitize } from '../src/shared/config.js';
import { endpoint, signedIn } from './http.js';
import { ensureUser, planView, isAdmin } from './account.js';

export function handler(deps) {
  return endpoint('GET', async (req) => {
    const who = await signedIn(deps, req);
    const user = await ensureUser(deps, who);
    return { uid: who.uid, email: who.email || user.email || '', plan: planView(user.plan), config: sanitize(user.config), overlayToken: user.overlayToken, admin: isAdmin(deps, who) };
  });
}

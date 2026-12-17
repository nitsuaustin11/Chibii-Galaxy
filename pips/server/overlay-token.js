// POST /api/overlay-token: a brand-new overlay link; the old one stops working at once.
import { endpoint, signedIn, readJson, limit, RULES } from './http.js';
import { ensureUser, rotateToken } from './account.js';

export function handler(deps) {
  return endpoint('POST', async (req) => {
    const who = await signedIn(deps, req);
    await readJson(req); // size check only; no fields needed
    await limit(deps, 'rotate', who.uid, RULES.rotate);
    await ensureUser(deps, who);
    return { overlayToken: await rotateToken(deps, who.uid) };
  });
}

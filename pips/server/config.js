// PUT /api/config: save the overlay settings (always cleaned by sanitize() first).
import { sanitize } from '../src/shared/config.js';
import { endpoint, signedIn, readJson, limit, RULES, PublicError } from './http.js';
import { ensureUser } from './account.js';

export function handler(deps) {
  return endpoint('PUT', async (req) => {
    const who = await signedIn(deps, req);
    const body = await readJson(req);
    if (!body.config || typeof body.config !== 'object' || Array.isArray(body.config)) throw new PublicError(400, 'Please send the settings to save.');
    await limit(deps, 'config', who.uid, RULES.config);
    await ensureUser(deps, who);
    const config = sanitize(body.config);
    await deps.db.set(`users/${who.uid}`, { config, updatedAt: deps.now() }, { merge: true });
    return { config };
  });
}

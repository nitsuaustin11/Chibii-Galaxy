// GET /api/tuning: how every character moves and sits (public: only numbers the overlay needs).
// PUT /api/tuning { tuning }: the pips team saves new tuning from the studio page. Admins only.
import { cleanTuning } from '../src/shared/tuning.js';
import { CHARACTER_IDS } from '../src/shared/config.js';
import { endpoint, signedIn, readJson, limit, RULES, PublicError, json } from './http.js';
import { isAdmin } from './account.js';

export const TUNING_DOC = 'tuning/characters';

/** The saved tuning, cleaned (an empty object when nothing has been saved). */
export async function savedTuning(deps) {
  const doc = await deps.db.get(TUNING_DOC);
  return cleanTuning(doc && doc.characters, CHARACTER_IDS);
}

export function handler(deps) {
  return endpoint(['GET', 'PUT'], async (req) => {
    if (req.method === 'GET') {
      const res = json(200, { tuning: await savedTuning(deps) });
      res.headers.set('Cache-Control', 'public, max-age=60'); // the same for everyone; a minute old is fine
      return res;
    }
    const who = await signedIn(deps, req);
    if (!isAdmin(deps, who)) throw new PublicError(403, 'Only the pips team can change how characters move.');
    await limit(deps, 'tuning', who.uid, RULES.config);
    const body = await readJson(req);
    if (!body.tuning || typeof body.tuning !== 'object' || Array.isArray(body.tuning)) throw new PublicError(400, 'Please send the tuning to save.');
    const tuning = cleanTuning(body.tuning, CHARACTER_IDS);
    await deps.db.set(TUNING_DOC, { characters: tuning, updatedAt: deps.now(), updatedBy: who.uid });
    return { tuning };
  });
}

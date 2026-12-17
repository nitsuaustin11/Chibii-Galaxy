// POST /api/overlay { t }: the overlay's settings, WITHOUT the AI's private persona and context.
import { publicView } from '../src/shared/config.js';
import { endpoint, readJson, limit, RULES, fail } from './http.js';
import { byToken, planActive } from './account.js';
import { savedTuning } from './tuning.js';

export function handler(deps) {
  return endpoint('POST', async (req) => {
    const body = await readJson(req);
    const { uid, user, config } = await byToken(deps, body.t);
    await limit(deps, 'overlay', uid, RULES.overlay);
    if (!planActive(user.plan)) return fail(402, 'This overlay needs an active pips plan.', { active: false });
    return { config: publicView(config), active: true, tuning: await savedTuning(deps) };
  });
}

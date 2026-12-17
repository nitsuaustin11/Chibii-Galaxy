// POST /api/tiktok-token { t }: a short-lived pass for TikTok LIVE chat, locked to the SAVED TikTok username.
import { cleanUsername } from '../src/shared/config.js';
import { endpoint, readJson, limit, RULES, PublicError } from './http.js';
import { byToken, needPlan } from './account.js';
import { EULER_WS } from './euler.js';

export function handler(deps) {
  return endpoint('POST', async (req) => {
    const body = await readJson(req);
    const { uid, user, config } = await byToken(deps, body.t);
    needPlan(user);
    const username = cleanUsername(config.chat.username);
    if (config.chat.platform !== 'tiktok' || !username) throw new PublicError(400, 'Choose TikTok and save your TikTok username in the dashboard first.');
    await limit(deps, 'tiktok', uid, RULES.tiktok);
    const { jwt, expiresAt } = await deps.euler.jwt({ username, uid });
    if (typeof jwt !== 'string' || !jwt) throw new Error('no jwt');
    return { jwt, uniqueId: username, wsUrl: EULER_WS, expiresAt };
  });
}

// POST /api/reply { t, name, text }: the buddy's one-sentence answer to a viewer, from the SAVED persona/context.
import { endpoint, readJson, limit, RULES } from './http.js';
import { byToken, needPlan } from './account.js';
import { readComment, answer } from './answer.js';

export function handler(deps) {
  return endpoint('POST', async (req) => {
    const body = await readJson(req);
    const { uid, user, config } = await byToken(deps, body.t);
    needPlan(user);
    const comment = readComment(body);
    await limit(deps, 'reply_s', uid, RULES.replyBurst);
    await limit(deps, 'reply_d', uid, RULES.replyDay);
    return { text: await answer(deps, config, comment) };
  });
}

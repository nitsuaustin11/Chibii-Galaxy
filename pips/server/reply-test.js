// POST /api/reply-test { text, name }: try the buddy from the dashboard (small daily allowance, no plan needed).
import { sanitize } from '../src/shared/config.js';
import { endpoint, signedIn, readJson, limit, RULES } from './http.js';
import { ensureUser } from './account.js';
import { readComment, answer } from './answer.js';

export function handler(deps) {
  return endpoint('POST', async (req) => {
    const who = await signedIn(deps, req);
    const body = await readJson(req);
    const comment = readComment(body);
    await limit(deps, 'test_s', who.uid, RULES.replyTestBurst);
    await limit(deps, 'test_d', who.uid, RULES.replyTest);
    const user = await ensureUser(deps, who);
    return { text: await answer(deps, sanitize(user.config), comment) };
  });
}

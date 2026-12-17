// POST /api/portal: Stripe's billing page (cancel, change card, invoices).
import { endpoint, signedIn, readJson, limit, RULES, siteFor, PublicError } from './http.js';
import { ensureUser } from './account.js';

export function handler(deps) {
  return endpoint('POST', async (req) => {
    const who = await signedIn(deps, req);
    const site = siteFor(req, deps.env);
    await readJson(req);
    await limit(deps, 'billing', who.uid, RULES.billing);
    const user = await ensureUser(deps, who);
    const customerId = user.plan?.customerId;
    if (typeof customerId !== 'string' || !/^cus_[A-Za-z0-9]+$/.test(customerId)) throw new PublicError(400, 'There is no billing account yet. Buy a plan first.');
    const url = await deps.billing.portal(customerId, site);
    if (typeof url !== 'string' || !/^(https:\/\/|\/)/.test(url)) throw new Error('bad portal url');
    return { url };
  });
}

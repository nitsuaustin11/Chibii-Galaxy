// POST /api/checkout: a Stripe Checkout page for the monthly plan.
import { endpoint, signedIn, readJson, limit, RULES, siteFor, PublicError } from './http.js';
import { ensureUser, planActive } from './account.js';

export function handler(deps) {
  return endpoint('POST', async (req) => {
    const who = await signedIn(deps, req);
    const site = siteFor(req, deps.env);
    await readJson(req);
    await limit(deps, 'billing', who.uid, RULES.billing);
    const user = await ensureUser(deps, who);
    if (planActive(user.plan)) throw new PublicError(409, 'Your plan is already active. Use "Manage billing" to change it.');
    const customerId = typeof user.plan?.customerId === 'string' && /^cus_[A-Za-z0-9]+$/.test(user.plan.customerId) ? user.plan.customerId : '';
    const url = await deps.billing.checkout(who.uid, who.email || user.email || '', customerId, site);
    if (typeof url !== 'string' || !/^(https:\/\/|\/)/.test(url)) throw new Error('bad checkout url');
    return { url };
  });
}

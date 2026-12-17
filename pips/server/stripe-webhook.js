// POST /api/stripe-webhook: Stripe tells us when a plan starts, changes or ends.
// The signature is checked on the RAW body with STRIPE_WEBHOOK_SECRET; anything unsigned is refused.
// Safe to receive the same event twice (it just writes the same values again), and an older event never
// overwrites a newer one.
import { endpoint, readText, fail, validUid } from './http.js';

const MAX_WEBHOOK = 256 * 1024; // Stripe events can be bigger than our normal 16 KB limit
const CUS = /^cus_[A-Za-z0-9]+$/;
const SUB = /^sub_[A-Za-z0-9]+$/;
const STATUSES = ['active', 'trialing', 'past_due', 'canceled', 'unpaid', 'incomplete', 'incomplete_expired', 'paused'];

const idOf = (v) => (typeof v === 'string' ? v : v && typeof v.id === 'string' ? v.id : '');

/** End of the paid period in ms (newer Stripe versions keep it on the subscription items). */
function periodEnd(sub) {
  const s = sub.current_period_end ?? sub.items?.data?.[0]?.current_period_end;
  return typeof s === 'number' && s > 0 ? s * 1000 : null;
}

async function onCheckout(deps, event) {
  const s = event.data.object;
  if (s.mode !== 'subscription') return;
  const uid = s.client_reference_id || s.metadata?.uid;
  const customerId = idOf(s.customer);
  const subscriptionId = idOf(s.subscription);
  if (!validUid(uid) || !CUS.test(customerId)) return;
  await deps.db.set(`customers/${customerId}`, { uid }, { merge: true });
  const user = await deps.db.get(`users/${uid}`);
  if (!user) return; // only for accounts we made
  const plan = { customerId };
  if (SUB.test(subscriptionId)) plan.subscriptionId = subscriptionId;
  // The subscription events carry the real status; only fill it in if none of those has arrived yet.
  if (!user.plan?.eventAt) plan.status = s.payment_status === 'paid' || s.payment_status === 'no_payment_required' ? 'active' : 'incomplete';
  await deps.db.set(`users/${uid}`, { plan }, { merge: true });
}

async function onSubscription(deps, event) {
  const sub = event.data.object;
  const customerId = idOf(sub.customer);
  if (!CUS.test(customerId)) return;
  let uid = (await deps.db.get(`customers/${customerId}`))?.uid;
  if (!validUid(uid)) uid = sub.metadata?.uid;
  if (!validUid(uid)) return;
  const user = await deps.db.get(`users/${uid}`);
  if (!user) return;
  const at = Number(event.created) || 0;
  if (Number(user.plan?.eventAt) > at) return; // we already have newer news
  // A different, older subscription ending must not cancel the current one.
  if (event.type === 'customer.subscription.deleted' && user.plan?.subscriptionId && user.plan.subscriptionId !== sub.id) return;
  const status = event.type === 'customer.subscription.deleted' ? 'canceled' : STATUSES.includes(sub.status) ? sub.status : 'incomplete';
  await deps.db.set(`customers/${customerId}`, { uid }, { merge: true });
  await deps.db.set(`users/${uid}`, {
    plan: { status, customerId, subscriptionId: SUB.test(sub.id) ? sub.id : '', currentPeriodEnd: periodEnd(sub), eventAt: at },
  }, { merge: true });
}

export function handler(deps) {
  return endpoint('POST', async (req) => {
    const signature = req.headers.get('stripe-signature');
    if (!signature || signature.length > 2000) return fail(400, 'Missing signature.');
    const raw = await readText(req, MAX_WEBHOOK);
    let event;
    try {
      event = await deps.billing.parseWebhook(raw, signature);
    } catch {
      return fail(400, 'Signature check failed.');
    }
    if (!event || typeof event.type !== 'string' || !event.data?.object) return fail(400, 'Not a valid event.');
    if (event.type === 'checkout.session.completed') await onCheckout(deps, event);
    else if (/^customer\.subscription\.(created|updated|deleted)$/.test(event.type)) await onSubscription(deps, event);
    return { received: true };
  });
}

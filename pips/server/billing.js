// Payments through Stripe (server only: STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET never leave the server).
import Stripe from 'stripe';
import { PublicError } from './http.js';

/** Make the billing dependency. */
export function createBilling(env = process.env) {
  let stripe = null;
  const client = () => {
    if (!env.STRIPE_SECRET_KEY) throw new PublicError(503, 'Payments are not set up on this site yet.');
    if (!stripe) stripe = new Stripe(env.STRIPE_SECRET_KEY, { maxNetworkRetries: 1, timeout: 8000 });
    return stripe;
  };
  return {
    /** A Stripe Checkout page for the monthly plan. `site` = our own address (for the return pages). */
    async checkout(uid, email, customerId, site) {
      if (!env.STRIPE_PRICE_ID) throw new PublicError(503, 'Payments are not set up on this site yet.');
      const session = await client().checkout.sessions.create({
        mode: 'subscription',
        line_items: [{ price: env.STRIPE_PRICE_ID, quantity: 1 }],
        client_reference_id: uid,
        metadata: { uid },
        subscription_data: { metadata: { uid } },
        ...(customerId ? { customer: customerId } : email ? { customer_email: email } : {}),
        allow_promotion_codes: true,
        success_url: `${site}/success.html?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${site}/cancel.html`,
      });
      return session.url;
    },
    /** Stripe's billing portal (cancel, change card, invoices). */
    async portal(customerId, site) {
      const s = await client().billingPortal.sessions.create({ customer: customerId, return_url: `${site}/dashboard` });
      return s.url;
    },
    /** Check Stripe's signature on a webhook (raw body!) and return the event; throws if it doesn't match. */
    async parseWebhook(rawBody, signature) {
      if (!env.STRIPE_WEBHOOK_SECRET) throw new Error('webhook secret not set');
      return client().webhooks.constructEventAsync(rawBody, signature, env.STRIPE_WEBHOOK_SECRET);
    },
  };
}

// POST /api/stripe-webhook: a thin wrapper; the real code is in server/stripe-webhook.js. Services are built on first use.
import { handler } from '../../server/stripe-webhook.js';
import { realDeps } from '../../server/deps.js';

let run = null;
export default async (req, context) => (run ||= handler(realDeps()))(req, context);

export const config = { path: '/api/stripe-webhook', method: ['POST'] };

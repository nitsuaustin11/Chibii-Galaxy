// GET /api/me: a thin wrapper; the real code is in server/me.js. Services are built on first use.
import { handler } from '../../server/me.js';
import { realDeps } from '../../server/deps.js';

let run = null;
export default async (req, context) => (run ||= handler(realDeps()))(req, context);

export const config = { path: '/api/me', method: ['GET'] };

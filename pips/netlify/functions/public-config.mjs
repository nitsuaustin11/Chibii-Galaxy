// GET /api/public-config: a thin wrapper; the real code is in server/public-config.js. Services are built on first use.
import { handler } from '../../server/public-config.js';
import { realDeps } from '../../server/deps.js';

let run = null;
export default async (req, context) => (run ||= handler(realDeps()))(req, context);

export const config = { path: '/api/public-config', method: ['GET'] };

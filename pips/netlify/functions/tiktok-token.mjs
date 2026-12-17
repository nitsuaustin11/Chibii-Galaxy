// POST /api/tiktok-token: a thin wrapper; the real code is in server/tiktok-token.js. Services are built on first use.
import { handler } from '../../server/tiktok-token.js';
import { realDeps } from '../../server/deps.js';

let run = null;
export default async (req, context) => (run ||= handler(realDeps()))(req, context);

export const config = { path: '/api/tiktok-token', method: ['POST'] };

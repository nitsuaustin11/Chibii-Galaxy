// POST /api/overlay-token: a thin wrapper; the real code is in server/overlay-token.js. Services are built on first use.
import { handler } from '../../server/overlay-token.js';
import { realDeps } from '../../server/deps.js';

let run = null;
export default async (req, context) => (run ||= handler(realDeps()))(req, context);

export const config = { path: '/api/overlay-token', method: ['POST'] };

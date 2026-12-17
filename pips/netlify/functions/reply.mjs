// POST /api/reply: a thin wrapper; the real code is in server/reply.js. Services are built on first use.
import { handler } from '../../server/reply.js';
import { realDeps } from '../../server/deps.js';

let run = null;
export default async (req, context) => (run ||= handler(realDeps()))(req, context);

export const config = { path: '/api/reply', method: ['POST'] };

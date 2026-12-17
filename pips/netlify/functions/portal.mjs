// POST /api/portal: a thin wrapper; the real code is in server/portal.js. Services are built on first use.
import { handler } from '../../server/portal.js';
import { realDeps } from '../../server/deps.js';

let run = null;
export default async (req, context) => (run ||= handler(realDeps()))(req, context);

export const config = { path: '/api/portal', method: ['POST'] };

// POST /api/overlay: a thin wrapper; the real code is in server/overlay.js. Services are built on first use.
import { handler } from '../../server/overlay.js';
import { realDeps } from '../../server/deps.js';

let run = null;
export default async (req, context) => (run ||= handler(realDeps()))(req, context);

export const config = { path: '/api/overlay', method: ['POST'] };

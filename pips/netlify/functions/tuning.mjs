// GET and PUT /api/tuning: a thin wrapper; the real code is in server/tuning.js. Services are built on first use.
import { handler } from '../../server/tuning.js';
import { realDeps } from '../../server/deps.js';

let run = null;
export default async (req, context) => (run ||= handler(realDeps()))(req, context);

export const config = { path: '/api/tuning', method: ["GET", "PUT"] };

// Every API endpoint, in one list (the dev server uses it; each Netlify function file wraps one of these).
import * as publicConfig from './public-config.js';
import * as me from './me.js';
import * as config from './config.js';
import * as overlayToken from './overlay-token.js';
import * as checkout from './checkout.js';
import * as portal from './portal.js';
import * as stripeWebhook from './stripe-webhook.js';
import * as overlay from './overlay.js';
import * as reply from './reply.js';
import * as replyTest from './reply-test.js';
import * as tiktokToken from './tiktok-token.js';
import * as tuning from './tuning.js';

export const ROUTES = {
  '/api/public-config': { methods: ['GET'], handler: publicConfig.handler },
  '/api/me': { methods: ['GET'], handler: me.handler },
  '/api/config': { methods: ['PUT'], handler: config.handler },
  '/api/overlay-token': { methods: ['POST'], handler: overlayToken.handler },
  '/api/checkout': { methods: ['POST'], handler: checkout.handler },
  '/api/portal': { methods: ['POST'], handler: portal.handler },
  '/api/stripe-webhook': { methods: ['POST'], handler: stripeWebhook.handler },
  '/api/overlay': { methods: ['POST'], handler: overlay.handler },
  '/api/reply': { methods: ['POST'], handler: reply.handler },
  '/api/reply-test': { methods: ['POST'], handler: replyTest.handler },
  '/api/tiktok-token': { methods: ['POST'], handler: tiktokToken.handler },
  '/api/tuning': { methods: ['GET', 'PUT'], handler: tuning.handler },
};

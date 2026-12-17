// GET /api/public-config: ONLY public values the browser may see (Firebase web settings name the project;
// they are not secrets). Never add a secret here.
import { endpoint } from './http.js';

export function handler(deps) {
  return endpoint('GET', async () => {
    const e = deps.env || {};
    const firebase = e.PUBLIC_FIREBASE_API_KEY && e.PUBLIC_FIREBASE_PROJECT_ID
      ? {
        apiKey: String(e.PUBLIC_FIREBASE_API_KEY),
        authDomain: String(e.PUBLIC_FIREBASE_AUTH_DOMAIN || `${e.PUBLIC_FIREBASE_PROJECT_ID}.firebaseapp.com`),
        projectId: String(e.PUBLIC_FIREBASE_PROJECT_ID),
        appId: String(e.PUBLIC_FIREBASE_APP_ID || ''),
      }
      : null;
    return {
      firebase,
      devAuth: false,
      price: { label: String(e.PUBLIC_PRICE_LABEL || '$9.99 / month').slice(0, 60) },
      billing: !!(e.STRIPE_SECRET_KEY && e.STRIPE_PRICE_ID),
    };
  });
}

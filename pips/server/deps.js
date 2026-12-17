// Builds the REAL services for the Netlify functions, only when an endpoint first needs them.
// Everything is loaded with dynamic import(), so loading a function never needs a secret, and the
// public-config endpoint works even before Firebase or Stripe are set up.
import { PublicError } from './http.js';

/** An object whose async methods build the real thing on first use (and try again if that failed). */
function lazy(make) {
  let pending = null;
  const get = () => {
    if (!pending) pending = make().catch((e) => { pending = null; throw e; });
    return pending;
  };
  return new Proxy({}, { get: (_, name) => async (...args) => (await get())[name](...args) });
}

let firebaseApp = null;
async function firebase(env) {
  if (firebaseApp) return firebaseApp;
  if (!env.FIREBASE_SERVICE_ACCOUNT) throw new PublicError(503, 'Accounts are not set up on this site yet.');
  let account;
  try {
    account = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT);
  } catch {
    throw new PublicError(503, 'Accounts are not set up correctly on this site yet.');
  }
  const { initializeApp, getApps, cert } = await import('firebase-admin/app');
  firebaseApp = getApps().find((a) => a.name === 'pips') || initializeApp({ credential: cert(account), projectId: account.project_id }, 'pips');
  return firebaseApp;
}

let cached = null;
/** The real services: { db, auth, billing, ai, euler, now, env }. */
export function realDeps(env = process.env) {
  if (cached) return cached;
  cached = {
    env,
    now: () => Date.now(),
    db: lazy(async () => {
      const { getFirestore } = await import('firebase-admin/firestore');
      const { firestoreDb } = await import('./db.js');
      const fs = getFirestore(await firebase(env));
      try { fs.settings({ ignoreUndefinedProperties: true }); } catch {} // only allowed once
      return firestoreDb(fs);
    }),
    auth: lazy(async () => {
      const { getAuth } = await import('firebase-admin/auth');
      const auth = getAuth(await firebase(env));
      return {
        async verify(idToken) {
          const d = await auth.verifyIdToken(idToken);
          return { uid: d.uid, email: d.email || '', emailVerified: d.email_verified === true };
        },
      };
    }),
    billing: lazy(async () => (await import('./billing.js')).createBilling(env)),
    ai: lazy(async () => (await import('./ai.js')).createAi(env)),
    euler: lazy(async () => (await import('./euler.js')).createEuler(env)),
  };
  return cached;
}

// Sign-in for the dashboard.
// Real site: Firebase Auth (Google, or email + password). The Firebase web settings come from our server at run time
// (they only name the project; they are not secret keys).
// Local test mode (only when the server says so and Firebase isn't set up): sign in with just an email. The server
// only accepts that kind of sign-in when it runs on the owner's own computer.
import { publicConfig } from './api.js';

const DEV_KEY = 'sb-dev-email';
const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]{1,64}@[A-Za-z0-9.-]{1,190}\.[A-Za-z]{2,24}$/;

let mode = 'none'; // 'firebase' | 'dev' | 'none'
let fb = null; // { auth, mod } once Firebase is loaded
let current = null; // { uid, email, name }
let ready = null;
const listeners = new Set();

function emit() {
  for (const cb of listeners) {
    try { cb(current); } catch { /* one bad listener shouldn't stop the rest */ }
  }
}

function problem(message) {
  return new Error(message);
}

/** Firebase's error codes, said in plain English. */
function friendly(err) {
  const code = String(err?.code || '');
  const map = {
    'auth/invalid-email': 'That email address doesn’t look right.',
    'auth/invalid-credential': 'That email and password don’t match. Try again or reset your password.',
    'auth/wrong-password': 'That email and password don’t match. Try again or reset your password.',
    'auth/user-not-found': 'There is no account with that email yet. Create one instead?',
    'auth/email-already-in-use': 'There is already an account with that email. Try signing in.',
    'auth/weak-password': 'Please use a password with at least 8 characters.',
    'auth/missing-password': 'Please type your password.',
    'auth/too-many-requests': 'Too many tries. Please wait a few minutes and try again.',
    'auth/popup-closed-by-user': 'The Google window was closed before signing in.',
    'auth/cancelled-popup-request': 'The Google window was closed before signing in.',
    'auth/popup-blocked': 'Your browser blocked the Google window. Please allow pop-ups for this site and try again.',
    'auth/network-request-failed': 'We couldn’t reach the sign-in service. Check your connection.',
    'auth/unauthorized-domain': 'Sign-in isn’t switched on for this web address yet.',
  };
  return problem(map[code] || 'Sign-in didn’t work. Please try again.');
}

function checkEmail(email) {
  const e = String(email || '').trim();
  if (!EMAIL_RE.test(e) || e.length > 254) throw problem('Please enter a valid email address.');
  return e;
}

/**
 * Get sign-in ready. Returns { mode: 'firebase' | 'dev' | 'none', config } where config is the public site settings.
 * Throws a friendly Error if our server can't be reached.
 */
export function initAuth() {
  if (ready) return ready;
  ready = (async () => {
    const config = await publicConfig();
    const f = config && typeof config.firebase === 'object' ? config.firebase : null;
    if (f && typeof f.apiKey === 'string' && typeof f.authDomain === 'string' && typeof f.projectId === 'string') {
      const [appMod, authMod] = await Promise.all([import('firebase/app'), import('firebase/auth')]);
      const app = appMod.initializeApp({ apiKey: f.apiKey, authDomain: f.authDomain, projectId: f.projectId, appId: f.appId });
      const auth = authMod.getAuth(app);
      fb = { auth, mod: authMod };
      mode = 'firebase';
      await new Promise((resolve) => {
        let first = true;
        authMod.onAuthStateChanged(auth, (u) => {
          current = u ? { uid: u.uid, email: u.email || '', name: u.displayName || '' } : null;
          emit();
          if (first) { first = false; resolve(); }
        });
      });
    } else if (config && config.devAuth === true) {
      mode = 'dev';
      const saved = sessionStorage.getItem(DEV_KEY);
      current = saved && EMAIL_RE.test(saved) ? { uid: `dev:${saved}`, email: saved, name: '' } : null;
      emit();
    } else {
      mode = 'none';
    }
    return { mode, config };
  })().catch((err) => {
    ready = null; // let the page try again later
    throw err;
  });
  return ready;
}

/** Call cb(user or null) now and whenever the person signs in or out. Returns a function that stops listening. */
export function onUser(cb) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export const authMode = () => mode;
export const currentUser = () => current;

export async function signInGoogle() {
  if (mode !== 'firebase') throw problem('Google sign-in isn’t available here.');
  try {
    await fb.mod.signInWithPopup(fb.auth, new fb.mod.GoogleAuthProvider());
  } catch (err) {
    throw friendly(err);
  }
}

/** Email sign-in. In local test mode only the email is used. */
export async function signInEmail(email, pw) {
  const e = checkEmail(email);
  if (mode === 'dev') {
    sessionStorage.setItem(DEV_KEY, e);
    current = { uid: `dev:${e}`, email: e, name: '' };
    emit();
    return;
  }
  if (mode !== 'firebase') throw problem('Sign-in isn’t set up yet.');
  if (typeof pw !== 'string' || !pw) throw problem('Please type your password.');
  try {
    await fb.mod.signInWithEmailAndPassword(fb.auth, e, pw);
  } catch (err) {
    throw friendly(err);
  }
}

export async function signUpEmail(email, pw) {
  const e = checkEmail(email);
  if (mode === 'dev') return signInEmail(e);
  if (mode !== 'firebase') throw problem('Sign-in isn’t set up yet.');
  if (typeof pw !== 'string' || pw.length < 8) throw problem('Please use a password with at least 8 characters.');
  if (pw.length > 128) throw problem('That password is too long.');
  try {
    await fb.mod.createUserWithEmailAndPassword(fb.auth, e, pw);
  } catch (err) {
    throw friendly(err);
  }
}

export async function resetPassword(email) {
  const e = checkEmail(email);
  if (mode !== 'firebase') throw problem('Password reset isn’t available in local test mode.');
  try {
    await fb.mod.sendPasswordResetEmail(fb.auth, e);
  } catch (err) {
    // don't reveal whether an account exists for this email
    if (err?.code === 'auth/user-not-found') return;
    throw friendly(err);
  }
}

export async function signOut() {
  if (mode === 'dev') {
    sessionStorage.removeItem(DEV_KEY);
    current = null;
    emit();
    return;
  }
  if (mode === 'firebase') await fb.mod.signOut(fb.auth);
}

/** The login token our server checks (or null when signed out). Fresh tokens are fetched automatically. */
export async function idToken() {
  if (mode === 'dev') return current ? `dev:${current.email}` : null;
  if (mode === 'firebase' && fb.auth.currentUser) {
    try {
      return await fb.auth.currentUser.getIdToken();
    } catch {
      return null;
    }
  }
  return null;
}

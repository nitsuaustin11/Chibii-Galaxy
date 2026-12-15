import fs from 'node:fs';
import path from 'node:path';
import { LocalJsonStore } from './LocalJsonStore.js';
import { FirestoreStore } from './FirestoreStore.js';

/** Use Firestore when a service-account key is configured, otherwise the local JSON file.
 *  The key can be pasted whole into FIREBASE_SERVICE_ACCOUNT_JSON (hosted), or be a file (FIREBASE_SERVICE_ACCOUNT). */
export async function createStore({ appDir }) {
  const pasted = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (pasted) {
    try {
      const store = await FirestoreStore.create({ key: JSON.parse(pasted), projectId: process.env.FIREBASE_PROJECT_ID || undefined });
      return { store, warning: null };
    } catch (e) {
      return { store: new LocalJsonStore(path.join(appDir, 'data')), warning: `Firestore failed (${e.message}). Progress is NOT being saved permanently. Check the Firebase key you pasted.` };
    }
  }
  const keyPath = process.env.FIREBASE_SERVICE_ACCOUNT && path.resolve(appDir, process.env.FIREBASE_SERVICE_ACCOUNT);
  if (keyPath && fs.existsSync(keyPath)) {
    try {
      const store = await FirestoreStore.create({ serviceAccountPath: keyPath, projectId: process.env.FIREBASE_PROJECT_ID || undefined });
      return { store, warning: null };
    } catch (e) {
      return { store: new LocalJsonStore(path.join(appDir, 'data')), warning: `Firestore failed (${e.message}); using the local file instead.` };
    }
  }
  const warning = keyPath ? `No Firebase key at ${keyPath}; using the local file.` : null;
  return { store: new LocalJsonStore(path.join(appDir, 'data')), warning };
}

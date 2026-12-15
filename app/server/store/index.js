import fs from 'node:fs';
import path from 'node:path';
import { LocalJsonStore } from './LocalJsonStore.js';
import { FirestoreStore } from './FirestoreStore.js';

/** Use Firestore when a service-account key is configured, otherwise the local JSON file. */
export async function createStore({ appDir }) {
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

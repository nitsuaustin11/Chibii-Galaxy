import { Store, safeId } from './Store.js';

/**
 * Firestore via the Firebase Admin SDK (server side, so no security rules or logins needed:
 * the service-account key is what grants access, and it never leaves this computer).
 */
export class FirestoreStore extends Store {
  static async create({ serviceAccountPath, key: given, projectId }) {
    const { initializeApp, cert, getApps } = await import('firebase-admin/app');
    const { getFirestore } = await import('firebase-admin/firestore');
    const fs = await import('node:fs/promises');
    const key = given || JSON.parse(await fs.readFile(serviceAccountPath, 'utf8'));
    const app = getApps()[0] || initializeApp({ credential: cert(key), projectId: projectId || key.project_id });
    const db = getFirestore(app);
    db.settings({ ignoreUndefinedProperties: true });
    // fail fast if the key or project is wrong
    await db.collection('streamers').limit(1).get();
    return new FirestoreStore(db, projectId || key.project_id);
  }

  constructor(db, projectId) {
    super();
    this.db = db;
    this.projectId = projectId;
  }

  get label() { return `Firestore (${this.projectId})`; }

  streamerDoc(s) { return this.db.collection('streamers').doc(safeId(s)); }
  viewers(s) { return this.streamerDoc(s).collection('viewers'); }

  async loadStreamer(s) {
    const snap = await this.streamerDoc(s).get();
    return snap.exists ? snap.data() : null;
  }

  async loadViewer(s, id) {
    const snap = await this.viewers(s).doc(safeId(id)).get();
    return snap.exists ? snap.data() : null;
  }

  async topViewers(s, n) {
    const q = await this.viewers(s).orderBy('lifetimeSprites', 'desc').limit(n).get();
    return q.docs.map((d) => d.data());
  }

  async save(s, profiles, meta) {
    // Firestore batches hold up to 500 writes
    const chunks = [];
    for (let i = 0; i < profiles.length; i += 450) chunks.push(profiles.slice(i, i + 450));
    if (!chunks.length) chunks.push([]);
    for (const [i, chunk] of chunks.entries()) {
      const batch = this.db.batch();
      for (const p of chunk) batch.set(this.viewers(s).doc(safeId(p.id)), p);
      if (i === 0 && meta) batch.set(this.streamerDoc(s), { ...meta, streamer: s }, { merge: true });
      await batch.commit();
    }
  }

  async wipe(s) {
    const col = this.viewers(s);
    for (;;) {
      const page = await col.limit(400).get();
      if (page.empty) break;
      const batch = this.db.batch();
      page.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
    await this.streamerDoc(s).delete();
  }
}

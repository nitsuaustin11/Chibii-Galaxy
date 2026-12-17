// The tiny database interface the endpoints use, with two versions:
//   firestoreDb(firestore)  the real one (Firestore, through Firebase Admin, server only)
//   memoryDb({ file })      a pretend one for the dev server and tests (optionally saved to a JSON file)
// Interface (paths look like "users/abc"):
//   get(path) -> data | null
//   set(path, data, { merge })
//   create(path, data) -> true if made, false if it already existed
//   del(path)
//   hit(key, limit, windowMs, now) -> { ok, count }   counts one use in a time window (rate limits)
import fs from 'node:fs';
import path from 'node:path';

const PATH = /^(users|tokens|customers|limits|tuning)\/[A-Za-z0-9_:.-]{1,160}$/;

/** Only allow the few collections we use, with plain document ids (no "/" tricks). */
export function checkPath(p) {
  if (typeof p !== 'string' || !PATH.test(p)) throw new Error('bad database path');
  return p;
}

/** Fixed-window counter: shared by both versions so they behave the same. */
function nextCount(doc, windowMs, now) {
  if (!doc || typeof doc.windowStart !== 'number' || now - doc.windowStart >= windowMs || now < doc.windowStart) {
    return { count: 1, windowStart: now };
  }
  return { count: (doc.count || 0) + 1, windowStart: doc.windowStart };
}

// ---------------------------------------------------------------- Firestore
export function firestoreDb(firestore) {
  const ref = (p) => firestore.doc(checkPath(p));
  return {
    async get(p) {
      const snap = await ref(p).get();
      return snap.exists ? snap.data() : null;
    },
    async set(p, data, { merge = false } = {}) {
      await ref(p).set(data, { merge });
    },
    async create(p, data) {
      try {
        await ref(p).create(data);
        return true;
      } catch (e) {
        if (e && (e.code === 6 || /already exists/i.test(String(e.message)))) return false;
        throw e;
      }
    },
    async del(p) {
      await ref(p).delete();
    },
    async hit(key, limit, windowMs, now) {
      const r = ref(`limits/${key}`);
      // A transaction, so two requests at the same moment can't both slip under the limit.
      return firestore.runTransaction(async (tx) => {
        const snap = await tx.get(r);
        const next = nextCount(snap.exists ? snap.data() : null, windowMs, now);
        // expireAt lets a Firestore TTL policy clean old counters up (see SECURITY.md)
        tx.set(r, { ...next, expireAt: new Date(next.windowStart + windowMs) });
        return { ok: next.count <= limit, count: next.count };
      });
    },
  };
}

// ---------------------------------------------------------------- pretend (memory / JSON file)
export function memoryDb({ file = '' } = {}) {
  let data = {};
  if (file) {
    try {
      data = JSON.parse(fs.readFileSync(file, 'utf8')) || {};
    } catch {
      data = {};
    }
  }
  const save = () => {
    if (!file) return;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(data, null, 2), { mode: 0o600 });
  };
  const copy = (v) => (v == null ? null : JSON.parse(JSON.stringify(v)));
  const mergeDeep = (a, b) => {
    const out = { ...(a && typeof a === 'object' ? a : {}) };
    for (const [k, v] of Object.entries(b)) {
      out[k] = v && typeof v === 'object' && !Array.isArray(v) && out[k] && typeof out[k] === 'object' && !Array.isArray(out[k]) ? mergeDeep(out[k], v) : v;
    }
    return out;
  };
  return {
    data: () => data,
    async get(p) {
      return copy(data[checkPath(p)]);
    },
    async set(p, value, { merge = false } = {}) {
      checkPath(p);
      data[p] = merge ? mergeDeep(data[p], copy(value)) : copy(value);
      save();
    },
    async create(p, value) {
      checkPath(p);
      if (data[p]) return false;
      data[p] = copy(value);
      save();
      return true;
    },
    async del(p) {
      delete data[checkPath(p)];
      save();
    },
    async hit(key, limit, windowMs, now) {
      const p = checkPath(`limits/${key}`);
      const next = nextCount(data[p], windowMs, now);
      data[p] = next;
      save();
      return { ok: next.count <= limit, count: next.count };
    },
  };
}

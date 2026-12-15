// Storage interface. Two implementations:
//   FirestoreStore  - Firebase Firestore (production)
//   LocalJsonStore  - a JSON file under app/data/ (works with no setup, for testing)
//
// Data layout (same in both):
//   streamers/{streamer}                    { totalSprites, villainDamage, players, updatedAt }
//   streamers/{streamer}/viewers/{viewerId} a viewer profile (see engine/profile.js)
//
// Every viewer is a plain data object keyed by their TikTok user id. No logins.

/** @interface */
export class Store {
  /** @returns {Promise<object|null>} */ async loadStreamer(_streamer) { throw new Error('not implemented'); }
  /** @returns {Promise<object|null>} */ async loadViewer(_streamer, _id) { throw new Error('not implemented'); }
  /** @returns {Promise<object[]>} highest lifetimeSprites first */ async topViewers(_streamer, _n) { throw new Error('not implemented'); }
  /** Save changed viewers and (optionally) streamer meta. */ async save(_streamer, _profiles, _meta) { throw new Error('not implemented'); }
  /** Delete all saved data for a streamer (used by the control panel's test reset). */ async wipe(_streamer) { throw new Error('not implemented'); }
  get label() { return 'store'; }
}

/** Streamer usernames become document ids / file names, so keep them safe. */
export const safeId = (s) => String(s).toLowerCase().replace(/[^a-z0-9._-]/g, '_').slice(0, 120) || '_';

// A viewer's saved progression: a plain data object, one per TikTok user, no login.
// This exact shape is what gets written to Firestore (or the local JSON file).

export const PROFILE_VERSION = 1;

const zeroCounts = () => ({
  likes: 0,
  comments: 0,
  validComments: 0,
  shares: 0,
  gifts: 0,
  diamonds: 0,
  watchMinutes: 0,
  upgradesUsed: 0,
});

export function newProfile(user, now = Date.now()) {
  return {
    v: PROFILE_VERSION,
    id: user.id, // stable TikTok user id when available, else the @handle
    handle: user.handle || '',
    nickname: user.nickname || user.handle || 'viewer',
    avatar: user.avatar || '',
    firstSeen: now,
    lastSeen: now,
    idleFrom: now, // start of the idle time not yet paid
    following: false,

    // currencies
    sprites: 0, // this evolution
    lifetimeSprites: 0,
    upgradeStones: 0,
    evolutionStones: 0,
    evolutionCount: 0,

    // upgrade levels (reset on evolution)
    levels: { like: 0, idle: 0, share: 0 },
    // permanent bonuses from evolution choices (never reset)
    bonuses: { likeBase: 1, idleBase: 1, shareMult: 1, combo: 0, startStones: 0 },

    // power stones (never reset). powerEarned counts every stone ever made per tier (for achievements)
    power: { generic: 0, common: 0, rare: 0, epic: 0, legendary: 0 },
    powerEarned: { generic: 0, common: 0, rare: 0, epic: 0, legendary: 0 },
    powerSpriteRemainder: 0,

    // counts: this evolution ("run") and lifetime ("life")
    run: zeroCounts(),
    life: zeroCounts(),
    best: { combo: 1 },

    // milestone progress (run-scoped unless noted)
    milestones: {
      likeNext: 0, // filled on first like
      likeStep: 0,
      likeStones: 0,
      commentProgress: 0,
      commentStones: 0,
      shareProgress: 0,
      lastShareStoneAt: 0,
    },

    // watch streak
    watch: { streakStart: now, lastActive: now, minutesCredited: 0 },

    achievements: {}, // { [achievementId]: unlockedAtMs } never reset
  };
}

/** Fill in any fields missing from an older saved object, so old saves keep working. */
export function upgradeProfile(saved, user) {
  const base = newProfile(user || { id: saved.id, handle: saved.handle, nickname: saved.nickname });
  const out = { ...base, ...saved };
  for (const key of ['levels', 'bonuses', 'power', 'powerEarned', 'run', 'life', 'best', 'milestones', 'watch']) {
    out[key] = { ...base[key], ...(saved[key] || {}) };
  }
  out.achievements = { ...(saved.achievements || {}) };
  out.v = PROFILE_VERSION;
  return out;
}

export function resetRunCounts(p) {
  p.run = zeroCounts();
}

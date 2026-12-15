// Achievements: one-time, never reset (austin's firm rule), each worth +1 upgrade stone.
// They are checked against LIFETIME counts so evolving can't farm them.
// The old design had 173; this list rebuilds the categories from the design doc.
// GUESS: exact thresholds per category. Add, remove or rename rows freely: ids must stay stable
// once viewers have earned them, because the id is what gets saved.

const fmt = (n) => (n >= 1e6 ? `${n / 1e6}M` : n >= 1e3 ? `${n / 1e3}K` : String(n));

const series = (prefix, label, values, get) =>
  values.map((v) => ({ id: `${prefix}_${v}`, name: `${label} ${fmt(v)}`, test: (p) => get(p) >= v }));

export const ACHIEVEMENTS = [
  ...series('sprites', 'Collected', [100, 1_000, 10_000, 50_000, 100_000, 250_000, 500_000, 1_000_000, 2_000_000], (p) => p.lifetimeSprites),
  ...series('likes', 'Tapped', [50, 100, 500, 1_000, 2_500, 5_000, 10_000, 25_000, 50_000, 100_000], (p) => p.life.likes),
  ...series('comments', 'Chatty', [1, 10, 50, 100, 250, 500, 1_000, 5_000, 10_000], (p) => p.life.validComments),
  ...series('shares', 'Shared', [1, 5, 10, 25, 50, 100], (p) => p.life.shares),
  ...series('gifts', 'Gifted', [1, 10, 50, 100], (p) => p.life.gifts),
  ...series('evolve', 'Evolved', [1, 2, 5, 7, 10], (p) => p.evolutionCount),
  ...series('upgrades', 'Upgraded', [1, 10, 50, 100, 250], (p) => p.life.upgradesUsed),
  ...series('watch', 'Stayed', [1, 10, 30, 60, 180, 600], (p) => p.life.watchMinutes).map((a) => ({ ...a, name: a.name.replace(/Stayed (\S+)/, 'Stayed $1 min') })),
  ...['generic', 'common', 'rare', 'epic', 'legendary'].flatMap((tier) =>
    series(`power_${tier}`, `${tier[0].toUpperCase()}${tier.slice(1)} stones`, [1, 10, 25, 50, 75], (p) => p.powerEarned?.[tier] || 0),
  ),
  ...series('combo', 'Combo', [2, 2.5, 3], (p) => p.best.combo).map((a) => ({ ...a, name: `Combo ${a.id.split('_')[1]}x` })),
  { id: 'follow', name: 'Became a follower', test: (p) => p.following },
];

// Meta achievements: for total achievements earned
for (const n of [10, 25, 50, 75, 100]) {
  ACHIEVEMENTS.push({ id: `meta_${n}`, name: `${n} achievements`, test: (p) => Object.keys(p.achievements).length >= n });
}

/** Returns newly earned achievements and records them on the profile. */
export function checkAchievements(profile, now = Date.now()) {
  const earned = [];
  // loop until stable so meta achievements can chain
  let changed = true;
  while (changed) {
    changed = false;
    for (const a of ACHIEVEMENTS) {
      if (profile.achievements[a.id]) continue;
      if (a.test(profile)) {
        profile.achievements[a.id] = now;
        earned.push(a);
        changed = true;
      }
    }
  }
  return earned;
}

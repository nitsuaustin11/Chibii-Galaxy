// Every tunable number in Chibi Galaxy lives here.
// Values come from the "Chibii Galaxy: notes on the old repo" design doc.
// Anything marked GUESS was not settled in the doc: change it freely.

export const GAME = {
  // ---------- Sprites earned per interaction ----------
  sprites: {
    comment: 10, // 10 x likeBase x like multiplier (no combo / share bonus)
    giftPerDiamond: 100, // 100 x like multiplier x diamonds
  },

  // ---------- Combo (per viewer, likes in the last 60 seconds) ----------
  combo: {
    windowMs: 60_000,
    // highest matching tier wins
    tiers: [
      { minLikes: 300, mult: 3 },
      { minLikes: 200, mult: 2.5 },
      { minLikes: 100, mult: 2 },
    ],
    // GUESS: "stones for holding a combo past one minute" -> +1 stone per full minute held at 2x or more
    stonePerMinuteHeld: 1,
  },

  // ---------- Like shout-outs on the chibi ----------
  // When one viewer sends `likes` taps within `windowMs`, the chibi pane shows their name and
  // the sprites those taps earned. The tally then starts over. Fast tappers keep adding to the
  // same shout-out until `minGapMs` has passed since their last one, so the screen isn't spammed.
  // GUESS: 100 likes in 5 minutes, at most one shout-out per viewer every 15 seconds.
  likeShoutout: { likes: 100, windowMs: 5 * 60_000, minGapMs: 15_000 },

  // ---------- Share boost ----------
  share: {
    baseMult: 2,
    baseDurationS: 10,
    // level 1 = 15s, level 2 = 20s, then +1s and +0.1x per level
    level1DurationS: 15,
    level2DurationS: 20,
    perLevelDurationS: 1,
    perLevelMult: 0.1,
  },

  // ---------- Idle ----------
  // Idle is paid when the viewer next interacts, for the seconds since their last interaction.
  // No cap (austin, 2026-12-15). Set capSeconds to a number of seconds to add one.
  idle: { minSeconds: 1, capSeconds: null },

  // ---------- Follow ----------
  follow: { idleMult: 2 },

  // ---------- Upgrade curves (1 stone per level) ----------
  upgrades: {
    like: { first: [0.5, 0.5, 0.4, 0.3, 0.3], mid: 0.2, midUntil: 100, late: 0.1 },
    // idle starts at 0 (austin's correction) and only pays after the first idle upgrade
    // GUESS: the doc says "stepping down from +0.4 to a +0.2 floor"; steps below are a guess
    idle: {
      first: [1, 1, 0.5, 0.5, 0.5, 0.5],
      steps: [
        { untilLevel: 20, inc: 0.4 },
        { untilLevel: 50, inc: 0.3 },
        { untilLevel: 100, inc: 0.2 },
      ],
      late: 0.1,
    },
  },

  // ---------- Earning upgrade stones ----------
  stones: {
    // Like milestones: first stone at 100 likes. GUESS: step grows by 100 after every 10 like stones.
    likeStepStart: 100,
    likeStepGrowth: 100,
    likeStonesPerTier: 10,
    // Comments: 6+ characters count, the same text only counts 10 times
    commentMinChars: 6,
    commentMaxRepeats: 10,
    commentsPerStoneEarly: 3,
    commentsPerStoneLate: 6,
    commentEarlyStoneCap: 100,
    // Shares: every 3 shares, at most once per minute
    sharesPerStone: 3,
    shareStoneCooldownMs: 60_000,
    // Watch time: +1 per consecutive minute active, streak breaks after 1.5 min with no interaction
    watchStreakBreakMs: 90_000,
    // Gifts
    perDiamond: 1,
    // Achievements
    perAchievement: 1,
  },

  // ---------- Evolution (rebirth) ----------
  evolution: {
    requiredSprites: 1_000_000,
    // 1 evolution stone per 1M sprites, to 0.1 precision (1.43M = 1.4)
    spritesPerStone: 1_000_000,
    choices: {
      like: { label: 'Like power', perStone: 1 }, // likeBase += stones
      idle: { label: 'Idle power', perStone: 1 }, // idleBase += stones
      share: { label: 'Share boost', perStoneMult: 1.25 }, // share boost x1.25 per stone
      combo: { label: 'Combo', perStone: 0.5 }, // +0.5 per stone to the active combo tiers
      stones: { label: 'Starting stones', perStone: 100 }, // +100 starting upgrade stones per stone
    },
    // Unspent upgrade stones reset to your "starting stones" on evolution (confirmed by austin)
    resetUnspentStones: true,
  },

  // ---------- Power stones ----------
  power: {
    spritesPerGeneric: 100,
    convertAt: 100,
    tiers: ['generic', 'common', 'rare', 'epic', 'legendary'],
    score: { generic: 1, common: 100, rare: 10_000, epic: 1_000_000, legendary: 100_000_000 },
  },

  // ---------- The villains (stream-wide) ----------
  // austin (2026-12-15): the middle of the field is a villain everyone attacks. Every sprite anyone earns is
  // a hit; each villain has the HP from hpTiers. When it's gone: K.O., then the next villain after 5s.
  // After the last one, round 2 starts with the first again. (Key kept as centralChibi so old saves work.)
  centralChibi: {
    // austin (2026-12-15): villains 1-5 have 1,000 HP, 6-10 have 5,000, every one after that 10,000
    // (also in round 2 and later). [how many villains, HP each]; the last tier goes on forever.
    hpTiers: [[5, 1_000], [5, 5_000], [Infinity, 10_000]],
    // Names are GUESSes; the looks are in web/js/three/parts.js (VILLAINS), one per name, same order.
    stages: [
      'Grumble', 'Sir Sulk', 'Pouty Puff', 'Hexie', 'Snarl', 'Baron Boo', 'Thornbun', 'Gloomcap', 'Captain Cranky', 'Frostfang',
      'Mudmuffin', 'Spitespark', 'Duchess Drizzle', 'Grizzlefang', 'Count Crumb', 'Bogbelly', 'Jinx', 'Lord Lurk', 'Rumblehorn', 'King Grumpus',
    ],
  },

  // ---------- Viewer levels (each viewer's own chibi) ----------
  // Level = 1 + lifetime sprites / spritesPerLevel (linear). Every level unlocks a new look for the
  // viewer's chibi. Separate from #evolve (rebirth). GUESS: 1,000 sprites per level.
  viewerLevels: { spritesPerLevel: 1_000 },

  // ---------- Room heat (stream-wide likes per minute, from rules.txt) ----------
  // GUESS on names; thresholds from rules.txt
  roomHeat: [
    { name: 'Cozy', minLpm: 0 },
    { name: 'Lively', minLpm: 100 },
    { name: 'Buzzing', minLpm: 1_000 },
    { name: 'Party!', minLpm: 10_000 },
  ],

  // ---------- Rate bars ----------
  rates: {
    // how many one-second slices the windows get for their animated history
    historySeconds: 30,
    // how many recently active viewers' chibi buddies can be on the island at once (the field grows at 25/50/100)
    meadowFriends: 100,
    // austin: a chibi leaves the field 30s after its viewer's last like/comment/share/follow/gift (watching doesn't count)
    fieldLeaveMs: 30_000,
    // One viewer's own sprites-per-minute bar (spotlight + keeper card). GUESS on names and thresholds:
    // 60/min is about one tap a second, 600/min about ten.
    viewerSpmTiers: [
      { name: 'Sprinkle', at: 0 },
      { name: 'Shower', at: 60 },
      { name: 'Downpour', at: 300 },
      { name: 'Rainbow', at: 1_500 },
      { name: 'Starstorm', at: 6_000 },
    ],
    // Sprites-per-minute bar: 5 tiers. GUESS on names and thresholds.
    spmTiers: [
      { name: 'Sprinkle', at: 0 },
      { name: 'Shower', at: 1_000 },
      { name: 'Downpour', at: 10_000 },
      { name: 'Rainbow', at: 100_000 },
      { name: 'Starstorm', at: 1_000_000 },
    ],
  },

  // ---------- Display ----------
  leaderboardSize: 10,
  // Profile view: shows a random recently-seen viewer, switching every few seconds
  profileCards: { recentMs: 10 * 60_000, max: 25 },
  // How long a #profile request keeps that viewer on the spotlight card
  spotlightHoldMs: 15_000,
  feedSize: 40,
  saveEveryMs: 5_000,
  // Firestore's free plan allows 20,000 writes a day; saving each changed viewer every 30s keeps a long, busy
  // stream inside it. Nothing is lost on restarts or updates: the server saves when it shuts down.
  saveEveryMsFirestore: 30_000,
};

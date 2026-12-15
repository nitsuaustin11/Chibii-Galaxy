// The game engine. Takes normalized interaction events, updates viewer profiles,
// and emits "fx" notifications for the on-screen windows. Every event is processed
// (no dropping of like bursts, which was a bug in the old rewrite).
import { EventEmitter } from 'node:events';
import { GAME } from '../config/game.js';
import { newProfile, upgradeProfile, resetRunCounts } from './profile.js';
import { checkAchievements } from './achievements.js';
import {
  likeMultiplier,
  idleMultiplier,
  shareBoost,
  comboMultiplier,
  evolutionStonesFor,
  powerScore,
  centralStage,
  viewerLevel,
  roomHeat,
} from './math.js';

const r1 = (n) => Math.round(n * 10) / 10;

/** Which tier a rate is in, and how far toward the next tier (0..1). tiers: [{ name, at }] ascending. */
export function tierFor(value, tiers) {
  let index = 0;
  tiers.forEach((t, i) => { if (value >= t.at) index = i; });
  const cur = tiers[index], next = tiers[index + 1];
  const progress = next ? (value - cur.at) / (next.at - cur.at) : 1;
  return { index, name: cur.name, at: cur.at, nextAt: next ? next.at : null, progress: Math.max(0, Math.min(1, progress)), tiers: tiers.map((t) => ({ name: t.name, at: t.at })) };
}

export class GameEngine extends EventEmitter {
  /** @param {{store: import('../store/Store.js').Store, now?: () => number}} opts */
  constructor({ store, now = () => Date.now(), saveEveryMs = GAME.saveEveryMs }) {
    super();
    this.store = store;
    this.saveEveryMs = saveEveryMs;
    this.now = now;
    this.streamer = null;
    this.profiles = new Map(); // id -> profile
    this.transient = new Map(); // id -> per-session, unsaved state
    this.chains = new Map(); // id -> promise chain, so one viewer's events run in order
    this.dirty = new Set();
    this.community = { totalSprites: 0, sessionSprites: 0, players: 0, villainDamage: 0 };
    this.communityDirty = false;
    this.likeLog = []; // [ts, count] for stream-wide likes per minute
    this.gainLog = []; // [ts, sprites, viewerId] for sprites per minute (stream-wide and per viewer)
    this.feed = [];
    this.spotlight = { id: null, holdUntil: 0 };
    this.lastStageIndex = 0;
    this.greeted = new Set();
    this.lastAct = new Map(); // viewer id -> their last real interaction (not just watching)
    this.saveTimer = null;
  }

  // ---------- lifecycle ----------

  async open(streamer) {
    await this.close();
    this.streamer = streamer;
    this.profiles.clear();
    this.transient.clear();
    this.chains.clear();
    this.dirty.clear();
    this.feed = [];
    this.likeLog = [];
    this.gainLog = [];
    this.spotlight = { id: null, holdUntil: 0 };
    this.greeted = new Set(); // viewers who got their welcome this stream
    this.lastAct = new Map();
    const meta = (await this.store.loadStreamer(streamer)) || {};
    // villainDamage: sprites thrown at villains since the villain fight began (2026-12-15). Older saves start
    // it at 0, so they meet the villains from the first one; the total sprites stay as they were.
    this.community = { totalSprites: meta.totalSprites || 0, sessionSprites: 0, players: meta.players || 0, villainDamage: meta.villainDamage || 0 };
    this.lastStageIndex = centralStage(this.community.villainDamage).index;
    // seed the leaderboard with the top saved viewers
    const top = await this.store.topViewers(streamer, 50);
    for (const p of top) this.profiles.set(p.id, upgradeProfile(p));
    this.saveTimer = setInterval(() => this.flush().catch((e) => console.error('[save]', e.message)), this.saveEveryMs);
    this.pushFeed({ kind: 'system', text: `Loaded save for @${streamer} (${top.length} top viewers)` });
    this.emit('changed');
  }

  async close() {
    if (this.saveTimer) clearInterval(this.saveTimer);
    this.saveTimer = null;
    if (this.streamer) await this.flush();
  }

  async flush() {
    if (!this.streamer) return;
    const ids = [...this.dirty];
    this.dirty.clear();
    const profiles = ids.map((id) => this.profiles.get(id)).filter(Boolean);
    const meta = this.communityDirty ? { totalSprites: this.community.totalSprites, villainDamage: this.community.villainDamage, players: this.community.players, updatedAt: this.now() } : null;
    this.communityDirty = false;
    if (!profiles.length && !meta) return;
    try {
      await this.store.save(this.streamer, profiles, meta);
    } catch (e) {
      // put them back so the next flush retries
      ids.forEach((id) => this.dirty.add(id));
      if (meta) this.communityDirty = true;
      throw e;
    }
  }

  // ---------- entry point ----------

  /** Queue one normalized event. See sources/EventSource.js for the event shape. */
  handle(ev) {
    if (!this.streamer) return Promise.resolve();
    if (!ev?.user?.id) return Promise.resolve();
    const id = String(ev.user.id);
    const prev = this.chains.get(id) || Promise.resolve();
    const next = prev
      .then(() => this.process(id, ev))
      .catch((e) => console.error('[engine]', e));
    this.chains.set(id, next);
    return next;
  }

  async getProfile(user) {
    const id = String(user.id);
    let p = this.profiles.get(id);
    if (!p) {
      const saved = await this.store.loadViewer(this.streamer, id);
      if (saved) p = upgradeProfile(saved, user);
      else {
        p = newProfile({ ...user, id }, this.now());
        this.community.players += 1;
        this.communityDirty = true;
      }
      this.profiles.set(id, p);
    }
    if (!this.transient.has(id)) {
      this.transient.set(id, { likeLog: [], shareUntil: 0, comboSince: 0, comboMinutesPaid: 0, commentTexts: new Map(), lastCombo: 1, tally: { since: 0, likes: 0, sprites: 0, lastShout: 0 } });
    }
    // keep display info fresh
    if (user.nickname) p.nickname = user.nickname;
    if (user.handle) p.handle = user.handle;
    if (user.avatar) p.avatar = user.avatar;
    return p;
  }

  async process(id, ev) {
    const now = ev.ts || this.now();
    const p = await this.getProfile(ev.user);
    const t = this.transient.get(id);

    // viewers who already followed before the stream still get the follower bonus, quietly
    if (ev.user?.following && !p.following) p.following = true;

    if (ev.type !== 'join') {
      this.payIdle(p, now);
      this.tickWatch(p, now);
    }

    switch (ev.type) {
      case 'like': {
        // first like this stream: the chibi panel shows a welcome card, then their chibi jumps in
        const fresh = !this.greeted.has(id);
        const isNew = fresh && p.life.likes === 0 && p.life.comments === 0 && p.life.gifts === 0;
        if (fresh) {
          this.greeted.add(id);
          this.fx({ kind: 'hello', user: this.userRef(p), isNew });
        }
        this.onLike(p, t, ev.count || 1, now);
        break;
      }
      case 'comment':
        this.onComment(p, t, ev.text || '', now);
        break;
      case 'share':
        this.onShare(p, t, now);
        break;
      case 'follow':
        this.onFollow(p);
        break;
      case 'gift':
        this.onGift(p, ev, now);
        break;
      case 'join':
        break;
      default:
        return;
    }

    if (ev.type !== 'join') {
      p.lastSeen = now;
      // any interaction (like, comment, share, follow, gift) puts their chibi on the field; just watching doesn't
      this.lastAct.delete(id);
      this.lastAct.set(id, now);
    }
    const earned = checkAchievements(p, now);
    for (const a of earned) {
      p.upgradeStones += GAME.stones.perAchievement;
      this.fx({ kind: 'achievement', user: this.userRef(p), name: a.name, count: Object.keys(p.achievements).length });
    }
    this.dirty.add(id);
    if (!(this.spotlight.holdUntil > now) && ev.type !== 'join') this.spotlight.id = id;
    this.emit('changed');
  }

  // ---------- sprites ----------

  addSprites(p, amount, reason, now) {
    if (!(amount > 0)) return 0;
    const n = Math.round(amount);
    const lvBefore = viewerLevel(p.lifetimeSprites).level;
    p.sprites += n;
    p.lifetimeSprites += n;
    this.community.totalSprites += n;
    this.community.villainDamage += n;
    this.community.sessionSprites += n;
    this.communityDirty = true;
    this.gainLog.push([now, n, p.id]);
    this.addPower(p, n);
    const stage = centralStage(this.community.villainDamage);
    if (stage.index > this.lastStageIndex) {
      this.lastStageIndex = stage.index;
      // the villain's HP ran out: it's defeated and the next one comes (the pane shows the K.O.)
      const stages = GAME.centralChibi.stages;
      const prev = stages[(stage.index - 1) % stages.length];
      this.fx({ kind: 'stage', stage: stage.index, step: stage.step, round: stage.round, name: stage.name, prev });
      this.pushFeed({ kind: 'stage', name: stage.name, prev, text: `${prev} was defeated! ${stage.name} is next${stage.step === 0 ? ` (round ${stage.round + 1})` : ''}` });
    }
    this.fx({ kind: 'gain', user: this.userRef(p), amount: n, reason });
    const lv = viewerLevel(p.lifetimeSprites).level;
    if (lv > lvBefore) {
      this.fx({ kind: 'levelup', user: this.userRef(p), level: lv });
      this.pushFeed({ kind: 'levelup', user: this.userRef(p), level: lv, text: `reached level ${lv}, their chibi changed!` });
    }
    return n;
  }

  addPower(p, sprites) {
    const { spritesPerGeneric, convertAt, tiers } = GAME.power;
    p.powerSpriteRemainder += sprites;
    const gen = Math.floor(p.powerSpriteRemainder / spritesPerGeneric);
    if (!gen) return;
    p.powerSpriteRemainder -= gen * spritesPerGeneric;
    p.power.generic += gen;
    p.powerEarned.generic += gen;
    for (let i = 0; i < tiers.length - 1; i++) {
      const up = Math.floor(p.power[tiers[i]] / convertAt);
      if (!up) continue;
      p.power[tiers[i]] -= up * convertAt;
      p.power[tiers[i + 1]] += up;
      p.powerEarned[tiers[i + 1]] += up;
      // announce only the viewer's highest tier, on the 1st and every 10th (anti-spam rule from the doc)
      const earned = p.powerEarned[tiers[i + 1]];
      const isHighest = tiers.slice(i + 2).every((tt) => !p.power[tt]);
      if (isHighest && (earned === up || Math.floor(earned / 10) > Math.floor((earned - up) / 10))) {
        this.pushFeed({ kind: 'power', user: this.userRef(p), tier: tiers[i + 1], count: earned, text: `made a ${tiers[i + 1]} power stone (${earned})` });
      }
    }
  }

  payIdle(p, now) {
    // Pay exactly the time since the last idle payout. (It used to pay at least minSeconds per
    // event, so 10 quick taps in one second paid 10 seconds of idle.) Under minSeconds, the time
    // keeps adding up from the same starting point instead of being rounded up or lost.
    const from = p.idleFrom ?? p.lastSeen ?? now;
    let secs = (now - from) / 1000;
    if (secs < GAME.idle.minSeconds) return;
    p.idleFrom = now;
    const mult = idleMultiplier(p.levels.idle);
    if (mult <= 0) return; // idle is off until the first #useidle (time before that never pays)
    if (GAME.idle.capSeconds) secs = Math.min(secs, GAME.idle.capSeconds);
    const follow = p.following ? GAME.follow.idleMult : 1;
    this.addSprites(p, secs * p.bonuses.idleBase * mult * follow, 'idle', now);
  }

  tickWatch(p, now) {
    const w = p.watch;
    if (now - w.lastActive > GAME.stones.watchStreakBreakMs) {
      w.streakStart = now;
      w.minutesCredited = 0;
    }
    w.lastActive = now;
    const minutes = Math.floor((now - w.streakStart) / 60_000);
    const fresh = minutes - w.minutesCredited;
    if (fresh > 0) {
      w.minutesCredited = minutes;
      p.upgradeStones += fresh;
      p.run.watchMinutes += fresh;
      p.life.watchMinutes += fresh;
    }
  }

  // ---------- interactions ----------

  onLike(p, t, count, now) {
    p.run.likes += count;
    p.life.likes += count;
    this.likeLog.push([now, count]);

    // per-viewer combo over the last minute
    t.likeLog.push([now, count]);
    const cutoff = now - GAME.combo.windowMs;
    while (t.likeLog.length && t.likeLog[0][0] < cutoff) t.likeLog.shift();
    const inWindow = t.likeLog.reduce((s, [, c]) => s + c, 0);
    const combo = comboMultiplier(inWindow, p.bonuses.combo);
    if (combo > 1) {
      if (!t.comboSince) {
        t.comboSince = now;
        t.comboMinutesPaid = 0;
      }
      const held = Math.floor((now - t.comboSince) / 60_000);
      if (held > t.comboMinutesPaid) {
        p.upgradeStones += (held - t.comboMinutesPaid) * GAME.combo.stonePerMinuteHeld;
        t.comboMinutesPaid = held;
      }
    } else {
      t.comboSince = 0;
    }
    if (combo > t.lastCombo) {
      this.fx({ kind: 'combo', user: this.userRef(p), mult: combo });
      this.pushFeed({ kind: 'combo', user: this.userRef(p), mult: combo, text: `combo ${combo}x! (${inWindow} likes/min)` });
    }
    t.lastCombo = combo;
    if (combo > p.best.combo) p.best.combo = combo;

    const share = t.shareUntil > now ? this.shareMult(p) : 1;
    const sprites = count * p.bonuses.likeBase * combo * share * likeMultiplier(p.levels.like);
    this.addSprites(p, sprites, 'like', now);
    this.tallyLikes(p, t, count, sprites, now);

    // like milestones
    const m = p.milestones;
    if (!m.likeStep) {
      m.likeStep = GAME.stones.likeStepStart;
      m.likeNext = p.run.likes - count + m.likeStep;
    }
    while (p.run.likes >= m.likeNext) {
      p.upgradeStones += 1;
      m.likeStones += 1;
      this.pushFeed({ kind: 'milestone', user: this.userRef(p), count: m.likeNext, text: `sent ${m.likeNext.toLocaleString()} likes, +1 upgrade stone (${p.upgradeStones} available)` });
      if (m.likeStones % GAME.stones.likeStonesPerTier === 0) m.likeStep += GAME.stones.likeStepGrowth;
      m.likeNext += m.likeStep;
    }
  }

  onComment(p, t, text, now) {
    const trimmed = text.trim();
    if (trimmed.startsWith('#')) {
      this.onCommand(p, trimmed, now);
      return;
    }
    if (trimmed) this.emit('chat', { user: this.userRef(p), text: trimmed, ts: now }); // for Pip, the helper bunny
    p.run.comments += 1;
    p.life.comments += 1;
    this.addSprites(p, GAME.sprites.comment * p.bonuses.likeBase * likeMultiplier(p.levels.like), 'comment', now);

    const key = trimmed.toLowerCase();
    const seen = t.commentTexts.get(key) || 0;
    t.commentTexts.set(key, seen + 1);
    if (trimmed.length < GAME.stones.commentMinChars || seen >= GAME.stones.commentMaxRepeats) return;
    p.run.validComments += 1;
    p.life.validComments += 1;
    const m = p.milestones;
    m.commentProgress += 1;
    const per = m.commentStones < GAME.stones.commentEarlyStoneCap ? GAME.stones.commentsPerStoneEarly : GAME.stones.commentsPerStoneLate;
    if (m.commentProgress >= per) {
      m.commentProgress = 0;
      m.commentStones += 1;
      p.upgradeStones += 1;
    }
  }

  onShare(p, t, now) {
    p.run.shares += 1;
    p.life.shares += 1;
    const { durationS } = shareBoost(p.levels.share);
    t.shareUntil = now + durationS * 1000;
    this.fx({ kind: 'share', user: this.userRef(p), mult: this.shareMult(p), seconds: durationS });
    this.pushFeed({ kind: 'share', user: this.userRef(p), mult: this.shareMult(p), seconds: durationS, text: `shared! ${this.shareMult(p)}x likes for ${durationS}s` });
    const m = p.milestones;
    m.shareProgress += 1;
    if (m.shareProgress >= GAME.stones.sharesPerStone && now - m.lastShareStoneAt >= GAME.stones.shareStoneCooldownMs) {
      m.shareProgress = 0;
      m.lastShareStoneAt = now;
      p.upgradeStones += 1;
    }
  }

  onFollow(p) {
    if (p.following) return;
    p.following = true;
    this.fx({ kind: 'follow', user: this.userRef(p) });
    this.pushFeed({ kind: 'follow', user: this.userRef(p), text: `followed! Idle earnings doubled` });
  }

  onGift(p, ev, now) {
    const diamonds = Math.max(0, ev.diamonds || 0);
    if (!diamonds) return;
    p.run.gifts += 1;
    p.life.gifts += 1;
    p.run.diamonds += diamonds;
    p.life.diamonds += diamonds;
    p.upgradeStones += diamonds * GAME.stones.perDiamond;
    this.addSprites(p, GAME.sprites.giftPerDiamond * likeMultiplier(p.levels.like) * diamonds, 'gift', now);
    this.fx({ kind: 'gift', user: this.userRef(p), diamonds, giftName: ev.giftName || 'gift' });
    this.pushFeed({ kind: 'gift', user: this.userRef(p), giftName: ev.giftName || 'gift', diamonds, text: `sent ${ev.giftName || 'a gift'} (${diamonds} 💎), +${diamonds} upgrade stones` });
  }

  // ---------- chat commands ----------

  onCommand(p, text, now) {
    const [rawCmd, rawArg] = text.slice(1).split(/\s+/);
    const cmd = (rawCmd || '').toLowerCase();
    const arg = (rawArg || '').toLowerCase();
    const amount = () => {
      if (arg === 'max' || arg === 'all') return p.upgradeStones;
      const n = parseInt(arg || '1', 10);
      return Number.isFinite(n) && n > 0 ? Math.min(n, p.upgradeStones) : 0;
    };
    const upgrade = (key, label) => {
      const n = amount();
      if (!n) {
        this.pushFeed({ kind: 'info', user: this.userRef(p), text: `needs upgrade stones for #${cmd} (has ${p.upgradeStones})` });
        return;
      }
      p.upgradeStones -= n;
      p.levels[key] += n;
      p.run.upgradesUsed += n;
      p.life.upgradesUsed += n;
      this.fx({ kind: 'upgrade', user: this.userRef(p), key, level: p.levels[key] });
      this.pushFeed({ kind: 'upgrade', user: this.userRef(p), key, level: p.levels[key], label, text: `${label} level ${p.levels[key]} (${this.describeUpgrade(p, key)})` });
    };

    switch (cmd) {
      case 'usemulti':
        return upgrade('like', 'like multiplier');
      case 'useidle':
        return upgrade('idle', 'idle');
      case 'useshare':
        return upgrade('share', 'share boost');
      case 'profile':
      case 'me':
        this.spotlight = { id: p.id, holdUntil: now + GAME.spotlightHoldMs };
        this.fx({ kind: 'profile', user: this.userRef(p) });
        return;
      case 'evolve':
        return this.evolve(p, arg, now);
      default:
        return;
    }
  }

  describeUpgrade(p, key) {
    if (key === 'like') return `${likeMultiplier(p.levels.like)}x likes`;
    if (key === 'idle') return `${idleMultiplier(p.levels.idle)}x idle`;
    const b = shareBoost(p.levels.share);
    return `${r1(b.mult * p.bonuses.shareMult)}x for ${b.durationS}s`;
  }

  evolve(p, choice, now) {
    const req = GAME.evolution.requiredSprites;
    const choices = GAME.evolution.choices;
    if (p.sprites < req) {
      this.pushFeed({ kind: 'info', user: this.userRef(p), text: `needs ${req.toLocaleString()} sprites to evolve (${Math.floor(p.sprites).toLocaleString()} now)` });
      return;
    }
    if (!choices[choice]) {
      this.pushFeed({ kind: 'info', user: this.userRef(p), text: `can evolve! Type #evolve ${Object.keys(choices).join(' / ')}` });
      return;
    }
    const stones = evolutionStonesFor(p.sprites);
    p.evolutionStones = stones;
    const b = p.bonuses;
    if (choice === 'like') b.likeBase = r1(b.likeBase + stones * choices.like.perStone);
    if (choice === 'idle') b.idleBase = r1(b.idleBase + stones * choices.idle.perStone);
    if (choice === 'share') b.shareMult = Math.round(b.shareMult * choices.share.perStoneMult ** stones * 1000) / 1000;
    if (choice === 'combo') b.combo = r1(b.combo + stones * choices.combo.perStone);
    if (choice === 'stones') b.startStones = Math.round(b.startStones + stones * choices.stones.perStone);

    // reset the run; keep achievements, power stones, follow, bonuses, lifetime stats
    p.evolutionCount += 1;
    p.sprites = 0;
    p.evolutionStones = 0;
    p.levels = { like: 0, idle: 0, share: 0 };
    p.upgradeStones = GAME.evolution.resetUnspentStones ? b.startStones : p.upgradeStones + b.startStones;
    p.milestones = { likeNext: 0, likeStep: 0, likeStones: 0, commentProgress: 0, commentStones: 0, shareProgress: 0, lastShareStoneAt: 0 };
    resetRunCounts(p);
    this.fx({ kind: 'evolve', user: this.userRef(p), count: p.evolutionCount, choice: choices[choice].label, stones });
    this.pushFeed({ kind: 'evolve', user: this.userRef(p), count: p.evolutionCount, choice: choices[choice].label, text: `EVOLVED! (#${p.evolutionCount}) ${stones} stones into ${choices[choice].label}` });
  }

  // ---------- helpers ----------

  shareMult(p) {
    return r1(shareBoost(p.levels.share).mult * p.bonuses.shareMult);
  }

  userRef(p) {
    return { id: p.id, nickname: p.nickname, handle: p.handle, avatar: p.avatar, lv: viewerLevel(p.lifetimeSprites).level };
  }

  // Shout-out when a viewer piles up likes (see GAME.likeShoutout).
  tallyLikes(p, t, count, sprites, now) {
    const cfg = GAME.likeShoutout;
    const tl = t.tally;
    if (!tl.since || now - tl.since > cfg.windowMs) Object.assign(tl, { since: now, likes: 0, sprites: 0 });
    tl.likes += count;
    tl.sprites += sprites;
    if (tl.likes < cfg.likes || now - tl.lastShout < cfg.minGapMs) return;
    this.fx({ kind: 'likeShout', user: this.userRef(p), likes: tl.likes, sprites: Math.round(tl.sprites), seconds: Math.max(1, Math.round((now - tl.since) / 1000)) });
    Object.assign(tl, { since: now, likes: 0, sprites: 0, lastShout: now });
  }

  fx(item) {
    this.emit('fx', { ts: this.now(), ...item });
  }

  pushFeed(item) {
    const entry = { ts: this.now(), ...item };
    this.feed.unshift(entry);
    if (this.feed.length > GAME.feedSize) this.feed.length = GAME.feedSize;
    this.emit('feed', entry);
  }

  /** Public summary of a viewer for the spotlight card. */
  viewerCard(p, sorted = this.ranked()) {
    if (!p) return null;
    const t = this.transient.get(p.id);
    const now = this.now();
    return {
      ...this.userRef(p),
      sprites: Math.floor(p.sprites),
      lifetimeSprites: Math.floor(p.lifetimeSprites),
      levelProgress: viewerLevel(p.lifetimeSprites).progress,
      nextLevelAt: viewerLevel(p.lifetimeSprites).nextAt,
      upgradeStones: p.upgradeStones,
      evolutionCount: p.evolutionCount,
      canEvolve: p.sprites >= GAME.evolution.requiredSprites,
      evolveProgress: Math.min(1, p.sprites / GAME.evolution.requiredSprites),
      likeMult: likeMultiplier(p.levels.like),
      idleMult: idleMultiplier(p.levels.idle),
      shareMult: this.shareMult(p),
      shareActive: t ? t.shareUntil > now : false,
      combo: t ? t.lastCombo : 1,
      // sprites one tap earns right now, and sprites earned in the last minute (the spotlight shows both)
      tapPower: r1(p.bonuses.likeBase * likeMultiplier(p.levels.like) * (t ? t.lastCombo : 1) * (t && t.shareUntil > now ? this.shareMult(p) : 1)),
      idlePerMin: Math.round(60 * p.bonuses.idleBase * idleMultiplier(p.levels.idle) * (p.following ? GAME.follow.idleMult : 1)),
      spm: Math.round(this.spmByViewer?.get(p.id) || 0),
      spmTier: this.viewerTier(this.spmByViewer?.get(p.id) || 0),
      levels: p.levels,
      following: p.following,
      power: p.power,
      powerScore: powerScore(p.power),
      achievements: Object.keys(p.achievements).length,
      rank: sorted.findIndex((x) => x.id === p.id) + 1,
      players: this.community.players,
    };
  }

  /** Where one viewer's sprites/min sits on their personal 5-step bar. */
  viewerTier(spm) {
    const t = tierFor(spm, GAME.rates.viewerSpmTiers);
    return { index: t.index, name: t.name, progress: t.progress, count: GAME.rates.viewerSpmTiers.length };
  }

  ranked() {
    return [...this.profiles.values()].sort((a, b) => b.lifetimeSprites - a.lifetimeSprites);
  }

  /**
   * Rolling one-minute rates, plus one slice per finished second so the windows can animate
   * from slice to slice. Per-minute numbers are the sum of the last 60 seconds (the "buffer").
   */
  rates(now = this.now()) {
    const cut = now - 60_000;
    while (this.likeLog.length && this.likeLog[0][0] < cut) this.likeLog.shift();
    while (this.gainLog.length && this.gainLog[0][0] < cut) this.gainLog.shift();
    const S = GAME.rates.historySeconds;
    const nowSec = Math.floor(now / 1000);
    const slices = (log) => {
      const out = new Array(S).fill(0);
      for (const [ts, n] of log) {
        const age = nowSec - 1 - Math.floor(ts / 1000); // 0 = the last finished second
        if (age >= 0 && age < S) out[S - 1 - age] += n;
      }
      return out;
    };
    const likesPerMinute = this.likeLog.reduce((s, [, c]) => s + c, 0);
    const spritesPerMinute = this.gainLog.reduce((s, [, c]) => s + c, 0);
    const byViewer = new Map();
    for (const [, n, id] of this.gainLog) byViewer.set(id, (byViewer.get(id) || 0) + n);
    this.spmByViewer = byViewer; // viewer cards read their own sprites/min from here
    const topSpm = [...byViewer.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([id, spm]) => ({ ...this.userRef(this.profiles.get(id)), spm }));
    // viewers who interacted lately (fieldLeaveMs), newest first: their chibis are on the field.
    // Watching alone doesn't count, so a chibi leaves 30s (fieldLeaveMs) after its viewer's last interaction.
    const active = [];
    const fieldCut = now - GAME.rates.fieldLeaveMs;
    for (const [id, ts] of this.lastAct) if (ts < fieldCut) this.lastAct.delete(id);
    const recent = [...this.lastAct.keys()];
    for (let i = recent.length - 1; i >= 0 && active.length < GAME.rates.meadowFriends; i--) {
      const p = this.profiles.get(recent[i]);
      if (p) active.push(this.userRef(p));
    }
    return {
      active,
      likesPerMinute,
      likesPerSecond: slices(this.likeLog),
      spritesPerMinute,
      spritesPerSecond: slices(this.gainLog),
      spmTier: tierFor(spritesPerMinute, GAME.rates.spmTiers),
      lpmTier: tierFor(likesPerMinute, GAME.roomHeat.map((h) => ({ name: h.name, at: h.minLpm }))),
      topSpm,
    };
  }

  /** Everything the windows need, in one plain object. */
  publicState() {
    const now = this.now();
    const rates = this.rates(now);
    const sorted = this.ranked();
    if (this.spotlight.id && !this.profiles.has(this.spotlight.id)) this.spotlight.id = null;
    return {
      streamer: this.streamer,
      community: {
        ...this.community,
        stage: centralStage(this.community.villainDamage),
        likesPerMinute: rates.likesPerMinute,
        heat: roomHeat(rates.likesPerMinute),
        spritesPerSecond: Math.round(rates.spritesPerMinute / 60),
      },
      rates,
      leaderboard: sorted
        .slice(0, GAME.leaderboardSize)
        .map((p, i) => ({ rank: i + 1, ...this.userRef(p), lifetimeSprites: Math.floor(p.lifetimeSprites), evolutionCount: p.evolutionCount })),
      spotlight: this.viewerCard(this.profiles.get(this.spotlight.id), sorted),
      // viewers seen recently, for the profile view that shows a random one every few seconds
      cards: [...this.profiles.values()]
        .filter((p) => now - p.lastSeen < GAME.profileCards.recentMs)
        .sort((a, b) => b.lastSeen - a.lastSeen)
        .slice(0, GAME.profileCards.max)
        .map((p) => this.viewerCard(p, sorted)),
      // #profile asks pin that viewer's card until this time
      spotlightHoldUntil: this.spotlight.holdUntil,
      feed: this.feed.slice(0, 20),
      evolution: { requiredSprites: GAME.evolution.requiredSprites, choices: Object.keys(GAME.evolution.choices) },
    };
  }
}

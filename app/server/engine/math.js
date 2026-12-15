// Pure helpers for multipliers and curves. No state, easy to test.
import { GAME } from '../config/game.js';

const round = (n, p = 4) => Math.round(n * 10 ** p) / 10 ** p;

/** Total like multiplier from upgrade levels: 1 + sum of increments. */
export function likeMultiplier(level) {
  const c = GAME.upgrades.like;
  let m = 1;
  for (let i = 1; i <= level; i++) {
    if (i <= c.first.length) m += c.first[i - 1];
    else if (i <= c.midUntil) m += c.mid;
    else m += c.late;
  }
  return round(m);
}

/** Idle multiplier from upgrade levels. Starts at 0: no idle income until the first idle upgrade. */
export function idleMultiplier(level) {
  const c = GAME.upgrades.idle;
  let m = 0;
  for (let i = 1; i <= level; i++) {
    if (i <= c.first.length) {
      m += c.first[i - 1];
      continue;
    }
    const step = c.steps.find((s) => i <= s.untilLevel);
    m += step ? step.inc : c.late;
  }
  return round(m);
}

/** Share boost strength and duration for a share upgrade level, before evolution bonuses. */
export function shareBoost(level) {
  const c = GAME.share;
  if (level <= 0) return { mult: c.baseMult, durationS: c.baseDurationS };
  if (level === 1) return { mult: c.baseMult, durationS: c.level1DurationS };
  if (level === 2) return { mult: c.baseMult, durationS: c.level2DurationS };
  const extra = level - 2;
  return {
    mult: round(c.baseMult + extra * c.perLevelMult),
    durationS: c.level2DurationS + extra * c.perLevelDurationS,
  };
}

/** Combo multiplier for a number of likes in the window. Evolution combo bonus only lifts active tiers. */
export function comboMultiplier(likesInWindow, comboBonus = 0) {
  const tier = GAME.combo.tiers.find((t) => likesInWindow >= t.minLikes);
  if (!tier) return 1;
  return round(tier.mult + comboBonus);
}

/** Evolution stones earned for a sprite total, to 0.1 precision (1.43M = 1.4). */
export function evolutionStonesFor(sprites) {
  return Math.floor((sprites / GAME.evolution.spritesPerStone) * 10) / 10;
}

export function powerScore(power) {
  return GAME.power.tiers.reduce((s, t) => s + (power[t] || 0) * GAME.power.score[t], 0);
}

// The villains, from the stream-wide total. index counts every villain ever beaten (it keeps going up);
// step is the place in the 20-villain line and round is how many times the line has started over.
/** HP of the villain number `index` (0 = the first one ever), from hpTiers. */
export function villainHp(index) {
  let i = index;
  for (const [n, hp] of GAME.centralChibi.hpTiers) { if (i < n) return hp; i -= n; }
  return GAME.centralChibi.hpTiers.at(-1)[1];
}

/** Which villain everyone is fighting for a community total, and how far its HP is down (progress 0..1). */
export function centralStage(total) {
  const { stages } = GAME.centralChibi;
  let index = 0, at = 0;
  const t = Math.max(0, total);
  // walk the tiers: whole tiers first, then the villains inside the last one reached
  for (const [n, hp] of GAME.centralChibi.hpTiers) {
    const span = n * hp;
    if (t < at + span) { const k = Math.floor((t - at) / hp); index += k; at += k * hp; break; }
    index += n; at += span;
  }
  const per = villainHp(index);
  const step = index % stages.length;
  const round = Math.floor(index / stages.length);
  const nextStep = (step + 1) % stages.length;
  return {
    index, step, round, count: stages.length,
    name: stages[step],
    at,
    nextAt: at + per,
    hp: per,
    nextName: stages[nextStep],
    nextRound: nextStep === 0 ? round + 1 : round,
    progress: Math.max(0, Math.min(1, (t - at) / per)),
  };
}

/** A viewer's level (linear in lifetime sprites) and progress to the next one. */
export function viewerLevel(lifetimeSprites) {
  const per = GAME.viewerLevels.spritesPerLevel;
  const s = Math.max(0, lifetimeSprites || 0);
  const level = 1 + Math.floor(s / per);
  return { level, progress: (s % per) / per, nextAt: level * per };
}

export function roomHeat(lpm) {
  let found = GAME.roomHeat[0];
  let index = 0;
  GAME.roomHeat.forEach((h, i) => {
    if (lpm >= h.minLpm) {
      found = h;
      index = i;
    }
  });
  return { index, name: found.name };
}

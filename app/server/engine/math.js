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

/**
 * The central chibi's evolution from the stream-wide total. Linear: every stage costs the same.
 * index counts every evolution ever (it keeps going up); step is the place in the 20-stage loop and
 * round is how many times the loop has restarted (the client gives each round a new color).
 */
export function centralStage(total) {
  const { spritesPerStage: per, stages } = GAME.centralChibi;
  const index = Math.floor(Math.max(0, total) / per);
  const step = index % stages.length;
  const round = Math.floor(index / stages.length);
  const nextStep = (step + 1) % stages.length;
  return {
    index, step, round, count: stages.length,
    name: stages[step],
    at: index * per,
    nextAt: (index + 1) * per,
    nextName: stages[nextStep],
    nextRound: nextStep === 0 ? round + 1 : round,
    progress: Math.max(0, Math.min(1, (total - index * per) / per)),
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

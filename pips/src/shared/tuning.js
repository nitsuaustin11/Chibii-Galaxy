// How each character moves and sits on screen, tuned by the pips team in the studio page (/studio).
// Plain ESM with no imports, shared by the browser and the server, like config.js. The server stores only what the
// team changed (tuning/characters in the database); everything else comes from the defaults below.
// cleanTuning() never throws: unknown characters, unknown fields and out-of-range numbers are dropped or clamped.

export const TUNING_FIELDS = {
  reach: { min: 0.25, max: 1, step: 0.05 }, // most of its height that comes into the screen at an edge (1 = all of it)
  feetX: { min: 0, max: 1, step: 0.005 }, // where its feet touch the ground, inside its picture box (0..1 from the left)
  feetY: { min: 0.3, max: 1, step: 0.005 }, // ... and from the top (1 = the very bottom of the box)
  centerX: { min: 0, max: 1, step: 0.005 }, // the middle of its body: the aura, cloud and speech bubble centre on it
  centerY: { min: 0, max: 1, step: 0.005 },
  scale: { min: 0.6, max: 1.6, step: 0.05 }, // size next to the others
  climbTime: { min: 0.4, max: 3, step: 0.1 }, // seconds to climb in over the edge
  climbPulls: { min: 1, max: 4, step: 1 }, // 1 = one smooth rise, more = pull, hold, pull...
  climbHop: { bool: true }, // a little hop once it's in
  leaveTime: { min: 0.2, max: 2, step: 0.05 }, // seconds to drop back out of sight
  walkSpeed: { min: 0.1, max: 2, step: 0.05 }, // body heights per second along a walk entry
  startleAt: { min: 0, max: 2, step: 0.02 }, // when the startle pop and spark go off: seconds into its startle clip (clip buddies) or after the startle (others)
  hopHeight: { min: 0, max: 0.3, step: 0.01 }, // share of its height
  breathe: { min: 0, max: 0.04, step: 0.002 }, // soft idle breathing (0 = none)
  talkWobble: { min: 0, max: 0.06, step: 0.005 }, // the little wiggle while talking (0 = none)
};

export const TUNING_DEFAULTS = {
  reach: 1, feetX: 0.5, feetY: 1, centerX: 0.5, centerY: 0.45, scale: 1, climbTime: 1.6, climbPulls: 3, climbHop: true, leaveTime: 0.45,
  walkSpeed: 0.7, startleAt: 0, hopHeight: 0.09, breathe: 0.012, talkWobble: 0.015,
};

// Starting points per character, before any studio change. Biz is tall, so about half of him is plenty;
// his startle clip jumps 0.8 s in, and his video already moves, so no extra breathing or wiggle.
export const CHARACTER_TUNING = {
  ferret: { reach: 0.6, startleAt: 0.78, breathe: 0, talkWobble: 0, feetX: 0.48, feetY: 0.98, centerY: 0.5 },
  lumi: { feetY: 0.97, centerY: 0.55 },
  hoot: { feetY: 0.97, centerY: 0.5 },
};

const TUNING_IDS = /^[a-z0-9-]{1,24}$/;

/** One character's fields, cleaned: only known fields, numbers clamped and rounded to their step. */
export function cleanFields(input) {
  const src = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const out = {};
  for (const [k, f] of Object.entries(TUNING_FIELDS)) {
    if (!(k in src)) continue;
    const v = src[k];
    if (f.bool) {
      if (typeof v === 'boolean') out[k] = v;
      continue;
    }
    const n = Number(v);
    if (v === null || v === '' || typeof v === 'boolean' || !Number.isFinite(n)) continue;
    const c = Math.min(f.max, Math.max(f.min, n));
    out[k] = Math.round(c / f.step) * f.step;
    out[k] = Number(out[k].toFixed(4));
  }
  return out;
}

/** The saved tuning for every character: { [id]: fields }. Only ids in `ids` are kept (when given). */
export function cleanTuning(input, ids = null) {
  const src = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const out = {};
  for (const [id, fields] of Object.entries(src).slice(0, 64)) {
    if (!TUNING_IDS.test(id) || (ids && !ids.includes(id))) continue;
    const f = cleanFields(fields);
    if (Object.keys(f).length) out[id] = f;
  }
  return out;
}

/** Everything one character needs: defaults, then its own starting points, then what the studio saved. */
export function tuningFor(id, saved = {}) {
  const own = saved && typeof saved === 'object' ? saved[id] : null;
  return { ...TUNING_DEFAULTS, ...(CHARACTER_TUNING[id] || {}), ...cleanFields(own) };
}

/** How far in (0..1) the climb is at time u (0..1): `pulls` rises, each smaller, with a short hold between. */
export function climbProgress(u, pulls = 3) {
  const x = Math.min(1, Math.max(0, Number(u) || 0));
  const n = Math.max(1, Math.round(Number(pulls) || 1));
  const easeOut = (v) => 1 - (1 - v) ** 3;
  if (x >= 1) return 1;
  if (n === 1) return easeOut(x);
  const hold = 0.35; // a hold lasts 35% of a pull
  const pull = 1 / (n + hold * (n - 1));
  const weights = Array.from({ length: n }, (_, i) => n - i); // the first pull is the biggest
  const total = weights.reduce((a, b) => a + b, 0);
  let at = 0, start = 0;
  for (let i = 0; i < n; i++) {
    const end = start + pull;
    const to = at + weights[i] / total;
    if (x < start) return at;
    if (x <= end) return at + (to - at) * easeOut((x - start) / pull);
    at = to;
    start = end + pull * hold;
  }
  return 1;
}

/** A small lean to one side, then the other, with each pull (hand over hand), gone by the top. */
export function climbLean(u, pulls = 3) {
  const n = Math.max(1, Math.round(Number(pulls) || 1));
  const x = Math.min(1, Math.max(0, Number(u) || 0));
  return n === 1 ? 0 : 0.07 * Math.sin(x * Math.PI * n) * (1 - x);
}

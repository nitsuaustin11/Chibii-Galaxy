// The settings of one customer's overlay, shared by the browser (dashboard, overlay) and the server (functions).
// Plain ESM with no imports, so both sides use the very same rules. sanitize() never throws: anything missing,
// wrong or out of range falls back to a safe default. The server always sanitizes before saving or serving.

export const CHARACTER_IDS = ['pip', 'ember', 'mocha', 'lumi', 'hoot', 'ferret'];
export const ASPECTS = { '9:16': [1080, 1920], '16:9': [1920, 1080], '1:1': [1080, 1080] };
export const MODES = ['edge', 'island'];
export const CADENCES = ['5s', '10s', 'called'];
export const PLATFORMS = ['none', 'tiktok', 'twitch'];
export const ENTRY_KINDS = ['peek', 'walk'];
export const VOICE_STYLES = ['chirp', 'bubbly', 'squeaky', 'sleepy', 'robot'];
// stream moments the pip can celebrate (follow/share/gift come from TikTok, sub/raid from Twitch)
// what sits around the buddy: nothing, a puffy cloud it pops out of, a solid outline, or a soft pulsing halo
export const SHROUD_STYLES = ['none', 'cloud', 'outline', 'aura'];
export const CELEBRATIONS = ['follow', 'share', 'gift', 'sub', 'raid'];

export const LIMITS = {
  entries: [1, 8],
  shapePoints: [3, 16],
  islands: [1, 3],
  size: [0.06, 0.4], // character height as a fraction of the overlay's shorter side
  depth: [0.25, 1],
  angle: [-60, 60], // degrees: the way it comes in, turned from straight in (0) // how far the character comes in, as a share of how far that character may come in (its studio 'reach')
  context: 1500, // characters of stream context the streamer can give the AI
  persona: 300,
  note: 200, // a quick 'right now' note from the streamer to their pip
  name: 16,
  trigger: 16,
  username: 40,
};

export const DEFAULT_PERSONA = 'a cute, bubbly little AI buddy who co-hosts the stream and cheers everyone on';

/** Default settings for a brand-new overlay. */
export function defaults() {
  return {
    version: 1,
    character: 'pip',
    name: 'Pip',
    mode: 'edge',
    aspect: '9:16',
    chroma: '#00ff00',
    shroud: { style: 'cloud', color: '#f4e9d2' },
    size: 0.16,
    // the opening the character peeks through, as a polygon in 0..1 overlay coordinates (clockwise from top-left)
    shape: [[0, 0], [1, 0], [1, 1], [0, 1]],
    // where the character comes in: on edge `edge` of `shape` (edge i runs from point i to point i+1),
    // at `t` (0..1 along that edge). A `walk` entry walks along the same edge from t to t2.
    entries: [
      { edge: 3, t: 0.62, kind: 'peek', t2: 0.62, depth: 1 },
      { edge: 1, t: 0.3, kind: 'peek', t2: 0.3, depth: 0.95 },
      { edge: 0, t: 0.8, kind: 'peek', t2: 0.8, depth: 0.9 },
    ],
    islands: [{ x: 0.78, y: 0.82, w: 0.3 }],
    ai: {
      persona: DEFAULT_PERSONA,
      context: '',
      cadence: '5s',
      trigger: '#pip',
      answerMentions: true,
      note: '',
    },
    chat: { platform: 'none', username: '' },
    sound: { voice: true, volume: 0.6, style: 'chirp' },
    celebrate: { follow: true, share: true, gift: true, sub: true, raid: true },
  };
}

// ---------------------------------------------------------------- helpers
const clamp = (v, lo, hi, d) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
};
const oneOf = (v, list, d) => (list.includes(v) ? v : d);
const str = (v, max, d = '') => (typeof v === 'string' ? v : d).replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').slice(0, max);
const bool = (v, d) => (typeof v === 'boolean' ? v : d);
export const isHex = (v) => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);
const hex = (v, d) => (isHex(v) ? v.toLowerCase() : d);
const round = (n) => Math.round(n * 10000) / 10000;

/** A safe display name: letters, numbers, spaces and a few marks. */
export function cleanName(v, d = 'Pip') {
  const s = str(v, 60).replace(/[^\p{L}\p{N} ._'-]/gu, '').trim().slice(0, LIMITS.name);
  return s || d;
}

/** A trigger command like #pip: a # then letters, numbers or _ (lower case). */
export function cleanTrigger(v, d = '#pip') {
  const s = str(v, 40).trim().toLowerCase().replace(/^#?/, '#').replace(/[^#a-z0-9_]/g, '').slice(0, LIMITS.trigger);
  return s.length >= 2 ? s : d;
}

/** A TikTok or Twitch username: letters, numbers, _ and . only, without a leading @. */
export function cleanUsername(v) {
  return str(v, 80).trim().replace(/^@/, '').replace(/[^A-Za-z0-9_.]/g, '').slice(0, LIMITS.username);
}

function cleanShape(v, d) {
  if (!Array.isArray(v)) return d;
  const pts = v
    .filter((p) => Array.isArray(p) && p.length === 2)
    .map(([x, y]) => [round(clamp(x, 0, 1, NaN)), round(clamp(y, 0, 1, NaN))])
    .filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y))
    .slice(0, LIMITS.shapePoints[1]);
  if (pts.length < LIMITS.shapePoints[0]) return d;
  // a shape must enclose some area (not all points on one line)
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length];
    area += x1 * y2 - x2 * y1;
  }
  return Math.abs(area / 2) > 0.01 ? pts : d;
}

function cleanEntries(v, edges, d) {
  if (!Array.isArray(v)) return d;
  const out = v.slice(0, LIMITS.entries[1]).filter((e) => e && typeof e === 'object').map((e) => {
    const t = round(clamp(e.t, 0, 1, 0.5));
    const kind = oneOf(e.kind, ENTRY_KINDS, 'peek');
    return {
      edge: Math.floor(clamp(e.edge, 0, edges - 1, 0)),
      t,
      kind,
      t2: kind === 'walk' ? round(clamp(e.t2, 0, 1, t)) : t,
      depth: round(clamp(e.depth, LIMITS.depth[0], LIMITS.depth[1], 1)),
      angle: Math.round(clamp(e.angle, LIMITS.angle[0], LIMITS.angle[1], 0)),
    };
  });
  return out.length >= LIMITS.entries[0] ? out : d;
}

function cleanIslands(v, d) {
  if (!Array.isArray(v)) return d;
  const out = v.slice(0, LIMITS.islands[1]).filter((i) => i && typeof i === 'object').map((i) => ({
    x: round(clamp(i.x, 0.05, 0.95, 0.5)),
    y: round(clamp(i.y, 0.15, 0.95, 0.8)),
    w: round(clamp(i.w, 0.12, 0.6, 0.3)),
  }));
  return out.length >= LIMITS.islands[0] ? out : d;
}

/** Turn anything into valid settings. */
export function sanitize(input) {
  const d = defaults();
  const c = input && typeof input === 'object' ? input : {};
  const shape = cleanShape(c.shape, d.shape);
  const ai = c.ai && typeof c.ai === 'object' ? c.ai : {};
  const chat = c.chat && typeof c.chat === 'object' ? c.chat : {};
  const sound = c.sound && typeof c.sound === 'object' ? c.sound : {};
  const shroud = c.shroud && typeof c.shroud === 'object' ? c.shroud : {};
  const party = c.celebrate && typeof c.celebrate === 'object' ? c.celebrate : {};
  const character = oneOf(c.character, CHARACTER_IDS, d.character);
  return {
    version: 1,
    character,
    name: cleanName(c.name, d.name),
    mode: oneOf(c.mode, MODES, d.mode),
    aspect: oneOf(c.aspect, Object.keys(ASPECTS), d.aspect),
    chroma: hex(c.chroma, d.chroma),
    shroud: {
      // older saves only had an on/off switch: off means no cloud
      style: oneOf(shroud.style, SHROUD_STYLES, shroud.on === false ? 'none' : d.shroud.style),
      color: hex(shroud.color, d.shroud.color),
    },
    size: round(clamp(c.size, LIMITS.size[0], LIMITS.size[1], d.size)),
    shape,
    entries: cleanEntries(c.entries, shape.length, d.entries.map((e) => ({ ...e, edge: Math.min(e.edge, shape.length - 1) }))),
    islands: cleanIslands(c.islands, d.islands),
    ai: {
      persona: str(ai.persona, LIMITS.persona, d.ai.persona).trim() || d.ai.persona,
      context: str(ai.context, LIMITS.context).trim(),
      cadence: oneOf(ai.cadence, CADENCES, d.ai.cadence),
      trigger: cleanTrigger(ai.trigger, d.ai.trigger),
      answerMentions: bool(ai.answerMentions, d.ai.answerMentions),
      note: str(ai.note, LIMITS.note).replace(/[\u0000-\u001f\u007f]/g, ' ').trim(),
    },
    chat: { platform: oneOf(chat.platform, PLATFORMS, d.chat.platform), username: cleanUsername(chat.username) },
    sound: {
      voice: bool(sound.voice, d.sound.voice),
      volume: round(clamp(sound.volume, 0, 1, d.sound.volume)),
      style: oneOf(sound.style, VOICE_STYLES, d.sound.style),
    },
    celebrate: Object.fromEntries(CELEBRATIONS.map((k) => [k, bool(party[k], d.celebrate[k])])),
  };
}

/** What the overlay page may see: everything except the AI's private instructions and note (those stay on the server). */
export function publicView(cfg) {
  const c = sanitize(cfg);
  const { ai, ...rest } = c;
  return { ...rest, ai: { cadence: ai.cadence, trigger: ai.trigger, answerMentions: ai.answerMentions } };
}

/** Overlay design size in pixels for a config. */
export const designSize = (cfg) => ASPECTS[cfg?.aspect] || ASPECTS['9:16'];

// The chibi parts library. A character is a small "design" record that picks one option per slot:
//   { body, color, ears, top, eyes, mouth, mark, arms, feet, extra }
// The game (viewer buddies), the public Character Studio and a future account site all use the same
// record, so a design made in the studio looks the same everywhere. Shapes are drawn in chibi.js.
// Options come from austin's chibi sheets. To add one: add it here, then draw it in chibi.js.

export const PALETTE = {
  cream: { hex: 0xfff1cf, name: 'Cream' },
  butter: { hex: 0xffe7a8, name: 'Butter' },
  lemon: { hex: 0xffde7a, name: 'Lemon' },
  peach: { hex: 0xffdcc2, name: 'Peach' },
  pink: { hex: 0xfcd5dc, name: 'Pink' },
  mint: { hex: 0xd3efd6, name: 'Mint' },
  sky: { hex: 0xd4eaf7, name: 'Sky' },
  lilac: { hex: 0xe5daf6, name: 'Lilac' },
  latte: { hex: 0xdcb894, name: 'Latte' },
  cocoa: { hex: 0xb98d68, name: 'Cocoa' },
  mocha: { hex: 0x8c6650, name: 'Mocha' },
  snow: { hex: 0xfdfbf6, name: 'Snow' },
};

const opt = (id, name) => ({ id, name });

/** Every slot, in the order the studio shows its tabs. */
export const SLOTS = [
  { key: 'body', name: 'Body', options: [opt('mochi', 'Mochi'), opt('chubby', 'Chubby'), opt('bean', 'Bean'), opt('blob', 'Blob'), opt('wool', 'Wool'), opt('fluff', 'Fluff'), opt('mane', 'Mane')] },
  { key: 'color', name: 'Color', options: Object.entries(PALETTE).map(([id, c]) => opt(id, c.name)) },
  {
    key: 'ears', name: 'Ears & horns', options: [
      opt('none', 'None'), opt('bunny', 'Bunny'), opt('tall', 'Tall bunny'), opt('fox', 'Fox'), opt('cat', 'Cat'),
      opt('bear', 'Bear'), opt('mouse', 'Mouse'), opt('lop', 'Floppy'), opt('wide', 'Wide'), opt('sheep', 'Sheep'),
      opt('horns', 'Little horns'), opt('ram', 'Ram curls'), opt('bull', 'Bull horns'), opt('antlers', 'Antlers'), opt('gills', 'Axolotl'),
    ],
  },
  { key: 'top', name: 'Head', options: [opt('none', 'None'), opt('tuft', 'Tuft'), opt('trio', 'Three bumps'), opt('sprout', 'Sprout'), opt('seedling', 'Seedling'), opt('comb', 'Comb'), opt('crest', 'Crest'), opt('spiky', 'Spiky'), opt('fringe', 'Fringe')] },
  { key: 'eyes', name: 'Eyes', options: [opt('dot', 'Dots'), opt('shiny', 'Shiny'), opt('small', 'Small'), opt('brows', 'Brows')] },
  { key: 'mouth', name: 'Mouth', options: [opt('smile', 'Smile'), opt('cat', 'Cat'), opt('tiny', 'Tiny'), opt('beak', 'Beak'), opt('wattle', 'Rooster')] },
  { key: 'mark', name: 'Markings', options: [opt('none', 'None'), opt('mask', 'Owl mask'), opt('hood', 'Face patch'), opt('belly', 'Belly')] },
  { key: 'arms', name: 'Arms', options: [opt('nubs', 'Nubs'), opt('tiny', 'Tiny'), opt('wings', 'Wings'), opt('none', 'None')] },
  { key: 'feet', name: 'Feet', options: [opt('nubs', 'Nubs'), opt('paws', 'Paws'), opt('bird', 'Bird'), opt('none', 'None')] },
  { key: 'extra', name: 'Extras', options: [opt('none', 'None'), opt('flower', 'Flower'), opt('bow', 'Bow'), opt('leaf', 'Leaf')] },
];
export const SLOT = Object.fromEntries(SLOTS.map((s) => [s.key, s]));

export const DEFAULT_DESIGN = { body: 'mochi', color: 'cream', ears: 'none', top: 'tuft', eyes: 'dot', mouth: 'smile', mark: 'none', arms: 'nubs', feet: 'nubs', extra: 'none' };

/** Starter characters, one per chibi on austin's sheets. */
export const STARTERS = [
  { name: 'Bunny', design: { ears: 'bunny', top: 'none', mouth: 'cat' } },
  { name: 'Hamster', design: { ears: 'mouse', top: 'tuft', mouth: 'smile', feet: 'bird' } },
  { name: 'Owl', design: { color: 'latte', top: 'crest', mouth: 'beak', mark: 'mask', arms: 'wings', feet: 'bird' } },
  { name: 'Fluff chick', design: { body: 'fluff', top: 'trio', mouth: 'beak', feet: 'bird' } },
  { name: 'Sprout', design: { body: 'chubby', top: 'sprout', mouth: 'smile', feet: 'none' } },
  { name: 'Axolotl', design: { body: 'blob', ears: 'gills', top: 'none', mouth: 'tiny' } },
  { name: 'Rooster', design: { top: 'comb', mouth: 'wattle', arms: 'wings', feet: 'bird' } },
  { name: 'Sheep', design: { body: 'wool', ears: 'sheep', top: 'none', mouth: 'tiny' } },
  { name: 'Ram', design: { body: 'wool', ears: 'ram', top: 'none', mouth: 'smile' } },
  { name: 'Lion', design: { body: 'mane', color: 'butter', top: 'spiky', mouth: 'cat', mark: 'hood' } },
  { name: 'Penguin', design: { color: 'mocha', top: 'seedling', mark: 'hood', arms: 'wings', feet: 'bird' } },
  { name: 'Yak', design: { color: 'cocoa', ears: 'bull', top: 'seedling', mouth: 'cat', mark: 'hood', feet: 'paws' } },
  { name: 'Goat', design: { body: 'fluff', ears: 'horns', top: 'none', mouth: 'tiny' } },
  { name: 'Lemon chick', design: { color: 'lemon', top: 'comb', mouth: 'beak', feet: 'bird' } },
  { name: 'Bun-bird', design: { ears: 'tall', top: 'none', mouth: 'beak', arms: 'wings', feet: 'paws' } },
  { name: 'Fox', design: { ears: 'fox', top: 'trio', mouth: 'smile', feet: 'paws' } },
  { name: 'Deer', design: { color: 'cocoa', ears: 'antlers', top: 'none', mark: 'hood', feet: 'paws' } },
  { name: 'Mop', design: { top: 'fringe', mouth: 'smile' } },
  { name: 'Blob', design: { body: 'blob', top: 'trio', mouth: 'smile', feet: 'none' } },
  { name: 'Kitty', design: { ears: 'cat', top: 'none', mouth: 'cat', feet: 'paws' } },
].map((s) => ({ name: s.name, design: { ...DEFAULT_DESIGN, ...s.design } }));

/** A complete, valid design (unknown or missing parts fall back to the default). */
export function normalize(d = {}) {
  const out = {};
  for (const s of SLOTS) out[s.key] = s.options.some((o) => o.id === d[s.key]) ? d[s.key] : DEFAULT_DESIGN[s.key];
  return out;
}

// ------------------------------------------------------------------ share codes
// One letter or digit per slot (its position in the list), e.g. "CG1-0a0100000".
const PREFIX = 'CG1-';
export function encode(d) {
  const n = normalize(d);
  return PREFIX + SLOTS.map((s) => s.options.findIndex((o) => o.id === n[s.key]).toString(36)).join('');
}
export function decode(code) {
  const c = String(code || '').trim().toLowerCase();
  if (!c.startsWith(PREFIX.toLowerCase())) return null;
  const digits = c.slice(PREFIX.length);
  if (digits.length !== SLOTS.length) return null;
  const d = {};
  for (let i = 0; i < SLOTS.length; i++) {
    const o = SLOTS[i].options[parseInt(digits[i], 36)];
    if (!o) return null;
    d[SLOTS[i].key] = o.id;
  }
  return d;
}

// ------------------------------------------------------------------ randomness
export function hash(s) {
  let h = 2166136261;
  for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}
export function rng(seed) {
  let a = seed || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (r, list) => list[Math.floor(r() * list.length)];
const SOFT = ['cream', 'cream', 'cream', 'butter', 'peach', 'pink', 'mint', 'sky', 'lilac', 'snow'];
const BROWNS = ['latte', 'cocoa', 'mocha'];

/** A starter with a new color and maybe an extra: always looks like it belongs on the sheet. */
export function starterVariant(r = Math.random) {
  const s = pick(r, STARTERS).design;
  const brown = BROWNS.includes(s.color);
  return { ...s, color: r() < 0.6 ? (brown ? pick(r, BROWNS) : pick(r, SOFT)) : s.color, extra: pick(r, ['none', 'none', 'none', 'flower', 'bow', 'leaf']) };
}

/** Anything goes (the studio's Random button), with a few rules so it stays cute. */
export function randomDesign(r = Math.random) {
  const d = {};
  for (const s of SLOTS) d[s.key] = pick(r, s.options).id;
  if (r() < 0.55) d.extra = 'none';
  if (r() < 0.4) d.mark = 'none';
  if (r() < 0.6) d.color = pick(r, SOFT);
  return normalize(d);
}

/** A viewer's buddy: the same id always gets the same design, until they make their own. */
export const designFor = (id) => starterVariant(rng(hash(id)));

// ------------------------------------------------------------------ viewer levels
// Level 1 is a viewer's starter, plain. Each level after that unlocks one change (an accessory, shiny
// eyes, a sprout, markings, wings, paws...), then a new coat color every level. Same id, same path.
const COATS = ['cream', 'butter', 'peach', 'pink', 'mint', 'sky', 'lilac', 'lemon', 'snow'];
const UNLOCK_NAMES = {
  extra: (v) => `a ${SLOT.extra.options.find((o) => o.id === v).name.toLowerCase()}`,
  eyes: () => 'shiny eyes', top: (v) => `a ${SLOT.top.options.find((o) => o.id === v).name.toLowerCase()}`,
  mark: (v) => (v === 'belly' ? 'a belly patch' : 'a face patch'), arms: () => 'wings', feet: () => 'paws',
  color: (v) => `a ${PALETTE[v].name.toLowerCase()} coat`,
};

function levelTrack(id) {
  const r = rng(hash(`${id}|levels`));
  const start = designFor(id);
  const base = { ...start, extra: 'none' };
  const track = [['extra', start.extra !== 'none' ? start.extra : pick(r, ['flower', 'bow', 'leaf'])], ['eyes', 'shiny']];
  const more = [];
  if (base.top === 'none') more.push(['top', pick(r, ['tuft', 'trio', 'sprout', 'seedling'])]);
  if (base.mark === 'none') more.push(['mark', pick(r, ['belly', 'hood'])]);
  if (base.arms === 'nubs' || base.arms === 'tiny') more.push(['arms', 'wings']);
  if (base.feet === 'nubs' || base.feet === 'none') more.push(['feet', 'paws']);
  for (let i = more.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [more[i], more[j]] = [more[j], more[i]]; }
  return { base, track: [...track, ...more] };
}

/** What a viewer's chibi looks like at a level. */
export function buddyDesign(id, level = 1) {
  const { base, track } = levelTrack(id);
  const d = { ...base };
  const n = Math.max(0, Math.floor(level) - 1);
  for (let i = 0; i < Math.min(n, track.length); i++) d[track[i][0]] = track[i][1];
  const coats = n - track.length;
  if (coats > 0) {
    const others = COATS.filter((c) => c !== base.color);
    d.color = others[(coats - 1) % others.length];
  }
  return d;
}

/** Plain words for what reaching `level` unlocks, e.g. "a flower" or "a mint coat". */
export function levelUnlock(id, level) {
  if (level <= 1) return 'their chibi';
  const a = buddyDesign(id, level - 1), b = buddyDesign(id, level);
  const key = ['extra', 'eyes', 'top', 'mark', 'arms', 'feet', 'color'].find((k) => a[k] !== b[k]);
  return key ? UNLOCK_NAMES[key](b[key]) : 'a new look';
}

// ------------------------------------------------------------------ the central chibi's evolutions
// 20 looks, each one adding a part to the last (names live in server/config/game.js, same order).
// After the last one the stream starts again from the Egg, and the new round gets a new color.
export const CENTRAL_EVOLUTIONS = [
  null, // the egg is drawn on its own
  { accessory: 'shell' },
  {},
  { feet: 'nubs' },
  { top: 'seedling' },
  { extra: 'flower' },
  { ears: 'bunny' },
  { body: 'fluff' },
  { eyes: 'shiny' },
  { arms: 'wings' },
  { extra: 'bow' },
  { ears: 'cat' },
  { top: 'crest' },
  { body: 'wool' },
  { feet: 'paws' },
  { mark: 'hood' },
  { ears: 'horns' },
  { top: 'spiky' },
  { top: 'none', extra: 'none', accessory: 'bloom' },
  { accessory: 'crown' },
];
const ROUND_COLORS = ['cream', 'mint', 'sky', 'pink', 'lilac', 'butter', 'peach', 'lemon', 'snow'];

/** The central chibi's look for an evolution count (keeps counting up across rounds). */
export function centralLook(index) {
  const n = CENTRAL_EVOLUTIONS.length;
  const step = ((index % n) + n) % n, round = Math.floor(index / n);
  if (step === 0) return { egg: true, step, round };
  const design = { ...DEFAULT_DESIGN, body: 'chubby', top: 'sprout', feet: 'none', color: ROUND_COLORS[round % ROUND_COLORS.length] };
  let accessory = null;
  for (let i = 1; i <= step; i++) {
    const { accessory: acc, ...patch } = CENTRAL_EVOLUTIONS[i];
    Object.assign(design, patch);
    accessory = acc ?? (i === step ? null : accessory);
    if (acc === 'shell' && i < step) accessory = null; // the eggshell hat only lasts one stage
  }
  return { design, accessory, step, round };
}

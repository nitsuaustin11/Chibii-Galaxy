// Stream moments the pip celebrates: a follow, a share, a gift (TikTok) or a sub, a raid (Twitch).
// The lines are written here, not by the AI, so celebrating costs nothing and is always on-brand.
import { chatOk } from './safety.js';

const LINES = {
  follow: ['Yay, thank you for the follow, {name}!', 'Welcome to the family, {name}!', 'Eee, a new friend! Thanks for following, {name}!'],
  share: ['Thank you for sharing the stream, {name}!', 'You shared us? You’re the best, {name}!'],
  gift: ['Wow, thank you for the {gift}, {name}!', 'A {gift}! Thank you so much, {name}!'],
  giftPlain: ['Wow, thank you for the gift, {name}!', 'Thank you so much for the gift, {name}!'],
  sub: ['Thank you for subscribing, {name}! You rock!', 'Welcome to the club, {name}! Thanks for the sub!'],
  raid: ['Raid! Welcome everyone, and thank you {name}!', 'Hi raiders! Thank you for bringing everyone, {name}!'],
};

const pick = (list, seed) => list[Math.abs(seed) % list.length];
const hash = (s) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7);

/** The line for one event, e.g. "Yay, thank you for the follow, Luna!". Unsafe names or gift names are left out. */
export function celebrationLine(ev) {
  const name = ev?.user?.name && chatOk(ev.user.name) ? ev.user.name.slice(0, 24) : 'friend';
  const gift = ev?.gift && chatOk(ev.gift) ? ev.gift.slice(0, 30) : '';
  const kind = ev?.kind === 'gift' && !gift ? 'giftPlain' : ev?.kind;
  const list = LINES[kind];
  if (!list) return '';
  return pick(list, hash(`${name}|${kind}`)).replace('{name}', name).replace('{gift}', gift);
}

/** A few words for the bubble's top line, e.g. "sent a Rose", so viewers see what is being celebrated. */
export function celebrationLabel(ev) {
  const gift = ev?.gift && chatOk(ev.gift) ? ev.gift.slice(0, 30) : '';
  return { follow: 'followed 💖', share: 'shared the stream', gift: gift ? `sent a ${gift} 🎁` : 'sent a gift 🎁', sub: 'subscribed 💜', raid: 'is raiding! 🎉' }[ev?.kind] || '';
}

/**
 * A small waiting line for celebrations. hear(ev) adds one if the streamer has that kind switched on and the same
 * person hasn't just been celebrated for the same thing; next() hands out the oldest. Keeps at most 3 waiting,
 * so a gift storm never floods the stream.
 */
export function createParty(cfg, { now = () => Date.now() } = {}) {
  let on = cfg?.celebrate || {};
  const waiting = [];
  const seen = new Map(); // "kind|user id" -> when
  return {
    setConfig(c) { on = c?.celebrate || {}; },
    hear(ev) {
      if (!ev || !on[ev.kind]) return false;
      const key = `${ev.kind}|${ev.user?.id}`;
      const t = now();
      if (t - (seen.get(key) ?? -Infinity) < (ev.kind === 'gift' ? 20_000 : 10 * 60_000)) return false;
      seen.set(key, t);
      if (seen.size > 500) seen.delete(seen.keys().next().value);
      waiting.push(ev);
      while (waiting.length > 3) waiting.shift();
      return true;
    },
    next() { return waiting.shift() || null; },
    get size() { return waiting.length; },
  };
}

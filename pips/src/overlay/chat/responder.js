// Decides which chat message the buddy answers next, and when.
//  - cadence '5s' / '10s': at most one answer every 5 / 10 seconds.
//  - cadence 'called': only messages that start with the trigger (like #pip) or mention @Name.
//  - viewers who were not answered yet go first; someone just answered waits 15 s, unless nobody else is waiting.
//  - messages older than 30 s are dropped, and messages that fail chatOk() are never answered.
import { chatOk, MAX_COMMENT_CHARS } from './safety.js';

export const RESPONDER = {
  gapMs: { '5s': 5_000, '10s': 10_000, called: 3_000 }, // 'called' still keeps a tiny gap so spam can't flood it
  freshMs: 30_000, // only answer messages from the last 30 seconds
  sameViewerGapMs: 15_000, // someone already answered waits this long (unless nobody else is waiting)
  maxWaiting: 200, // memory cap: at most this many viewers waiting at once
  maxRemembered: 2_000, // memory cap: how many answered viewers we remember
};

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function settings(cfg) {
  const ai = (cfg && cfg.ai) || {};
  const cadence = ['5s', '10s', 'called'].includes(ai.cadence) ? ai.cadence : '5s';
  const trigger = typeof ai.trigger === 'string' && /^#[a-z0-9_]{1,15}$/.test(ai.trigger) ? ai.trigger : '#pip';
  const name = String((cfg && cfg.name) || 'Pip').replace(/[^\p{L}\p{N} ._'-]/gu, '').trim().slice(0, 16) || 'Pip';
  const names = [...new Set([name, name.replace(/\s+/g, '')])].map(escapeRe);
  return {
    cadence,
    answerMentions: ai.answerMentions !== false,
    // "#pip hello" -> "hello" (the trigger must be followed by a space, a mark or the end)
    triggerRe: new RegExp(`^\\s*${escapeRe(trigger)}(?![\\p{L}\\p{N}_])[\\s,:!.-]*`, 'iu'),
    // "@Pip hello", "hey @pip!" -> mention found and removed
    mentionRe: new RegExp(`@(?:${names.join('|')})(?![\\p{L}\\p{N}_])[\\s,:!.-]*`, 'giu'),
  };
}

/** Is this message calling the buddy? Returns the text without the trigger/mention, or null. */
export function calledText(text, cfg) {
  return callCheck(String(text ?? ''), settings(cfg));
}

function callCheck(text, s) {
  if (s.triggerRe.test(text)) return text.replace(s.triggerRe, '').trim();
  if (s.answerMentions) {
    s.mentionRe.lastIndex = 0;
    if (s.mentionRe.test(text)) {
      s.mentionRe.lastIndex = 0;
      return text.replace(s.mentionRe, ' ').replace(/\s+/g, ' ').trim();
    }
  }
  return null;
}

export function createResponder(cfg, { now = Date.now } = {}) {
  let s = settings(cfg);
  const waiting = new Map(); // viewer id -> their latest message
  const answered = new Map(); // viewer id -> when we last picked them
  let lastPick = -Infinity;

  function hear(comment) {
    if (!comment || typeof comment !== 'object') return;
    const user = comment.user && typeof comment.user === 'object' ? comment.user : null;
    const id = user && (typeof user.id === 'string' || typeof user.id === 'number') ? String(user.id).slice(0, 80) : '';
    const name = user && typeof user.name === 'string' ? user.name.trim().slice(0, 40) : '';
    if (!id || !name || typeof comment.text !== 'string') return;
    let text = comment.text.replace(/\s+/g, ' ').trim().slice(0, MAX_COMMENT_CHARS);
    const t = now();
    const ts = Number.isFinite(comment.ts) && comment.ts <= t + 5_000 ? Math.min(comment.ts, t) : t;
    if (t - ts > RESPONDER.freshMs) return;

    const called = callCheck(text, s);
    if (s.cadence === 'called' && called === null) return;
    if (called !== null) text = called || 'hi!'; // just "#pip" on its own: say hi back
    if (!chatOk(text)) return;

    if (!waiting.has(id) && waiting.size >= RESPONDER.maxWaiting) {
      // full: forget the oldest waiting message to make room
      let oldId = null, oldTs = Infinity;
      for (const [k, m] of waiting) if (m.ts < oldTs) { oldTs = m.ts; oldId = k; }
      waiting.delete(oldId);
    }
    waiting.set(id, { user: { id, name }, text, ts, called: called !== null });
  }

  /** The next comment to answer now, or null (nothing waiting, or too soon). */
  function next() {
    const t = now();
    if (t - lastPick < RESPONDER.gapMs[s.cadence]) return null;
    for (const [id, m] of waiting) if (t - m.ts > RESPONDER.freshMs) waiting.delete(id);
    const all = [...waiting.values()];
    if (!all.length) return null;

    // someone calling the buddy by name goes first, then viewers not answered yet,
    // then viewers whose 15 s wait is over, then (only if that's everyone) the rest
    const rank = (m) => {
      const last = answered.get(m.user.id);
      const base = last === undefined ? 0 : t - last >= RESPONDER.sameViewerGapMs ? 1 : 2;
      return base * 2 + (m.called ? 0 : 1);
    };
    all.sort((a, b) => rank(a) - rank(b)
      || (answered.get(a.user.id) ?? -Infinity) - (answered.get(b.user.id) ?? -Infinity)
      || a.ts - b.ts);
    const pick = all[0];
    // a viewer answered moments ago only goes again if nobody else is waiting
    if (rank(pick) >= 4 && all.some((m) => m.user.id !== pick.user.id)) return null;

    waiting.delete(pick.user.id);
    answered.delete(pick.user.id); // re-insert so the Map stays in "oldest first" order
    answered.set(pick.user.id, t);
    if (answered.size > RESPONDER.maxRemembered) answered.delete(answered.keys().next().value);
    lastPick = t;
    return { user: { ...pick.user }, text: pick.text, ts: pick.ts };
  }

  /** Apply new settings (keeps who was answered). */
  function setConfig(next) {
    s = settings(next);
    if (s.cadence === 'called') for (const [id, m] of waiting) if (!m.called) waiting.delete(id);
  }

  return { hear, next, setConfig, get size() { return waiting.size; } };
}

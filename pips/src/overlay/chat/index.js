// Connects the overlay to the streamer's live chat (TikTok, Twitch, or none) and hands every message on
// in one tidy shape: { user: { id, name }, text, ts }.
import { connectTikTok } from './tiktok.js';
import { connectTwitch } from './twitch.js';
import { MAX_COMMENT_CHARS } from './safety.js';

const clean = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

/** Starts listening to chat. Returns { close() }. */
export function connectChat(cfg, { token, onComment = () => {}, onEvent = () => {}, onStatus = () => {}, onFrame = () => {} } = {}) {
  const platform = cfg && cfg.chat ? cfg.chat.platform : 'none';
  const pass = (c) => {
    if (!c || !c.user) return;
    const name = clean(c.user.name, 40);
    const id = clean(c.user.id, 80);
    const text = clean(c.text, MAX_COMMENT_CHARS);
    if (!name || !id || !text) return;
    try { onComment({ user: { id, name }, text, ts: Number.isFinite(c.ts) ? c.ts : Date.now() }); } catch { /* a bad listener must not break the chat */ }
  };
  const status = (s) => { try { onStatus(String(s)); } catch { /* ignore */ } };
  // a follow, share, gift, sub or raid: { kind, user: { id, name }, gift?, ts }
  const party = (e) => {
    if (!e || !e.user || !['follow', 'share', 'gift', 'sub', 'raid'].includes(e.kind)) return;
    const name = clean(e.user.name, 40);
    const id = clean(e.user.id, 80);
    if (!name || !id) return;
    const out = { kind: e.kind, user: { id, name }, ts: Number.isFinite(e.ts) ? e.ts : Date.now() };
    const gift = clean(e.gift, 30);
    if (gift) out.gift = gift;
    try { onEvent(out); } catch { /* a bad listener must not break the chat */ }
  };

  if (platform === 'tiktok') return connectTikTok({ token, onComment: pass, onEvent: party, onStatus: status, onFrame });
  if (platform === 'twitch') return connectTwitch(cfg.chat.username, { onComment: pass, onEvent: party, onStatus: status });
  return { close() {} }; // 'none': no chat source
}

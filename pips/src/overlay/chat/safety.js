// What the buddy may answer and what it may say on screen.
// Plain JavaScript with no imports, so the overlay page (browser) and the server functions use the very same rules.

export const MAX_REPLY_CHARS = 120; // replies are one short sentence
export const MAX_COMMENT_CHARS = 200; // longer viewer messages are cut to this before anything else

const LINK = /(https?:|www\.|\.(com|net|org|io|gg|ly|tv|me|co)\b|@\w+\.\w)/i;
const RUDE = /\b(f+u+c+k\w*|sh[i1]t\w*|b[i1]tch\w*|c+u+n+t\w*|d[i1]ck\w*|p[u0]ssy|n[i1]gg\w*|f[a4]gg?\w*|r[e3]t[a4]rd\w*|wh[o0]re|sl[u]t\w*|porn\w*|nud(e|es)|s[e3]x\w*|k[i1]ll\s*(yo)?ur\s*self|kys|rap(e|ist))\b/i;
const OTHER_APPS = ['instagram', 'insta', 'ig', 'youtube', 'snapchat', 'discord', 'twitch', 'onlyfans', 'telegram', 'whatsapp', 'twitter', 'venmo', 'cashapp', 'paypal', 'patreon'];
const BEGGING = /\b(send|give|buy)\b.*\b(gift|gifts|coins|diamonds|rose|roses|bits|subs?)\b/i;

const appsRegex = (allow) => {
  const ok = new Set((Array.isArray(allow) ? allow : [allow]).map((a) => String(a || '').toLowerCase()));
  const list = OTHER_APPS.filter((a) => !ok.has(a));
  return new RegExp(`\\b(${list.join('|')})\\b`, 'i');
};
const ALL_APPS = appsRegex([]);

/** Is a viewer's message OK to answer? (no links, no rude words, not a #command, has real letters) */
export function chatOk(text) {
  const t = String(text ?? '').trim();
  if (t.length < 2 || t.length > 500 || t.startsWith('#')) return false;
  if (!/\p{L}/u.test(t)) return false; // only emojis or numbers
  return !LINK.test(t) && !RUDE.test(t);
}

/**
 * Make an AI reply safe for the screen, or return null (then the server uses a built-in reply instead).
 * name: the buddy's name (a leading "Name:" is removed). opts.platform: the stream's own platform
 * ('tiktok' or 'twitch'), which the reply may mention; other apps are never named.
 */
export function cleanReply(raw, name = 'Pip', opts = {}) {
  let s = String(raw ?? '').replace(/<[^>]*>/g, ' ').replace(/[*_`#]/g, '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  const who = String(name ?? '').replace(/[^\p{L}\p{N} ]/gu, '').trim();
  if (who) s = s.replace(new RegExp(`^${who}\\s*:\\s*`, 'iu'), '');
  s = s.replace(/^(pip|bunny|assistant|buddy)\s*:\s*/i, '').replace(/^["“']+|["”']+$/g, '').trim();
  const m = s.match(/^.+?[.!?…](?=\s|$)/); // the first sentence only
  if (m) s = m[0];
  if (s.length > MAX_REPLY_CHARS) s = `${s.slice(0, MAX_REPLY_CHARS - 1).replace(/\s+\S*$/, '')}…`;
  const apps = opts && opts.platform ? appsRegex(opts.platform) : ALL_APPS;
  if (s.length < 3 || LINK.test(s) || RUDE.test(s) || apps.test(s) || BEGGING.test(s)) return null;
  return s;
}

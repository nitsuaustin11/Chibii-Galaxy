// What Pip may say and may answer: the safety checks and the free built-in replies.
// Plain JavaScript with no Node imports, so the browser preview can use it too.
export const BUNNY = {
  name: 'Pip',
  everyMs: 5_000, // austin: one reply every 5 seconds at most
  freshMs: 30_000, // only answer messages from the last 30 seconds
  sameViewerGapMs: 15_000, // GUESS: someone already answered waits 15s, unless nobody else is waiting
  idleAfterMs: 35_000, // nothing to answer for this long: say a game tip
  maxChars: 120,
  ollama: 'http://127.0.0.1:11434',
};

// ---------------------------------------------------------------- safety
const LINK = /(https?:|www\.|\.(com|net|org|io|gg|ly|tv|me|co)\b|@\w+\.\w)/i;
const RUDE = /\b(f+u+c+k\w*|sh[i1]t\w*|b[i1]tch\w*|c+u+n+t\w*|d[i1]ck\w*|p[u0]ssy|n[i1]gg\w*|f[a4]gg?\w*|r[e3]t[a4]rd\w*|wh[o0]re|sl[u]t\w*|porn\w*|nud(e|es)|s[e3]x\w*|k[i1]ll\s*(yo)?ur\s*self|kys|rap(e|ist))\b/i;
const OTHER_APPS = /\b(instagram|insta|ig|youtube|snapchat|discord|twitch|onlyfans|telegram|whatsapp|twitter|venmo|cashapp|paypal|patreon)\b/i;
const BEGGING = /\b(send|give|buy)\b.*\b(gift|gifts|coins|diamonds|rose|roses)\b/i;

/** Is a viewer's message OK to answer? */
export function chatOk(text) {
  const t = String(text || '').trim();
  if (t.length < 2 || t.startsWith('#')) return false;
  if (!/[a-z]/i.test(t)) return false; // only emojis or numbers
  return !LINK.test(t) && !RUDE.test(t);
}

/** Make an AI reply safe for the screen, or return null to use a built-in reply instead. */
export function cleanReply(raw, name) {
  let s = String(raw || '').replace(/<[^>]*>/g, ' ').replace(/[*_`#]/g, '').replace(/\s+/g, ' ').trim();
  s = s.replace(/^(pip|bunny|assistant)\s*:\s*/i, '').replace(/^["“']+|["”']+$/g, '').trim();
  const m = s.match(/^.+?[.!?…](?=\s|$)/); // the first sentence only
  if (m) s = m[0];
  if (s.length > BUNNY.maxChars) s = `${s.slice(0, BUNNY.maxChars - 1).replace(/\s+\S*$/, '')}…`;
  if (s.length < 3 || LINK.test(s) || RUDE.test(s) || OTHER_APPS.test(s) || BEGGING.test(s)) return null;
  return s;
}

// ---------------------------------------------------------------- built-in replies (free)
export const pick = (a, r = Math.random) => a[Math.floor(r() * a.length)];
export const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
const RULES = [
  [/\b(how|what).*(play|work|do)\b|\bhelp\b|\bwhat is this\b|\bhow to\b/i, ['Tap the screen to send likes, and every like throws sprites at {villain}!', 'Every tap, share and follow turns into sprites that bonk the villain, {name}!']],
  [/\b(hi+|hello+|hey+|yo+|sup|hiya|howdy|good (morning|evening|night))\b/i, ['Hi {name}, tap the screen to throw sprites at {villain}!', 'Hello {name}, welcome to Chibi Galaxy!', 'Hey {name}, so happy you hopped in!']],
  [/\b(villain|boss|enemy|monster|hp|health)\b|\bwho is that\b/i, ['{villain} has {hp} HP left, let\'s bonk it together!', '{villain} looks grumpy, but {hp} HP is nothing for this team!']],
  [/\b(level|lvl|lv|xp|rank)\b/i, ['You\'re level {lv}, {name}, keep tapping to grow your chibi!', 'Level {lv} already, {name}? Your chibi is getting so strong!']],
  [/\b(stats?|profile|score|sprites?)\b/i, ['Type #profile to see your stats on screen, {name}!']],
  [/\b(evolve|evolution)\b/i, ['Collect sprites and type #evolve when you have enough, {name}!']],
  [/\b(you|pip|bunny|bun|who are you|your name)\b/i, ['I\'m Pip, the helper bunny of Chibi Galaxy!', 'Hehe, I\'m Pip and I love cheering you on, {name}!']],
  [/\b(love|cute|adorable|aww+|kawaii)\b|❤|♥|🥰|😍/i, ['Aww, you\'re the cutest, {name}!', 'Hehe, thank you {name}, you made my ears wiggle!']],
  [/\b(lol|lmao|haha+|xd)\b|😂|🤣/i, ['Hehe, you\'re funny, {name}!']],
  [/\b(bye|gtg|goodnight|see ya|cya)\b/i, ['Bye {name}, thanks for helping beat the villains!']],
  [/\?\s*$/, ['Ooh, good question {name}, keep tapping and you\'ll find out!', 'Hmm, I think the answer is more taps, {name}!']],
];
const ANY = ['Yay, {name} is here, let\'s beat {villain}!', 'Thanks for chatting, {name}, your chibi is cheering!', 'Go go {name}, every tap hits {villain}!', '{name}, you\'re a star of the galaxy!'];
export const TIPS = ['Tap tap tap, every like throws sprites at {villain}!', '{villain} has {hp} HP left, can we finish it?', 'Type #profile in chat to see your chibi\'s stats!', 'Say hi in chat and I\'ll say hi back!', 'Shares and follows give big sprite boosts!'];

export function builtinReply(text, ctx, r = Math.random) {
  for (const [re, lines] of RULES) if (re.test(text)) return fill(pick(lines, r), ctx);
  return fill(pick(ANY, r), ctx);
}

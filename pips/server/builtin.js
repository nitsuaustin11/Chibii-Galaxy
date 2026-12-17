// Free built-in replies: used when the AI is off, busy, declines, or says something that fails the safety check.
// {name} = the viewer, {buddy} = the character's name. Every line is one short, friendly sentence.

const pick = (a, r = Math.random) => a[Math.floor(r() * a.length)];
const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');

const RULES = [
  [/\b(hi+|hello+|hey+|yo+|sup|hiya|howdy|good (morning|afternoon|evening))\b/i, ['Hi {name}, so happy you hopped in!', 'Hello {name}, welcome to the stream!', 'Hey {name}, grab a comfy spot and stay a while!']],
  [/\b(who are you|your name|what are you|are you (an? )?(ai|bot|robot))\b/i, ['I\'m {buddy}, the little AI buddy of this stream!', 'Hehe, I\'m {buddy}, the stream\'s tiny AI helper!']],
  [/\b(love|cute|adorable|aww+|kawaii|sweet)\b|❤|♥|🥰|😍/i, ['Aww, you\'re the cutest, {name}!', 'Hehe, thank you {name}, you made my day!']],
  [/\b(lol|lmao|haha+|hehe+|xd|funny)\b|😂|🤣/i, ['Hehe, you\'re so funny, {name}!', 'You made me giggle, {name}!']],
  [/\b(bye|gtg|goodnight|good night|see ya|cya|later)\b/i, ['Bye {name}, thanks for hanging out with us!', 'See you soon, {name}, take care!']],
  [/\b(sad|tired|bored|bad day|stressed)\b|😢|😭/i, ['Sending you a big cozy hug, {name}!', 'I hope the stream makes your day a little brighter, {name}!']],
  [/\b(thanks|thank you|thx|ty)\b/i, ['You\'re so welcome, {name}!', 'Anytime, {name}, you\'re awesome!']],
  [/\b(first time|new here|just joined)\b/i, ['Welcome, {name}, we\'re so glad you found us!']],
  [/\?\s*$/, ['Ooh, good question {name}, let\'s see what the streamer says!', 'Hmm, that\'s a great question, {name}!']],
];
const ANY = ['Yay, {name} is here!', 'Thanks for chatting, {name}!', '{name}, you\'re a star!', 'Hehe, I love that, {name}!', 'Glad you\'re here, {name}!'];

/** A built-in reply to a viewer's message. */
export function builtinReply(text, { name = 'friend', buddy = 'Pip' } = {}, r = Math.random) {
  const v = { name, buddy };
  const t = String(text || '');
  for (const [re, lines] of RULES) if (re.test(t)) return fill(pick(lines, r), v);
  return fill(pick(ANY, r), v);
}

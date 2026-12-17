// Turn a viewer's message into the buddy's one-sentence answer, using the streamer's SAVED persona and context.
// The AI's words always pass cleanReply() (no links, other apps, rude words, money begging) before they are used;
// if the AI fails, declines or says something unsafe, a free built-in reply is used instead.
import { cleanName } from '../src/shared/config.js';
import { chatOk, cleanReply } from '../src/overlay/chat/safety.js';
import { builtinReply } from './builtin.js';
import { PublicError } from './http.js';

/** Check the { name, text } a browser sent and tidy them. */
export function readComment(body) {
  if (typeof body.text !== 'string' || !body.text.trim()) throw new PublicError(400, 'Please include the chat message.');
  if (body.text.length > 500) throw new PublicError(400, 'That chat message is too long.');
  if (body.name != null && typeof body.name !== 'string') throw new PublicError(400, 'The viewer name must be text.');
  const text = body.text.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 200);
  const name = cleanName(String(body.name || '').slice(0, 60), 'friend');
  return { name, text };
}

/** The answer text ('' when the message isn't one to answer). */
export async function answer(deps, cfg, { name, text }) {
  if (!chatOk(text)) return '';
  const platform = cfg.chat.platform === 'none' ? '' : cfg.chat.platform;
  let raw = null;
  try {
    raw = await deps.ai.reply({ persona: cfg.ai.persona, context: cfg.ai.context, note: cfg.ai.note, name, charName: cfg.name, text, platform });
  } catch (e) {
    console.warn('[reply] AI unavailable:', e && e.name ? e.name : 'Error');
  }
  const ok = raw ? cleanReply(raw, cfg.name, { platform }) : null;
  return ok || builtinReply(text, { name, buddy: cfg.name });
}

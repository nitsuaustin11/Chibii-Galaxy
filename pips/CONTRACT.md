# pips: how the pieces fit (build contract)

**pips.** by White Rabbit Solutions: a streamer buys a plan, picks a cute character, shapes where it
peeks into their stream, and gets a private **overlay link**. They open that link in a browser window (or an OBS /
TikTok LIVE Studio browser source), key out the chroma color, and the character pops in from the edges (or sits on a
floating island) and answers their live chat in one short sentence, using the AI on our server.

Every piece below is built separately. Stick to these names and shapes exactly.

## Folder layout (`pips/`)

```
package.json  build.mjs  dev-server.mjs  netlify.toml  firestore.rules  .gitignore
public/                     static files copied to dist/ as is
  index.html                storefront (landing, characters, features, pricing, FAQ)
  dashboard.html            sign in + overlay editor + billing + overlay link
  overlay.html              the overlay itself (opened by the streamer, captured in OBS / LIVE Studio)
  success.html cancel.html  after Stripe Checkout
  privacy.html terms.html   short placeholder legal pages
  css/brand.css             brand tokens + shared components (site pages)
  assets/brand/             logo.svg, favicon.svg
  assets/characters/        lumi.webp, hoot.webp (2D art), thumbnails <id>.webp for all 5
  assets/fonts/             fredoka-latin.woff2
src/
  shared/config.js          settings schema (DONE: read it, don't change names)
  shared/geometry.js        polygon math for edges, entry points, poses        [engine agent]
  characters/index.js       character registry + createCharacter()            [characters agent]
  characters/three/*        copied from app/web/js/three (chibi, face, parts, toon) [characters agent]
  characters/sprite2d.js    2D character with tween animations                [characters agent]
  characters/island.js      floating island art (SVG string builder)          [characters agent]
  overlay/engine.js         createStage(): modes, behaviors, bubble, clip, preview [engine agent]
  overlay/voice.js          chirp voice + click-for-sound chip (from app/web/js/sfx.js) [engine agent]
  overlay/chat/safety.js    chatOk(), cleanReply() (from app/server/bunny-lines.js) [chat agent]
  overlay/chat/responder.js createResponder(): cadence + trigger + turn-taking   [chat agent]
  overlay/chat/tiktok.js    TikTok via Euler WebSocket with a server-made JWT    [chat agent]
  overlay/chat/twitch.js    Twitch anonymous IRC WebSocket                       [chat agent]
  overlay/chat/index.js     connectChat(): picks the source                      [chat agent]
  pages/overlay.js          overlay.html entry: token -> config -> stage + chat + replies [chat agent]
  pages/store.js            index.html entry                                     [site agent]
  pages/dashboard.js        dashboard.html entry: auth, editor, billing          [site agent]
  pages/api.js              fetch helpers for /api/* (adds the Firebase ID token) [site agent]
  pages/auth.js             Firebase Auth client (or dev sign-in)                [site agent]
server/                     server-only code used by the functions               [server agent]
netlify/functions/*.mjs     one file per endpoint                                [server agent]
test/*.test.js              node:test, no network                                [each agent adds its own]
```

`build.mjs` bundles `src/pages/{store,dashboard,overlay}.js` with esbuild (ESM, minified, code splitting, `three`
and `firebase` from node_modules) into `dist/js/`, and copies `public/` into `dist/`. HTML pages load
`<script type="module" src="/js/<page>.js">`. **No inline scripts and no inline event handlers** (the CSP forbids
them). Inline `style=` attributes and `<style>` tags are allowed.

## Brand

**pips.** (a White Rabbit solution). See `BRAND.md`: White Rabbit's graphite + Inter + mono micro-caps + red period,
with the pips twist (rounder cards, pill buttons, burrow cream behind characters, Fredoka wordmark, red pip mark).

## Characters

```js
// src/characters/index.js
export const CHARACTERS = [
  { id: 'pip',   name: 'Pip',   kind: '3d', blurb: 'snow bunny with a bow',  voice: 1.0  },
  { id: 'ember', name: 'Ember', kind: '3d', blurb: 'little fox',             voice: 0.9  },
  { id: 'mocha', name: 'Mocha', kind: '3d', blurb: 'sleepy penguin',         voice: 0.8  },
  { id: 'lumi',  name: 'Lumi',  kind: '2d', blurb: 'pink axolotl',           voice: 1.15 },
  { id: 'hoot',  name: 'Hoot',  kind: '2d', blurb: 'wise little owl',        voice: 0.85 },
]; // each also has thumb: '/assets/characters/<id>.webp'

export async function createCharacter(id, { sizePx }) => Character
// Character:
//   el            HTMLElement, absolutely positionable, box = sizePx wide x sizePx tall.
//                 The character's FEET are at the bottom-center of the box and its head near the top.
//                 The engine moves/rotates `el` with transform; transform-origin is set to "50% 100%" (feet).
//   setSize(px)   resize the box
//   setMood(m)    'content' | 'happy' | 'joy' | 'sad' | 'surprised'
//   talk(on)      mouth/bob while speaking
//   look(x)       -1 (look left) .. 1 (look right), 0 = at the viewer
//   hop()         a small happy hop (tween)
//   update(dt, t) called every frame by the engine (seconds)
//   destroy()
```
3D designs (from `app/web/js/three/parts.js`): pip = `PIP_DESIGN` in `app/web/js/panels/bunny.js`; ember =
STARTERS "Fox"; mocha = STARTERS "Penguin". 2D: lumi = `app/web/assets/chibi/friends/friend-29.webp`,
hoot = `.../friend-26.webp`. No shadows or half-transparent pixels touching the chroma color.

## Stage (overlay engine)

```js
// src/overlay/engine.js
export async function createStage(container, cfg, { mode = 'live', onEvent } = {}) => Stage
// The stage fills `container` and keeps the overlay's design size (designSize(cfg)) scaled to fit ("contain").
// Background = cfg.chroma everywhere (also around the letterbox in live mode).
// Stage:
//   setConfig(cfg)          apply new settings live (editor)
//   say(text, { to, q })    character comes in (if away), shows a speech bubble with typewriter + chirp voice,
//                           then leaves after a while. Returns a Promise that resolves when the bubble is up.
//   preview(i)              EDIT mode: freeze one frame of entry i (edge mode) or island i (island mode):
//                           the character at full depth, at its size, tilted into the screen, with an arrow
//                           drawn from where it enters (A) to where it ends (B) for walk entries.
//   showGuides(on)          EDIT mode: draw the shape outline, numbered entry points, islands
//   destroy()
// onEvent({ type: 'enter'|'leave'|'say', ... }) optional.
```
Rules (austin): in edge mode the character **only ever enters from an edge of the shape and never fully leaves
the edge**: a `peek` entry climbs in over its edge (three pulls with a small hand-over-hand lean, then a hop) up to
`depth` × the character's studio `reach` of its height (Biz about 60%, stout buddies all the way), tilted so the head points into the
screen. No idle side-to-side rocking; a `walk` entry comes in at `t`, walks along the edge to `t2` (and may go back), staying on the
edge. The character is **clipped to the shape** (it appears from behind the shape's edges, like climbing over a
frame). `cfg.shroud.style` picks what goes around the character, in `shroud.color`: `none`; `cloud`, a solid
puffy cloud behind it (edge mode only); `outline`, a hard solid outline around its own shape; or `aura`, stepped
solid rings with a turning ring of dots that gently pulse behind it. All solid, never half-transparent, so the key
stays clean. Island mode: 1-3 floating islands; the character sits on one, bobs,
sometimes hops to another, talks from there. Visits: comes in when there's something to say, or now and then
(every 20-45 s) for a short idle peek; stays 6-10 s idle, longer while talking.

## Chat and replies (overlay page)

```js
// src/overlay/chat/index.js
export function connectChat(cfg, { token, onComment, onStatus }) => { close() }
//   onComment({ user: { id, name }, text, ts })   onStatus('connecting'|'live'|'offline'|'error: ...')
// src/overlay/chat/responder.js
export function createResponder(cfg, { now = Date.now } = {}) => { hear(comment), next() => comment|null }
//   cadence '5s' / '10s': at most one reply per 5 / 10 s, prefers viewers not answered yet, ignores
//   messages older than 30 s.  'called': only messages that start with the trigger (#pip) or mention
//   @<name> (if answerMentions); the trigger/mention is stripped from the text that gets answered.
//   Always skips chatOk() == false messages.
```
TikTok: `POST /api/tiktok-token` -> `{ jwt, uniqueId, wsUrl, expiresAt }`, then
`new WebSocket(wsUrl + '?uniqueId=' + uniqueId + '&jwtKey=' + jwt)`; parse JSON tolerantly (find chat
messages and their comment text + user nickname/uniqueId in whatever envelope arrives); reconnect with backoff;
get a fresh token before `expiresAt`. Twitch: anonymous `wss://irc-ws.chat.twitch.tv:443` (`PASS SCHMOOPIIE`,
`NICK justinfan<random>`, `CAP REQ :twitch.tv/tags`, `JOIN #channel`), parse `PRIVMSG` with `display-name`.

## Overlay link and token

The overlay link is `https://<site>/overlay#t=<token>`. The token sits in the URL **hash** (never sent to servers
or logs by the browser); the page sends it in POST bodies only. Token = 32 random bytes, base64url.

## API (Netlify Functions v2, `export default async (req) => Response`, `export const config = { path }`)

All JSON. Errors: `{ error: "plain sentence" }` with a fitting status. Auth = `Authorization: Bearer <Firebase ID
token>`. Every body is size-checked (max 16 KB) and validated.

| Method + path | Auth | Body -> Response |
| --- | --- | --- |
| GET `/api/public-config` | none | `{ firebase: {apiKey, authDomain, projectId, appId} \| null, devAuth: bool, price: {label}, billing: bool }` |
| GET `/api/me` | user | `{ uid, email, plan: {active, status, renewsAt}, config, overlayToken }` (creates user + token on first call) |
| PUT `/api/config` | user | `{ config }` -> `{ config }` (sanitized + saved) |
| POST `/api/overlay-token` | user | -> `{ overlayToken }` (new token; the old one stops working) |
| POST `/api/checkout` | user | -> `{ url }` Stripe Checkout (subscription) |
| POST `/api/portal` | user | -> `{ url }` Stripe billing portal |
| POST `/api/stripe-webhook` | Stripe signature | updates the plan |
| POST `/api/overlay` | token | `{ t }` -> `{ config: publicView(config), active }` (402 if no active plan) |
| POST `/api/reply` | token | `{ t, name, text }` -> `{ text }` (one sentence; uses the SAVED persona/context) |
| POST `/api/reply-test` | user | `{ text, name }` -> `{ text }` (dashboard test; small daily allowance, works before buying) |
| POST `/api/tiktok-token` | token | `{ t }` -> `{ jwt, uniqueId, wsUrl, expiresAt }` (JWT limited to the saved TikTok username, 1 socket, 1 hour) |

Server code is written as `export function handler(deps) { return async (req) => Response }` plus a default
export that builds real deps lazily (`server/deps.js`). `dev-server.mjs` calls the same handlers with fake deps
(in-memory DB, fake auth "dev:<email>", fake billing, built-in replies) so the whole site runs locally with no keys.
**The fake deps live only in dev-server.mjs / test files and are never imported by a function.**

## Data (Firestore, server-only: `firestore.rules` denies every client read and write)

- `users/{uid}`: `{ email, createdAt, plan: {status, customerId, subscriptionId, currentPeriodEnd}, config,
  overlayToken, testReplies: {day, count} }`
- `tokens/{sha256(token)}`: `{ uid, createdAt }`
- `customers/{stripeCustomerId}`: `{ uid }`
- `limits/{key}`: `{ count, windowStart }` rate-limit counters

## Secrets (Netlify environment variables only; never in files, HTML or the browser)

`FIREBASE_SERVICE_ACCOUNT` (JSON), `ANTHROPIC_API_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`,
`STRIPE_PRICE_ID`, `EULER_API_KEY`, `EULER_ACCOUNT_ID`. Public (safe to show): `PUBLIC_FIREBASE_API_KEY`,
`PUBLIC_FIREBASE_AUTH_DOMAIN`, `PUBLIC_FIREBASE_PROJECT_ID`, `PUBLIC_FIREBASE_APP_ID`, `PUBLIC_PRICE_LABEL`.
Optional: `CLAUDE_MODEL` (default `claude-haiku-5-5`, austin's choice), `SITE_URL`.

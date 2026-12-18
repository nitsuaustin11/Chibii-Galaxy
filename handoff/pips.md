# pips.: handoff

Read [00-START-HERE.md](00-START-HERE.md) first (rules, keys, local setup). Last updated 2026-12-18.

## What it is

**pips. (a White Rabbit solution)**: a product for streamers. A pip is a tiny AI character with its own name and
personality that **peeks into a stream from the edges and answers chat, one short sentence at a time**. The streamer
picks a character, shapes where it peeks in, pastes one private overlay link into OBS or TikTok LIVE Studio, and keys out
the background colour. Planned price: $9.99/month through Stripe.

austin is also using it himself right now: his **bunny pip** on his own TikTok LIVE while he streams himself building his apps.

## Where things are (`pips/`)

| Part | Files |
| --- | --- |
| Storefront | `public/index.html`, `src/pages/store.js` |
| Dashboard (sign in, editor, live preview, overlay link) | `public/dashboard.html`, `src/pages/dashboard.js` |
| Overlay (what goes on stream) | `public/overlay.html`, `src/pages/overlay.js`, `src/overlay/engine.js` |
| Chat sources | `src/overlay/chat/` (`tiktok.js`, `twitch.js`, `responder.js` picks what to answer, `celebrate.js`, `safety.js`) |
| Characters (3 in 3D, 2 in 2D, Biz the ferret from video clips) | `src/characters/` |
| Character studio (team only) | `/studio` |
| Server functions (Netlify) | `server/`, `netlify/functions/`; the AI prompt is `server/ai.js`, TikTok passes `server/euler.js` + `server/tiktok-token.js` |
| Shared settings rules | `src/shared/config.js` |
| Local dev server (pretend database, sign-in and payments) | `dev-server.mjs` |
| Docs | `README.md`, `DEPLOY.md` (going online, click by click), `SECURITY.md`, `CONTRACT.md`, `BRAND.md` |

AI replies use **Claude Haiku 5.5** (about $0.0002 a reply, capped at 1,500 a day per account). The streamer's
**Stream context** and **Note to your pip, right now** go into the system prompt as data, never shown on the overlay.

## Run it on austin's Mac

```bash
cd ~/Chibii-Galaxy/pips && npm install && npm run dev
```
(Or `bash "Start pips.command"`. If he's still on the zip copy, the folder is `~/Chibii-Galaxy-claude-intelligent-heisenberg-pogd49/pips`.)

Then:
1. Open http://localhost:8888 and sign in with any email (test mode). Click **Buy plan** (pretend, free locally).
2. Open **http://localhost:8888/keys** and paste the Claude key, Euler API key and Euler account ID. The page checks
   each looks right (Claude `sk-ant-api…`, account ID = a number), saves them to `pips/.env` on the Mac, and they work
   **without a restart**. It never shows a key back.
3. Dashboard → **AI** → paste the Stream context, **Chat & sound** → Platform TikTok, Username, **Save changes**.
4. **Open overlay window**. It shows a thin dark **crop outline** with a status box: chat status, messages from
   TikTok, comments heard, replies sent. Crop the window capture just inside the line, then click the window and press
   **O** to hide the outline. The same status prints in Terminal as `[chat] …` lines.

The overlay shows only **saved** settings and checks for new ones once a minute; the dashboard preview shows unsaved edits.
That difference confused austin once (pip cut off at the edge): save, then reopen the window.

Tests: `npm test` (68 pass). Build: `npm run build` (writes `dist/`; `npm run dev` builds first).

## What changed in the last session (all pushed)

- Dev server reads keys from `pips/.env` (and the Claude key from `pet/.env` as a fallback) and turns on **real TikTok
  chat** locally when Euler keys are present (before, local TikTok was always pretend).
- **Keys page** at `/keys` (dev server only; refuses saves from other websites by checking the Origin).
- **Crop outline + status panel** in the overlay window (`&outline=1`, which the dashboard's Open button adds; **O** toggles).
- TikTok connection now **keeps checking every 15 s until the LIVE starts** (Euler close code 4404), says "connected"
  only once TikTok actually sends something, and explains each Euler close code (codes from Euler's official
  `@eulerstream/euler-websocket-sdk`).
- The Euler pass request now uses Euler's current JWT format (`metadata` / `api` / `websockets`, from Euler's official
  API client `tiktok-api-sdk`), and failures print Euler's reason with the field it rejected.

## Open problem: TikTok chat not connecting yet (top priority)

Last seen in austin's Terminal: `[euler] JWT request failed with status 422 Validation Error`, then "Claude key: not found".

- Most likely cause: the saved **`EULER_ACCOUNT_ID` isn't a plain number** (Euler's API types it as an integer path
  parameter). The dev server now warns about this at start, and the next failure will name the field. Ask austin to
  re-save it on the Keys page and read you the `[euler]` and `[chat]` lines.
- If the JWT route keeps failing (or his Euler plan doesn't allow JWTs), a dependable fallback for **local** use: connect
  server-side the way **Chibi Galaxy** does (`tiktok-live-connector` with Euler signing and just `EULER_API_KEY`; see
  `app/server/sources/TikTokConnectorSource.js`), and pass comments to the overlay through the dev server. That route is
  proven on his real LIVE.
- The TikTok reader (`parseTikTokFrame`) guesses Euler's JSON layout. If the status shows **messages coming in but 0
  comments heard**, the `[chat]` line includes the message shape (`{messages} WebcastChatMessage …`): fix the parser to match.
- Claude key: austin wasn't sure which of his keys was the Claude one. It starts with `sk-ant-api03-`. He can save it on the Keys page.

## Stream setup austin is using

Stream context he was given (edit freely):
> This is a chill "build with me" stream. I'm vibe coding and testing my own apps and games live with an AI helper,
> then testing them on stream. Today's projects: pips (you! a little AI buddy that chats with viewers), Pudding (a
> virtual pet that gets petted, brushed and bathed), and a bunny animation tester where I'm tuning hops and walks.
> Things will break, look weird or glitch, and that's part of the fun. You're just hanging out watching with chat.
> Cheer when something works, be playful when something breaks, and get curious about what I'm building.

Capture: TikTok LIVE Studio → **Window capture** of the overlay window → crop inside the outline → chroma key green.
Don't resize the window after cropping.

## Going online (not done)

`DEPLOY.md` walks through Netlify + Firebase + Stripe + Euler + Claude, about 45 minutes, all secrets in Netlify
environment variables. As far as this repo shows, pips is **not online yet**; payments and sign-in are only pretend locally.

## Ideas on the roadmap (README)

Real voices (ElevenLabs), noticing scene changes and first-time chatters, a "say this now" button, more characters and art.

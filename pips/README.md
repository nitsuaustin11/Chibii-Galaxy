# pips. — a White Rabbit solution

**Your stream's own AI character.** Stream your own brand or character as a cute AI agent. It peeks into your
stream and chats with your viewers, one short sentence at a time.

A pip is a tiny AI character with its own name and personality. The streamer picks one, shapes where it peeks in,
pastes one private link into OBS or TikTok LIVE Studio, and keys out the background colour.

## What's in it

| Part | Where |
| --- | --- |
| Storefront (home page, pricing, FAQ) | `public/index.html`, `src/pages/store.js` |
| Dashboard (sign in, editor, live preview, billing, overlay link) | `public/dashboard.html`, `src/pages/dashboard.js` |
| The overlay the streamer puts on stream | `public/overlay.html`, `src/pages/overlay.js`, `src/overlay/` |
| Characters (3 in 3D, 2 in 2D, 1 animated from video clips: Biz the ferret) | `src/characters/` (clip player: `clip2d.js`, clips in `public/assets/characters/ferret/`, how they were made: `docs/ferret/WORKFLOW.md`) |
| Server functions (Netlify) | `server/`, `netlify/functions/` |
| Shared settings rules (browser and server) | `src/shared/config.js` |
| Brand rules | `BRAND.md` · build contract: `CONTRACT.md` · security: `SECURITY.md` · going live: `DEPLOY.md` |

### Features
- **Edge mode:** 1 to 8 entry points on the edges of a shape you draw with straight lines; peek or walk A→B.
- **Island mode:** up to 3 floating islands, surrounded by the key colour.
- **Any chroma colour**, a cloud "burrow" behind the pip, size and aspect (9:16, 16:9, 1:1).
- **AI replies** (Claude Haiku) every 5 s, every 10 s, or only when called (`#pip` or `@name`).
- **Stream context** and a **note to your pip, right now** (e.g. "giveaway at 9pm"), both private on the server.
- **Celebrations:** follows, shares, gifts (TikTok) and subs, raids (Twitch) get confetti and a thank-you.
  These lines are built in, so they never use the AI.
- **Voice styles:** chirpy, bubbly, squeaky, sleepy, little robot (made in the browser, no sound files).
- **Plan:** $9.99 / month through Stripe Checkout; cancel in the Stripe billing portal.

## Run it on your computer

On a Mac, the easy way: install Node.js (the LTS version from nodejs.org) once, then paste this into Terminal.
It downloads this branch into your home folder and starts the site (macOS doesn't block it, unlike a double-clicked
file from a ZIP):

```bash
cd ~ && curl -L -o pips.zip https://github.com/nitsuaustin11/Chibii-Galaxy/archive/refs/heads/claude/intelligent-heisenberg-pogd49.zip && unzip -oq pips.zip && bash "Chibii-Galaxy-claude-intelligent-heisenberg-pogd49/pips/Start pips.command"
```

Next time, just run the last part: `bash "Chibii-Galaxy-claude-intelligent-heisenberg-pogd49/pips/Start pips.command"`.
(Double-clicking `Start pips.command` also works once macOS allows it: System Settings, Privacy & Security, Open Anyway.)
Or by hand in a terminal:

```bash
cd pips
npm install
npm run dev
```

Then open http://localhost:8888. Sign in with any email (local test mode); payments are pretend.

**Real keys on your own computer (optional).** The keys stay in a private file, `pips/.env`, which is never
uploaded. The Claude key you already saved for Pudding (`pet/.env`) is picked up too, so you don't need to save it twice.
- `ANTHROPIC_API_KEY`: your pip answers chat with real Claude instead of built-in lines.
- `EULER_API_KEY` and `EULER_ACCOUNT_ID` (from Euler Stream): real TikTok LIVE chat. Twitch chat needs no keys.

The Terminal window says which keys it found when it starts.
Add `&demo=1` to an overlay link to see pretend viewers chatting and celebrating.

```bash
npm test
```

## Character studio (team only)

`/studio` is where the team sets up each character. Pick a character, then one of its animations:

- **Still picture:** click (or drag) where its feet touch the ground and where the middle of its body is. The feet
  point is what sits on an island or edge and what it tilts around; the cloud, aura and speech bubble centre on the
  middle. Arrow keys nudge the chosen point.
- **Startle:** scrub to the frame where it jumps and press *Mark the jump here*. The pop and sparks fire then.
- **Walk:** click the same planted foot at two frames (A and B). The studio works out how fast its feet really move
  and *Use this speed* sets its walk speed, so it doesn't skate. *Test on moving ground* checks it.
- **Other clips:** play them to check the feet stay on the red line.

Climb-in timing, hop height, size, how far in at an edge, idle breathing and talk wiggle are under *Fine controls*.
The live preview on the left shows every change at once. **Save for everyone** stores the tuning on the server
(`tuning/characters`) and every overlay picks it up on its next settings refresh, with no new release.
On the live site only emails in `ADMIN_EMAILS` can open it; on your own computer anyone can. The rules and
starting values are in `src/shared/tuning.js`.

**Adding a walk clip for Biz:** put a see-through `walk.webm` (walking in place, looping) in
`public/assets/characters/ferret/`, add `'walk'` to his `anims` list in `src/characters/index.js`, then set its
speed in the studio.

## What the AI costs (Claude Haiku)

One reply is roughly 800 tokens in and 150 out, about **$0.0002**. A reply every 5 seconds for a 3-hour stream is
at most about 2,000 replies, about **$0.40**. Each account is capped at 1,500 replies a day (`server/http.js`), so
the most one subscriber can cost is about **$0.25 a day**. Celebrations and demo mode cost nothing.

## Roadmap (ideas, not built)
- **Real voices** with ElevenLabs text-to-speech, a few cute voices to pick from (the server would hold the key).
- **Things the pip can notice on stream:** game or scene changes, milestones, "first time chatter" greetings.
- **Say this now:** a button in the dashboard that makes the pip say a line on stream straight away.
- More characters and refined art; per-character animations.

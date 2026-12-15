# Chibi Galaxy: handover for a new Claude Code session

Read this first. It covers where the work lives, how to get access, how to run it, how it's built, what
austin (the owner) has decided, what's still a guess, and what to do next. Last updated 2026-12-15.

## 1. What this is

**Chibi Galaxy** is an idle game that runs on austin's TikTok LIVE. Viewer interactions (taps/likes,
comments, shares, follows, gifts) earn **sprites**, like clicks in an idle game. Each viewer has their own
progress (upgrades, stones, evolutions, achievements). Everyone's sprites add up to grow one shared
**central chibi**.

- It is **not space themed** despite the name. The style is cozy pastel chibi creatures (cream bodies, brown
  outlines, pink cheeks) in a meadow, with game-like bold outlined titles, motion and pops.
- It is a local web page that TikTok LIVE Studio captures. Every on-screen piece is its own capturable
  **pane** so austin can crop and position each one himself.
- A **separate future product** is a reusable stream overlay for other streamers. Keep it apart from this
  game.

## 2. Access: GitHub repo, branch, PR

| What | Where |
| --- | --- |
| Repo | https://github.com/nitsuaustin11/Chibii-Galaxy (owner: `nitsuaustin11`, currently public). It was renamed from `chibii-galaxy`. Old URLs still redirect. |
| Working branch | `claude/project-thread-1ghz71` |
| Pull request | https://github.com/nitsuaustin11/Chibii-Galaxy/pull/1 (open, into `main`, not merged yet) |
| New code | `app/` folder. Everything at the repo root outside `app/` (`*.py`, `Context/`) is the **old 2025 Python version**, kept for reference only. Don't build on it. |

### Getting access from a Claude Code session

- **Claude Code on the web / cloud sessions:** austin connects GitHub at https://claude.ai/connect-github.
  The Claude GitHub App must be installed on the repo
  (https://github.com/apps/claude/installations/select_target). Then add `nitsuaustin11/Chibii-Galaxy` as the
  session's repository.
- **Claude Code on austin's Mac (CLI or desktop app):** the repo must be cloned locally, and git or `gh`
  must be signed in as `nitsuaustin11`:
  ```bash
  # one-time: install GitHub CLI (https://cli.github.com) and sign in
  gh auth login            # choose GitHub.com, HTTPS, log in with a browser
  gh repo clone nitsuaustin11/Chibii-Galaxy
  cd Chibii-Galaxy
  git fetch origin claude/project-thread-1ghz71
  git checkout claude/project-thread-1ghz71
  ```
  Without `gh`: `git clone https://github.com/nitsuaustin11/Chibii-Galaxy.git`. Git asks for the username and a
  personal access token (from GitHub → Settings → Developer settings → Tokens), not the password.
- Keep working on `claude/project-thread-1ghz71` while PR 1 is open. Once it's merged, branch from `main`.

## 3. Secrets: where they live (never commit, never paste in chat)

| Secret | Where it lives | Notes |
| --- | --- | --- |
| Euler Stream API key | `app/.env` as `EULER_API_KEY=` on austin's Mac only | austin has one. Optional: it is only needed when the free tier rate-limits. |
| Firebase service-account key | `app/firebase-service-account.json` on austin's Mac only | **Not set up yet.** Get it from Firebase console → project `chibi-galaxy` → Project settings → Service accounts → Generate new private key. Without it, saves go to `app/data/<streamer>.json`. |
| Firebase web config | not used | austin shared it, but the app saves from the server with the Admin SDK, so browsers can't edit progress. |

`app/.gitignore` already ignores `.env`, `firebase-service-account*.json` and `data/`.
**Note:** the root `.gitignore` (from the old repo) ignores `*.json`. `app/.gitignore` un-ignores
`package.json` and `package-lock.json`. Remember this if you add another JSON file that should be committed.

## 4. Run it

Needs Node.js 20.12+ (22 recommended). There is no build step.

```bash
cd app
npm install
cp .env.example .env     # then fill in EULER_API_KEY if available
npm start                # http://localhost:4747 (binds 127.0.0.1)
npm test                 # node --test, 12 engine tests
npm run preview:build    # writes preview/dist/preview.html (self-contained preview, pretend viewers)
```

| URL | What |
| --- | --- |
| `/control` | Connect to a streamer who is LIVE now (type their username → Connect), simulator buttons, and a live log |
| `/studio` | All 4 panes on a 1920×1080 canvas. Press **E** to drag, resize or hide panes. |
| `/w/chibi`, `/w/viewers`, `/w/sprites`, `/w/bars` | Each pane on its own page. `?view=<id>` pins one screen. `?bg=green` gives a chroma background. |

The non-technical Mac guide for austin is `app/LIVE-TESTING.md`. **austin ran it on a real LIVE on
2026-12-15, and it worked.**

## 5. Architecture (app/)

- **Server** (`server/`): Node ESM, Express 5 and `ws`. It uses `process.loadEnvFile` (no dotenv).
  - `index.js` serves `web/` and `/api/assets` (auto-detects art files, so windows hot-reload them) and `/api/config`. It also runs a WebSocket hub at `/ws` that broadcasts state every 200ms when it changes and batches fx every 80ms. Ops: connect, disconnect, open, sim, wipe (test-lab only), save.
  - `sources/EventSource.js` is a swappable interface with a normalized event shape. `TikTokConnectorSource.js` uses `tiktok-live-connector` 2.6 (unofficial; Euler Stream signing). It also detects **existing followers** from event data (`userIdentity.isFollowerOfAnchor`, `user.followInfo.followStatus`).
  - `engine/game.js` is the `GameEngine`: per-viewer promise chains so no event is dropped, likes/comments/shares/follows/gifts, `#` chat commands, idle payout on next interaction, combo, tap shout-outs, rolling 60s rates with per-second slices, leaderboard, feed and fx. The other engine files: `math.js` (curves), `achievements.js`, `profile.js` (the saved viewer shape).
  - `config/game.js` holds **every tunable number**. Values marked `GUESS` weren't settled by austin.
  - `store/` has `FirestoreStore` (used if the key file exists) and a `LocalJsonStore` fallback. Firestore layout: `streamers/{s}` plus `streamers/{s}/viewers/{tiktokUserId}`, as plain objects with no logins. Saves are batched every 5s.
- **Web** (`web/`): vanilla JS ES modules, no framework.
  - `js/windows.js` lists the panes, their screens, sizes, the rotation timing and the how-to-play timing.
  - `js/frame.js` mounts a pane, scales it, and rotates its screens on the **wall clock**, so separate browser windows stay in sync.
  - `js/panels/*.js` holds one file per screen: chibi, board (leaderboard + feed), profiles, counter, spm, heat, toast. `commands.js` is unused now.
  - `css/theme.css` has the pastel theme, outlined titles, striped bars and keyframes.
- **Preview** (`preview/`): esbuild bundles the real engine into one HTML file with a mock client and inlined art.
  - It is published at https://claude.ai/artifact/S642UG7sgDYQFowXgvt2fK.
- **Art** (`web/assets/`): austin supplies all art. Slot names are in `web/assets/README.md`. austin sends sheets on a gray background and expects them to be cropped, with the background removed.
  - Done so far: the meadow `backgrounds/chibi-scene.webp`, 30 viewer buddies (`chibi/friends/`), stage art picked from those buddies, and 26 icons (`icons/library/`), with slot icons mapped from them.

## 6. Decisions austin has made (don't change without asking)

- Exactly **4 panes**:
  - **chibi world**: the central chibi in the meadow, with viewer buddies wandering. Big moments pop up here.
  - **viewers**: one screen has the leaderboard on top and big moments on the bottom. The other shows keeper cards (3 random viewers, 5s each).
  - **total sprites**: the community total. It **never rotates**.
  - **progress bars**: one screen has the sprites/min 5-tier bar plus 3 vertical top-earner bars. The other has the likes/min "room heat" bar with animated per-second slices.
- Pane switches are **staggered**: viewers switch, +5s bars switch, +5s the how-to-play sheet slides up from the bottom of the chibi pane. The cycle is 15s.
- **No phone frame or phone layout.** austin crops and positions panes himself in LIVE Studio.
- **Avoid clutter.** Only big moments pop up (gifts, evolutions, stage-ups, tap shout-outs).
- Taps float **sprites** (not hearts) off the chibi. If one viewer taps 100+ times within 5 minutes, a shout-out shows their name, their buddy and the sprites earned.
- Idle earnings have **no cap**. Unspent stones **reset on evolve**. Achievements **never reset** across evolutions (firm rule).
- The central chibi's growth is "its own thing", not important for now.
- Existing followers get the follower idle bonus (2x) without a follow event. (Fixed 2026-12-15; not yet confirmed on a real stream.)
- TikTok rules to respect: no QR codes or other-platform info on screen, no gambling-style paid random pulls, don't leave it unattended.

## 7. Open guesses (ask austin before treating as final)

- Idle starts at **0x**: no idle sprites until a viewer spends `#useidle 1`. The 2x follower bonus multiplies that rate. austin has been asked whether everyone should start with some idle; no answer yet.
- Sprites/min tier names and thresholds (Sprinkle 0 / Shower 1K / Downpour 10K / Rainbow 100K / Starstorm 1M).
- Room heat tiers (Cozy / Lively / Buzzing / Party at 0 / 100 / 1K / 10K likes/min).
- Central chibi stages (Egg 0, Hatchling 10K, Puffball 100K, Chibi 1M, Bloom 10M, Grand 100M) and which buddy art is used for each stage.
- Tap shout-out: 100 likes in 5 minutes, at most one per viewer every 15s.
- How-to-play: every 45s, shown for 10s.
- Combo stones (+1 per full minute held at 2x+).

## 8. Next steps

1. austin said there will be "other touch-ups moving forward". Take his feedback as it comes.
2. Confirm the existing-follower fix on a real LIVE: a follower's keeper card should say "follower".
3. Set up Firestore once austin provides the service-account key locally (see section 3).
4. Merge PR 1 when austin is happy.
5. Later: the central chibi's own growth design, more art as austin sends it, and the separate overlay product.

## 9. Reference links

- Design notes on the old repo's mechanics (austin is ~90% happy with them): https://claude.ai/artifact/Gu7eLC9c6yAwLb7wo5zVCF
- Overlay layout draft (older, 2026-12-14): https://claude.ai/artifact/QwNcFAuQP2quUiVRnctxk7
- TikTok LIVE event source research: https://claude.ai/artifact/6YytYjtXvmRwo2Me48hFng. In short, there is no official API. `tiktok-live-connector` and Euler Stream are the practical route, behind the swappable source.
- Live preview (pretend viewers, real engine): https://claude.ai/artifact/S642UG7sgDYQFowXgvt2fK
- Old version (reference only): the Python files at this repo's root.

## 10. Working with austin

- austin is non-technical and on a Mac. Give him click-by-click steps, not jargon.
- He reviews by looking: after changes, rebuild the preview (`npm run preview:build`) and show screenshots.
- Mark anything you decide on his behalf as a guess and ask him.
- Never commit or echo the Euler key or the Firebase key.

# Chibi Galaxy: handover for a new Claude Code session

Read this first. It covers where the work lives, how to get access, how to run it, how it's built, what
austin (the owner) has decided, what's still a guess, and what to do next. Last updated 2026-12-15.

## 1. What this is

**Chibi Galaxy** is an idle game that runs on austin's TikTok LIVE. Viewer interactions (taps/likes,
comments, shares, follows, gifts) earn **sprites**, like clicks in an idle game. Each viewer has their own
progress (upgrades, stones, evolutions, achievements). Everyone's sprites add up, and every sprite is a hit
on the **villain** in the middle of the field (since 2026-12-15; before that a central chibi grew from them).

- It is **not space themed** despite the name. The style is cozy pastel chibi creatures (cream bodies, brown
  outlines, pink cheeks) in a meadow.
- **v2 look (2026-12-15):** austin felt v1's painted sprites and icons looked "cheaply inserted" and that too
  many elements competed. v2 makes the chibi pane a 3D toon meadow (characters built in code from his
  character sheet, 0 credits) and turns the other panes into calm flat cards with one icon set. Outlined game
  text is kept for the hero numbers only. v1 is kept intact (section 2).
- It is a local web page that TikTok LIVE Studio captures. Every on-screen piece is its own capturable
  **pane** so austin can crop and position each one himself.
- A **separate future product** is a reusable stream overlay for other streamers. Keep it apart from this
  game.

## 2. Access: GitHub repo, branch, PR

| What | Where |
| --- | --- |
| Repo | https://github.com/nitsuaustin11/Chibii-Galaxy (owner: `nitsuaustin11`, currently public). It was renamed from `chibii-galaxy`. Old URLs still redirect. |
| Working branch (v2, current) | `claude/intelligent-heisenberg-pogd49`: the clean 3D redesign. No PR yet (austin hasn't approved v2). |
| v1 (the regress point) | `claude/project-thread-1ghz71` at commit `4536af1`, in PR https://github.com/nitsuaustin11/Chibii-Galaxy/pull/1 (open, into `main`). This is the painted-art version austin ran on a real LIVE. v2 did not touch it. |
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
  git fetch origin claude/intelligent-heisenberg-pogd49
  git checkout claude/intelligent-heisenberg-pogd49     # v2
  # to go back to v1:  git checkout claude/project-thread-1ghz71
  ```
  After switching versions, run `npm install` in `app/` once (v2 adds the `three` package).
  Without `gh`: `git clone https://github.com/nitsuaustin11/Chibii-Galaxy.git`. Git asks for the username and a
  personal access token (from GitHub → Settings → Developer settings → Tokens), not the password.
- Work on v2 continues on `claude/intelligent-heisenberg-pogd49`. Leave `claude/project-thread-1ghz71` as it is
  until austin picks a version. If he keeps v2, open a PR for it (to replace or follow PR 1).

## 3. Secrets: where they live (never commit, never paste in chat)

| Secret | Where it lives | Notes |
| --- | --- | --- |
| Euler Stream API key | austin's Mac: `~/ChibiGalaxy/settings/.env` as `EULER_API_KEY=` (the launcher copies it into the game) | austin has one. |
| Firebase service-account key | austin's Mac: `~/ChibiGalaxy/settings/firebase-service-account.json` | austin downloads it: Firebase console → `chibi-galaxy` → Project settings → Service accounts → Generate new private key. The "web config" austin shared earlier is NOT this key. Without it, saves go to `~/ChibiGalaxy/settings/data/<streamer>.json`. |
| Claude API key (optional, for Pip) | austin's Mac: typed on the control page, saved to `~/ChibiGalaxy/settings/data/.bunny.json` (or `ANTHROPIC_API_KEY=` in `settings/.env`) | Only needed if Pip should use Claude. Never sent to the panes. |
| Firebase web config | not used | austin shared it, but the app saves from the server with the Admin SDK, so browsers can't edit progress. |

`app/.gitignore` already ignores `.env`, `firebase-service-account*.json` and `data/`.
**Note:** the root `.gitignore` (from the old repo) ignores `*.json`. `app/.gitignore` un-ignores
`package.json` and `package-lock.json`. Remember this if you add another JSON file that should be committed.

## 4. Run it

**On austin's Mac (how he runs it):** a **Chibi Galaxy** icon on his Desktop (`app/mac/install.sh` puts it there).
Double-clicking it runs `app/mac/launch.sh` (fetched fresh from this branch): it downloads the newest commit only
when it changed, installs Node.js into `~/ChibiGalaxy/node` if the Mac lacks it, runs `npm ci` only when the lockfile
changed, links `~/ChibiGalaxy/settings` (his `.env`, `firebase-service-account.json`, `data/` saves; never touched by
updates), starts the server and opens `/control`. austin chose this over hosting (he doesn't want a paid host).
So every push to this branch reaches him the next time he opens the game. Pushing never interrupts a running game.
The server remembers the LIVE it should be connected to (`autoConnect` in the store's `_app` record) and retries
every 30s (every 2 min after 10 min), so after Connect once it reconnects by itself, also after a restart.
It saves on Control + C, on closing the Terminal window (SIGHUP) and on SIGTERM.
`CONTROL_PASSWORD` and `FIREBASE_SERVICE_ACCOUNT_JSON` are supported too (for hosting someday) but not used.

**Local:** needs Node.js 20.12+ (22 recommended). There is no build step.

```bash
cd app
npm install
cp .env.example .env     # then fill in EULER_API_KEY if available
npm start                # http://localhost:4747 (binds 127.0.0.1)
npm test                 # node --test, 16 engine tests
npm run preview:build    # writes preview/dist/preview.html (self-contained preview, pretend viewers)
```

| URL | What |
| --- | --- |
| `/control` | Connect to a streamer who is LIVE now (type their username → Connect), simulator buttons, and a live log |
| `/studio` | All 5 panes on a 1920×1080 canvas. Press **E** to drag, resize or hide panes. |
| `/w/chibi`, `/w/viewers`, `/w/sprites`, `/w/bars` | Each pane on its own page. `?view=<id>` pins one screen. `?bg=green` gives a chroma background. |
| `/creator.html` | **Character Studio** (public page): build a chibi from the parts library, try moods, save it on the device, share a code/link. |
| `/lab.html` | v2 character lab: the 20 starters, every chibi stage and every mood side by side (`?row=grid` shows the starters straight on; `?row=species`, `?row=stages`, `?row=moods` zoom in). |

The non-technical Mac guide for austin is `app/LIVE-TESTING.md` (setup, a practice run, capturing the panes, a go-live checklist, fixes); keep it in step with features. **austin ran it on a real LIVE on
2026-12-15, and it worked.**

## 5. Architecture (app/)

- **Server** (`server/`): Node ESM, Express 5 and `ws`. It uses `process.loadEnvFile` (no dotenv).
  - `index.js` serves `web/` and `/api/assets` (auto-detects art files, so windows hot-reload them) and `/api/config`. It also runs a WebSocket hub at `/ws` that broadcasts state every 200ms when it changes and batches fx every 80ms. Ops: connect, disconnect, open, sim, wipe (test-lab only), save.
  - `sources/EventSource.js` is a swappable interface with a normalized event shape. `TikTokConnectorSource.js` uses `tiktok-live-connector` 2.6 (unofficial; Euler Stream signing). It also detects **existing followers** from event data (`userIdentity.isFollowerOfAnchor`, `user.followInfo.followStatus`).
  - `engine/game.js` is the `GameEngine`: per-viewer promise chains so no event is dropped, likes/comments/shares/follows/gifts, `#` chat commands, idle payout on next interaction, combo, tap shout-outs, rolling 60s rates with per-second slices, leaderboard, feed and fx.
    It also sends `hello` fx on a viewer's first like of a stream (`isNew` when they never liked, commented or gifted before),
    and `levelup` fx when a viewer's lifetime sprites cross a level line (`viewerLevel` in `math.js`).
    The villains are linear: `centralStage(total)` gives which villain (0–19), the round, its HP progress and the next one (config key is still `centralChibi`, so old saves keep their count). The other engine files: `math.js` (curves), `achievements.js`, `profile.js` (the saved viewer shape).
  - `config/game.js` holds **every tunable number**. Values marked `GUESS` weren't settled by austin.
  - `store/` has `FirestoreStore` (used if the key file exists) and a `LocalJsonStore` fallback. Firestore layout: `streamers/{s}` plus `streamers/{s}/viewers/{tiktokUserId}`, as plain objects with no logins. Saves are batched every 5s.
- **Web** (`web/`): vanilla JS ES modules, no framework.
  - `js/windows.js` lists the panes, their screens, sizes, the rotation timing and the how-to-play timing.
  - `js/frame.js` mounts a pane, scales it, and rotates its screens on the **wall clock**, so separate browser windows stay in sync.
  - `js/panels/*.js` holds one file per screen: `chibi` (3D world + its small HUD), `board` (top keepers + "just now"), `profiles` (keeper card), `counter`, and `spm` / `heat` (both built on `rate.js`).
  - `js/three/` is the v2 3D code. three.js r187 is an npm dependency, served from `node_modules` at `/vendor/three` through an import map in the HTML pages (works offline on stream day).
    - `toon.js`: toon shading with warm shadows and the brown ink outlines.
    - `face.js`: faces painted on a canvas texture, 5 moods (content, happy, joy, sad, surprised) from austin's emotion reel, plus blinking.
    - `parts.js`: the **parts library**. A character is a small *design* record, one pick per slot:
      body (7), color (12), ears & horns (15), head (9), eyes (4), mouth (5), markings (4), arms (4), feet (4), extras (4).
      Also the 20 **starters** copied from austin's chibi sheets, the share code (`CG1-` + one character per slot),
      and `designFor(id)` (a viewer's buddy: a starter with a seeded color/extra, same every stream).
      To add a part: add it to `SLOTS` here, then draw it in `chibi.js` (`build()` has one `case` per option).
    - `chibi.js`: builds any design from lathe shapes (wool, fluff and mane bodies are pressed into the lathe; the face stays smooth for the sticker). `specFor(id, design)` is a viewer's buddy (their own design once accounts exist, otherwise `designFor(id)`); `centralSpec(stage)` builds the villain for a defeat count (`villain: true`: body tint, mean face, cape / spikes / witch hat / crown); `closeupSpec(design)` is the sharper version for the studio.
    - `world.js`: the island, trees, flowers, clouds, buddies walking and hopping, and reactions to game events.
      Sprites pop out of the **buddy of the viewer who earned them** and fly into the growth bar; the big chibi
      bounces as they land. Sprites never come from the big chibi: a brand-new viewer's first sprites come out
      of the picture on their welcome card, and sprites of a viewer still waiting to land aren't drawn.
      `focus(id)` is the **spotlight camera**: it flies in to one buddy and follows it while it keeps wandering
      and hopping as usual (austin: don't change its behaviour); buddies between
      the camera and it step out of view, and only that viewer's sprites fly while it's on.
      Up to **100 buddies** (`MAX_BUDDIES`). The field and camera grow at 25 / 50 / 100 buddies (`FIELD_TIERS`);
      it grows at once and shrinks only after 20s at a smaller size. New buddies land one at a time (faster when
      many are waiting). From 40 buddies on, new ones are built lighter (fewer polygons) to keep the frame rate up.
      `hold(user)` / `release(id, spot)` let the welcome card keep a buddy off the field until it "jumps in".
    - Levels and looks (`parts.js`): `levelTrack(id)` / `buddyDesign(id, level)` give each viewer's buddy one new
      piece per level (an extra, shiny eyes, a head piece, markings, wings, paws, then a new coat color each level).
      `VILLAINS` is the 20 villain looks (same order as the names in config); `villainLook(index)` picks one. `face.js` draws villain moods (smug, mean grin, cackle, hurt, shocked, `ko`). `world.js` runs the K.O. show (`updateKo`: shake 1.4s, poof 0.4s, 5s arrival timed on the real clock); `panels/chibi.js` shows the HP bar, damage numbers and the K.O. / countdown overlays. `/lab.html?row=villains` shows all 20 (`&mood=ko` etc.).
    - `portrait.js`: renders a viewer's buddy (or any design) once to a picture for the flat panes and the studio's thumbnails.
  - `creator.html` + `js/creator.js`: the public **Character Studio** (no server calls; saves to the browser's localStorage key `chibi-galaxy.my-chibi`).
  - `js/icons.js`: the one SVG icon set used everywhere.
  - `css/theme.css`: v2 tokens and the quiet card style. The Fredoka font is local (`web/assets/fonts/`).
- **Preview** (`preview/`): esbuild bundles the real engine, three.js and the font into one HTML file with a mock client.
  `npm run preview:build` also writes `preview/dist/creator.html`, the studio as one file.
  - Character Studio: https://claude.ai/artifact/75bgZwYVtSzbQCbwwStTVB
  - v2: https://claude.ai/artifact/8oA5QYUEQd4SE1f1JwuFJ1
  - v1 (left as it was): https://claude.ai/artifact/S642UG7sgDYQFowXgvt2fK
- **Art** (`web/assets/`): v2 loads none of it (everything is drawn in code); it stays for v1 and as reference.
  New art now follows `ASSET-WORKFLOWS.md` at the repo root: free code-built first, and **no Higgsfield
  credits without austin's approval of a priced workflow**.

## 6. Decisions austin has made (don't change without asking)

- **6 panes** (the title was added 2026-12-15 to fill the empty top of a phone-shaped LIVE; Pip's pane the same day):
  - **bunny**: Pip, the AI helper bunny (austin, 2026-12-15): **its own phone-shaped green screen** (1080×1920), opened
    as a separate browser window (`/w/bunny`, button "Open as its own phone-size window" → `?popup=1`, sized to 9:16).
    austin lays that window over his TikTok LIVE and chroma-keys it, so Pip appears **in front of the panels**. It is
    NOT part of `/studio` or the panes' layout (`own: true` in `windows.js`); the preview shows it as a separate phone.
    Pip pops in and out from the edges of that phone screen like a random pop-up character. **Rule (austin): Pip only peeks in from a side, a corner or the top,
    tilted as if poking its face in from outside, and never walks into the screen**; a puffy tan cloud comes in with
    it so the panels behind get a soft edge (solid, not a fade, so the chroma key stays clean). Pip answers
    **one chat message every 5 seconds, one sentence max**, preferring viewers it hasn't answered yet; chirpy murmur
    voice. Nothing half-transparent on the green (no shadow under Pip). (A first version put Pip in its own small
    strip with the viewer's buddy next to it, and a second laid Pip over the whole wide studio screen: austin said
    both were the wrong idea.) Brain: free built-in replies, a free local AI (Ollama), or Claude with austin's key.
    austin plays his own non-copyright music from YouTube in a separate tab.
  - **Sound effects** for joins, big events and the K.O. play from the chibi pane only (austin, 2026-12-15), kept
    sparse ("too many dings"): no sound for level ups, achievements or roses; each sound waits before repeating.
  - **title**: "CHIBI Galaxy" and which villain everyone is fighting. Never rotates.
  - **chibi world**: the villain in the meadow, with viewer buddies wandering. Big moments pop up here.
    Every sprite flies from the viewer's buddy into the villain; its HP bar counts down. HP gone: "K.O.!", poof,
    "A new enemy is arriving…" with a 5 second countdown while the next one rises out of the ground (austin's ask).
  - **viewers**: one screen has the leaderboard on top and big moments on the bottom. The other shows keeper cards (3 random viewers, 5s each).
  - **total sprites**: the community total. It **never rotates**.
  - **progress bars**: one screen has the sprites/min 5-tier bar plus 3 vertical top-earner bars. The other has the likes/min "room heat" bar with animated per-second slices.
- Pane switches are **staggered**: viewers switch, +5s bars switch, +5s the how-to-play sheet slides up from the bottom of the chibi pane (every 30s for 5s, never during the spotlight). The pane cycle is 15s.
- **No phone frame or phone layout.** austin crops and positions panes himself in LIVE Studio.
- **Avoid clutter.** Only big moments pop up (gifts, evolutions, stage-ups, tap shout-outs).
- Taps float **sprites** (not hearts) off the chibi. If one viewer taps 100+ times within 5 minutes, a shout-out shows their name, their buddy and the sprites earned. (v2: the sprites then fly into the chibi's growth bar, so viewers see their taps fill it.)
- v2 changed the look of two screens without asking (same data, same rules): the top 3 earners on the
  sprites/min screen are rows with buddy pictures instead of 3 vertical tubes, and both per-minute screens show
  the per-second history as a soft area line instead of bar slices. Ask austin whether he wants the old shapes back.
- Idle earnings have **no cap**. Unspent stones **reset on evolve**. Achievements **never reset** across evolutions (firm rule).
- The middle character is a **villain** everyone defeats together, not a chibi that grows (austin, 2026-12-15). The total sprites still show.
- Existing followers get the follower idle bonus (2x) without a follow event. (Fixed 2026-12-15; not yet confirmed on a real stream.)
- TikTok rules to respect: no QR codes or other-platform info on screen, no gambling-style paid random pulls, don't leave it unattended.

## 7. Open guesses (ask austin before treating as final)

- Idle starts at **0x**: no idle sprites until a viewer spends `#useidle 1`. The 2x follower bonus multiplies that rate. austin has been asked whether everyone should start with some idle; no answer yet.
- Sprites/min tier names and thresholds (Sprinkle 0 / Shower 1K / Downpour 10K / Rainbow 100K / Starstorm 1M).
- Room heat tiers (Cozy / Lively / Buzzing / Party at 0 / 100 / 1K / 10K likes/min).
- Villain HP is austin's (2026-12-15): **1,000 for villains 1–5, 5,000 for 6–10, 10,000 for every one after** (round 2+
  stays at 10,000: my reading, ask if round 2 should start cheap again). `hpTiers` in config. Villain progress is
  `community.villainDamage`, counted separately from total sprites and starting at 0 for older saves, so austin's
  save met Grumble first instead of jumping to villain 19 (my call: ask if he'd rather it follow the total).
- Villains: 20 in a row, then round 2 starts with the first. Extra damage carries over to the
  next villain (a huge gift can arrive it half-beaten). The 20 names (Grumble, Sir Sulk, Pouty Puff, Hexie, Snarl,
  Baron Boo, Thornbun, Gloomcap, Captain Cranky, Frostfang, Mudmuffin, Spitespark, Duchess Drizzle, Grizzlefang,
  Count Crumb, Bogbelly, Jinx, Lord Lurk, Rumblehorn, King Grumpus) and their looks. The villain cackles when nobody
  has attacked for 20s and looks worried under 25% HP. The title's line "Tap together to defeat X!".
- Viewer levels: **1,000 lifetime sprites per level**, and the unlock order (an extra, shiny eyes, then a head piece,
  markings, wings and paws in a seeded order, then a new coat color every level).
- First-like welcome card: one per viewer per stream; "A new keeper joined!" only when they have never liked,
  commented or gifted before, otherwise "Welcome back!". Shown 2.6s (1.5s when others wait), at most 5 waiting
  (older ones skip the card and just land), and it waits while the how-to-play sheet is up.
- Field size: zooms out at 25 / 50 / 100 buddies (1.4x / 1.8x / 2.4x wider). Lighter buddies from 40 on.
- Spotlight: every 15s for 5s (austin's numbers), starting 7.5s after the how-to sheet so they never overlap (`SPOTLIGHT` in
  `windows.js`). Who gets it: a viewer on the island who helped in the last 10 minutes, taking turns (longest
  since their last spotlight first, then most sprites/min). What it shows: name + level, sprites a minute (and a
  second), Power (sprites per tap, combo, share, idle per minute), Stones (upgrade + power stones), and upgrade
  levels. Welcome cards wait during it (one already showing lands right away).
- Who is on the field: a viewer's chibi lands on any interaction (like, comment, share, follow, gift) and leaves
  **30 seconds** after their last one (austin's choice; watching alone doesn't keep a chibi on the field).
  Set in `rates.fieldLeaveMs` (config) and `QUIET_LEAVE_S` in `world.js`; keep the two in step.
- A viewer's own sprites-a-minute bar (spotlight + keeper card): 5 steps named like the community bar,
  Sprinkle 0 / Shower 60 / Downpour 300 / Rainbow 1,500 / Starstorm 6,000 a minute (`rates.viewerSpmTiers`).
- The keeper card's big number is now **sprites added to the chibi** (lifetime, what they put into the shared
  total, austin's ask); their spendable run sprites moved to the Evolution line.
- Name tags on every buddy: in a crowd, names that would cover each other take turns (most recently active first).
- The "Lv N!" tag over a buddy when it levels up, and the small evolution window (top-left: now → next, "12/20 · round 2").
- Tap shout-out: 100 likes in 5 minutes, at most one per viewer every 15s.
- How-to-play: every 30s, shown for 5s (austin), never while the spotlight is on.
- Combo stones (+1 per full minute held at 2x+).
- v2 (decided on austin's behalf, ask him):
  - The chibi's mood follows the room: happy while people help, content after 12 quiet seconds, sad after
    2.5 quiet minutes (the egg stays content).
  - Each viewer's buddy is one of the 20 starters (with a seeded color and extra), picked from their id.
  - Character Studio: the 20 starters and their names, the part names, the "Surprise me" rules, and the
    "Coming soon: claim your account…" line. The crown and eggshell are kept out of the studio as
    growth rewards for the central chibi.
  - Cuteness pass on every face: eyes wider apart and a bit higher, rounder with bigger shine, tiny mouth, cheeks closer to the eyes (matched to austin's sheets).
  - Every comment earns 10 sprites, even short or repeated ones (only stones check length and repeats).
    Fine as is, or should spam earn nothing?

- Pip's name, look (snow-white tall-eared bunny with a bow), size (`SIZE` in `panels/bunny.js`: 0.15 of the screen
  width; austin wants it "way smaller" eventually) and its built-in lines; the "Pip · AI bunny" line in the bubble.
  Peeks: 6-10s when nobody chats (up to 40s while answering), then away 15-40s; chat brings Pip back at once.
  Someone Pip already answered waits 15s unless nobody else is waiting. When nothing needs answering for 35s, Pip says
  a game tip. Pip also cheers when a villain is beaten.
- Claude model for Pip: the control page offers **Opus 5.5** (Anthropic's default pick, about $0.005 a reply, so up to
  ~$3.50 an hour if chat is busy enough for a reply every 5 seconds) and **Haiku 5.5** (about 40x cheaper, ~$0.10 an
  hour). The default brain is `auto`, which uses Claude only if a key is saved. Ask austin which model he wants.
- The sounds themselves (all synthesized; easy to swap for files later).

## 8. Next steps

1. austin reviews v2 (preview link in section 9) and picks v2 or v1. Then take his touch-ups as they come.
2. Confirm the existing-follower fix on a real LIVE: a follower's keeper card should say "follower".
3. Set up Firestore once austin provides the service-account key locally (see section 3).
4. Merge PR 1 when austin is happy.
5. Character Studio → accounts (austin's plan): a standalone site where a viewer claims their TikTok name,
   makes their chibi, sees their profile and spends upgrades with buttons. The pieces are ready on the
   game side: the profile would store a `design` (the same record as `parts.js`), the server sends it with
   the viewer, and `world.js` already passes `u.design` to `specFor`. Needs: a claim/login method (ask
   austin), a `design` field on the profile, and an endpoint to save it.
6. Milestone / achievement showings of a keeper's profile (austin: "have that in mind until we figure out a way").
   Keep them from crowding the screen; the welcome card's queue is the place to start.
7. Check the frame rate with 100 chibis on the **stream PC** (tests here only ran on a software renderer).
   If it stutters, lower `LITE_FROM` or `MAX_BUDDIES` in `world.js`.
8. More parts as austin sends sheets (each new option is a few lines in `parts.js` + `chibi.js`).
9. Later: exponential growth instead of linear (austin's plan), the central chibi's own growth design, more art as austin sends it, and the separate overlay product.

## 9. Reference links

- Design notes on the old repo's mechanics (austin is ~90% happy with them): https://claude.ai/artifact/Gu7eLC9c6yAwLb7wo5zVCF
- Overlay layout draft (older, 2026-12-14): https://claude.ai/artifact/QwNcFAuQP2quUiVRnctxk7
- TikTok LIVE event source research: https://claude.ai/artifact/6YytYjtXvmRwo2Me48hFng. In short, there is no official API. `tiktok-live-connector` and Euler Stream are the practical route, behind the swappable source.
- Live preview v2 (pretend viewers, real engine): https://claude.ai/artifact/8oA5QYUEQd4SE1f1JwuFJ1
- Live preview v1: https://claude.ai/artifact/S642UG7sgDYQFowXgvt2fK
- Character Studio (public page, one file): https://claude.ai/artifact/75bgZwYVtSzbQCbwwStTVB
- Old version (reference only): the Python files at this repo's root.

## 10. Working with austin

- austin is non-technical and on a Mac. Give him click-by-click steps, not jargon.
- He reviews by looking: after changes, rebuild the preview (`npm run preview:build`) and show screenshots.
- Mark anything you decide on his behalf as a guess and ask him.
- Never commit or echo the Euler key or the Firebase key.
- Be careful with his budget: no Higgsfield credits without an approved, priced workflow
  (`ASSET-WORKFLOWS.md`), and no long multi-agent review runs. Keep each task simple and direct.

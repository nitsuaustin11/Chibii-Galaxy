# Chibi Galaxy (web app)

A cozy idle game for a TikTok LIVE. Viewers' taps, comments, shares, follows and gifts earn sprites,
level up their own progress, and team up to defeat a line of cute villains with their sprites.

Everything on screen lives in one of 4 **panes**, so TikTok LIVE Studio can capture each one as a separate,
shapeable region. Nothing depends on being next to anything else.

> The old Python code at the repo root is kept for reference only. This folder is the fresh rebuild.

## Run it

**On a Mac, the easy way:** `app/mac/install.sh` puts a **Chibi Galaxy** icon on the Desktop. Double-clicking it
updates the game to the newest version, installs anything missing and starts it. See [LIVE-TESTING.md](LIVE-TESTING.md).
With Firestore the game saves every 30s (free-plan friendly).

**Local:** needs Node.js 20.12 or newer.

```bash
cd app
npm install
npm start
```

Then open:

| Page | What it is |
| --- | --- |
| http://localhost:4747/control | **Your control panel**: type a streamer's username to connect, or simulate viewers. Not for capture. |
| http://localhost:4747/studio | All windows on one 1920×1080 screen with gaps between them. Press **E** to drag/resize/hide panels and pick a background. |
| http://localhost:4747/ | Every window with its own link and size. |
| http://localhost:4747/w/&lt;name&gt; | One window on its own page, scaled to fill the browser window. |

There are 5 panes, each showing one screen at a time. Panes that rotate take turns: the viewers pane switches, 5 seconds later the bars pane switches, 5 seconds after that the how-to-play sheet slides up in the chibi pane, and the cycle repeats every 15 seconds:

| Pane | Size | Screens |
| --- | --- | --- |
| `/w/title` | 800×180 | "CHIBI Galaxy" and which villain everyone is fighting (never rotates) |
| `/w/chibi` | 600×880 | 3D meadow: the villain (HP bar, enemy N/20) plus a buddy for every viewer who liked, commented, shared, followed or gifted in the last 30 seconds (watching alone doesn't count). Every buddy wears its name. Each tap pops sprites out of that viewer's buddy that hit the villain (damage numbers pop off it). HP gone: K.O., poof, then a 5 second countdown while the next villain rises out of the ground. Every 15s the camera spotlights one viewer for 5s (sprites a minute, power, stones, upgrades). Big moments (gifts, evolutions, a 100-tap shout-out) get one banner at a time. A how-to-play sheet slides up for 5s every 30s (never during a spotlight). |
| `/w/viewers` | 440×880 | leaderboard on top + big moments below / keeper cards (3 random viewers, 5s each) |
| `/w/sprites` | 800×200 | community sprites (never rotates) |
| `/w/bars` | 800×300 | sprites per minute (5 tiers) + top 3 earners right now / room heat (likes per minute) |

Add `?view=board` (any screen id) to pin one screen.
Add `?bg=green` (or `magenta`, `cream`, `meadow`, `dark`, `transparent`) to any window or the studio.

### Two ways to capture in LIVE Studio

1. **One browser window, many regions.** Open `/studio` full screen, then in LIVE Studio add a capture per
   panel and crop it to that panel. Panels have gaps between them so crops are clean.
2. **One browser window per panel.** Open `/w/chibi`, `/w/viewers`, `/w/sprites`, `/w/bars` each in its own small browser
   window and add each as a window capture.

## Testing with a real stream

Step-by-step Mac guide for non-developers: [LIVE-TESTING.md](LIVE-TESTING.md).


1. In the control panel, type the streamer's TikTok username (with or without `@`) and press **Connect**.
   They must be live at that moment.
2. Go to their LIVE and tap, comment, share, follow, gift. Everything shows up in the windows and the log.
3. Chat commands work from the real chat: `#usemulti 1`, `#useidle 1`, `#useshare 1`, `#profile`,
   `#evolve like|idle|share|combo|stones` (`max` instead of a number spends every stone).

Each streamer gets their own save. The **test-lab** save is for simulator play and is the only one the panel
can wipe. Simulated viewers always get a `sim_` id so they never mix with real ones.

## Saving progress (Firebase)

Every viewer is one plain data object keyed by their TikTok user id: no emails, no logins.

```
streamers/{streamer}                     { totalSprites, players, updatedAt }
streamers/{streamer}/viewers/{viewerId}  { id, handle, nickname, sprites, lifetimeSprites, upgradeStones,
                                           levels, bonuses, power, run, life, achievements, ... }
```

The full shape is in `server/engine/profile.js`. Changes are saved in batches every 5 seconds and on exit.

Without Firebase set up, the same data is saved to `app/data/<streamer>.json`, so you can test right away.

To switch on Firestore:

1. In the [Firebase console](https://console.firebase.google.com/) open the project (`chibi-galaxy`) and
   add a **Firestore Database** if it doesn't have one yet (production mode is fine).
   The web "firebaseConfig" snippet isn't used: the game saves from your computer with a private key,
   so nobody can edit viewers' progress from a browser.
2. Project settings → Service accounts → **Generate new private key**. Save the file as
   `app/firebase-service-account.json` (it's git-ignored; never share it).
3. `cp .env.example .env` and check `FIREBASE_SERVICE_ACCOUNT` points at that file.
4. Restart. The control panel shows "Saving to: Firestore (your-project-id)".

## How TikTok events get in

`server/sources/EventSource.js` defines one small interface and one normalized event shape. Today
`TikTokConnectorSource` fills it using [tiktok-live-connector](https://www.npmjs.com/package/tiktok-live-connector)
(unofficial, signs through Euler Stream). If TikTok breaks it, or for the future overlay product, a different
source (for example Euler's hosted WebSocket) can be dropped in without touching the game.

The connector works without a key on Euler's free tier. If connecting starts failing with rate-limit errors,
put an Euler Stream key in `.env` as `EULER_API_KEY`.

## Where to change things

| You want to… | Edit |
| --- | --- |
| Tune any number (rates, curves, milestones, stage thresholds) | `server/config/game.js` |
| Add/rename achievements | `server/engine/achievements.js` |
| Change the 3D characters or their moods | `web/js/three/parts.js` (the parts library: every option, the 20 starters, share codes), `web/js/three/chibi.js` (how each part is shaped), `web/js/three/face.js` (expressions). Open `/lab.html?row=grid` to see every starter, `/creator.html` to try parts. |
| Change the meadow, camera or sprite effects | `web/js/three/world.js` |
| Change icons | `web/js/icons.js` (one SVG set for every pane) |
| Change colors/fonts | top of `web/css/theme.css` |
| Change a window's look | `web/js/panels/<name>.js` |
| Add a new window | add a panel file and one line in `web/js/windows.js` |

## Preview without the server

`npm run preview:build` writes `preview/dist/preview.html`: one self-contained page with every window and pretend
viewers, running the real game engine in the browser. Handy for sharing a look without running anything.

## Tests

```bash
npm test
```

# Pudding (procedural AI pet): handoff

Read [00-START-HERE.md](00-START-HERE.md) first (rules, keys, local setup). Last updated 2026-12-18.

## What it is

Three experiments in `pet/`, all about making a character feel alive cheaply:

1. **Pudding**, a procedural pet (`/`): a 2D-drawn cat in a little 3D room. No pre-made animation: a skeleton with
   planted, stepping feet, spring ears and tail, a face with 8 moods, squash and stretch. A free needs-based brain
   (energy, tummy, play, love) picks what to do; typing to it asks **Claude Haiku** for a mood, action and emote.
   Care tools: **Hand** (pet), **Brush**, **Bath** (press on Pudding).
2. **Dream mode** (on both pages): streams the drawn scene to a **realtime AI video model** that restyles it live
   (real kitten, clay, crochet, storybook, "2D chibi", anything typed), while the real game keeps running underneath.
3. **Hop test** (`/hop.html`): austin's own bunny, drawn from **his Midjourney frames as a flip book**, hopping left
   and right in a side-view room. This is the start of his "2D sprite character + AI smooths between frames" idea.

## Run it

```bash
cd ~/Chibii-Galaxy/pet && npm install && npm start
```
(Or `bash "Start pet.command"`; zip copy folder: `~/Chibii-Galaxy-claude-intelligent-heisenberg-pogd49/pet`.)
Opens http://localhost:8899. Keys go in `pet/.env`: `ANTHROPIC_API_KEY` (brain), `FAL_KEY` (Dream, starting pictures),
optional `DECART_API_KEY`. Tests: `npm test`.

## Files

| File | What |
| --- | --- |
| `server.mjs` | Serves pages; `/api/brain` (Claude Haiku, 30/min cap); `/api/dream`, `/api/dream-token`, `/api/fal/proxy` (keeps the fal key server-side); `/api/dream-picture` (FLUX.2 klein starting picture) |
| `public/js/world.js`, `pet.js`, `brain.js`, `main.js` | Room + camera, the skeleton and drawing, the needs brain, the page (care tools, `doing()` words for the AI, `startPose()`) |
| `public/js/dream.js` | Shared Dream mode: `initDream({ render, makeCamera, focus, doing, startPose, frameAnchor })` |
| `public/hop.html`, `public/js/hop.js` | Hop test; frame data in `META` (size + eye pin per frame), the hop cycle in `HOP` |
| `public/sprites/bunny-hop/{a1..a6,b1..b6}.png` | 12 frames cut from austin's two side-hop sheets (sheet 1 = a, sheet 2 = b; frame 6 = sitting) |
| `art/` | `bunny-reference.png`, `bunny-sheet.png`, `bunny-room.png`, public so Midjourney can use them by URL (`https://raw.githubusercontent.com/nitsuaustin11/Chibii-Galaxy/claude/intelligent-heisenberg-pogd49/pet/art/<name>.png`). Offer to remove them if austin wants them private. |
| `lab/` | Source of the animation lab artifact (see 00-START-HERE.md section 5); `lab/frames/*.webp` are the 12 frames, small |

## Dream mode: how it works and what it costs

- Default model **Eden Live 5B on fal.ai**: about **$0.0035 a second, at least 10 seconds a session** (~$0.04 a test,
  ~$0.21 a minute). Also Eden 14B (~$0.01/s), Lucy 2.6/2.5 (~$0.02/s; fal retires 2.5 on Dec 27, 2026), Decart Lucy
  Restyle 2 (~$0.01/s). Guard rails: 2-minute sessions, 10 sessions per server start, stops when the tab hides.
- Eden is driven through fal's WebRTC bridge: a `configure` message with `{prompt, image_url (starting picture, small
  data URL), enable_prompt_expansion:false, seed}`, then `{type:'prompt'}` for live words and `{type:'stop'}`. The seed is a
  hash of the style text, so a style always looks the same.
- **Help the AI see the character:** "dim the room" darkens everything but the character; "close-up" follows it.
- **Live words:** "Tell the AI what's happening" sends lines like "being brushed" / "getting a bath" when they change.
- **Starting picture** (Pudding): FLUX.2 klein 4B edit on fal (about 1–2¢, 10 per server start) redraws the room's
  exact layout with austin's character in it; saved in the browser. The hop page instead uses its own first frame (free).
- The "What the AI gets" panel shows the video sent, the starting picture and every line of words, live.

austin's verdict so far: crochet looked "5 times better"; general AI restyling is splotchy and drifts, which is why he moved
to 2D sprite frames that the AI only smooths.

## Direction change (2026-12-17): 3D bunny, not 2D sprites

austin's call: the 2D sprite approach is dropped. The realtime video models handle a 3D space better than flat
illustration; the left/right hop test was only a test of the model. Pudding's procedural movement worked well, so the
same idea now drives **Pip, a 3D bunny** (`/bunny.html`): his cream bunny built from 3D shapes (Chibi Galaxy's toon look,
`public/js/toon.js` copied from `app/`), simple bunny hop movement, generic 3D room, ball, bowl, box and bed.
Files: `public/js/bunny.js` (the rig and hops, same interface as `pet.js` so `brain.js` drives it unchanged),
`public/js/room3d.js` (three.js drawing; same pinhole camera as `world.js`, x flipped), `public/js/bunny-main.js`
(the page). three.js comes from `node_modules` (`/vendor/three/`), so austin needs `npm install` once (the start
script does it).

Dream mode (both pages) now **holds the game perfectly still** from Start until the first restyled picture arrives
(`dream.holding`), in the start pose, so the frames match the starting picture. New free buttons: **Save the start
frame** (downloads exactly what the model gets) and **Use my own starting picture**. austin will send a picture of
exactly what the AI should make from the start frame; it goes in through that button (or can be baked in as the
default later). On Pip's page "Help the AI see Pip" (dimming) is off by default so the frames match a clean picture
(my call). The 4 earlier hop-page fixes are moot now that the hop test is dropped (the shared starting-picture key
bug is fixed: each page has its own key).

**Starting picture (2026-12-17):** austin made one in Midjourney from the start frame (`pet/art/pip-start-frame.png` +
`bunny-reference.png`, `--ar 20:11`). It's built in as Pip's default (`public/pip-start.jpg`, original at
`pet/art/pip-start-midjourney.png`) through `initDream({ defaultAnchor })`; a picture he uploads, or a saved one, takes
its place. Replaced the same evening by his final, sunlit version, **"Pip's home"** (`pet/art/pip-home.png`): austin
calls it the perfect final image; the goal is bringing exactly this to life. "Pip's home" is also the first and default
style in Pip's style list, a full written description of that scene so every session aims for it (the same words always
get the same seed). Next: a live Eden session to see if the dream holds the look.

**Character-only dream layer + touch care (2026-12-17, late):**
- Dream mode on Pip's page has **Character only** (on by default): the AI gets just Pip on flat green (`render(..., {charOnly})`),
  its own starting picture (`public/pip-char.jpg`, austin's bunny cut out of "Pip's home" onto green) and a prompt that
  keeps the background green. The page keys the result (`public/js/keyer.js`: WebGL green key x the game's blurred
  outline of Pip) and lays it over the room: `public/pip-room.jpg` (austin's empty-room picture; original `pet/art/pip-room.png`) with the ball and treats drawn by the game in front of or behind Pip by depth, or
  the 3D room until then. The AI runs late, so the outline, shadow and foam use Pip's pose from that long ago
  (`rigs` history; delay from Eden's `latency_ms`, then measured by matching the game's and the AI's bunny paths).
- Care (`public/js/care.js`): hand / brush / soap under the pointer; `stage.pick` finds head / back / belly.
  Head → sits and bows into the hand; back (top and sides of the body) → long loaf, back arched up; belly (middle
  of the chest, underside) → turns side-on and rolls onto its back. Strokes drag the body on a spring. Brush throws
  fluff; soap sticks foam to the fur where you scrub (moves with Pip), bubbles rise; after ~5.5 s Pip shakes it off.
- Words for the AI come from `care.describe()` and go **first** in the prompt; updates are sent within 0.7 s.
- Character-only mode has its own words (austin, 2026-12-18): each style's third entry in `PRESETS` describes Pip alone
  (shown in the Style box when the mode is on), `DOING_ALONE` and `care.describe(now, true)` name only what Pip's body
  does: no room, objects, hand, brush or sponge, which the game draws on top.
- The painted room (`pip-room.jpg`) is the room all the time on Pip's page, not only in dream mode.
- Xmax reference pictures go by their public GitHub address: Xmax storage refuses uploads from a page on localhost.

**Xmax (2026-12-18):** second live video service, under Model in dream mode when `XMAX_API_KEY` is in `pet/.env`
(see pet/README "Xmax"). Temporary per-session keys with a points cap from `/api/xmax-key`, switched off via
`/api/xmax-end`. Pricing (their docs): billed per second from connection, X2.2 1 point/s (about ¥0.0056/s), Flash
0.5 point/s. Not yet tested against the real service (the workspace can't reach it): austin's first run is the test.

**Pip v2 (2026-12-18, `pip2.html`):** Pip built from 3D parts made from austin's art. Parts sheet: 12 parts, 7 generated
(left/right are one model): head (blank: the animated face sticker stays on top), ear, body, haunch, back foot, front
paw, tail; the face is not generated. Each: one Seedream picture (1 credit, from `bunny-reference.png`) then Rodin 2.5
Fast image-to-3D (3 credits): **28 credits total** (austin's cap: 5 per part, 75 total). GLB addresses in
`public/models/pip-v2/parts.json`; the server downloads each on first use (`*.glb` gitignored). `stage.wear(kit)` in
room3d.js recolours each part in the toon look, outlines it, turns image-front (+z) to part-front (+x) and stretches it
into the box the simple shape filled, so the rig and all animation drive it unchanged. Not yet seen with the real
parts (the workspace can't download them): orientation of each part may need a tweak after austin looks.
**Verdict (austin, 2026-12-18): Pip v2 looked "absolutely terrifying"; dropped.** Instead the simple-shapes Pip got fur
(`public/js/fur.js`): 16 shell layers per furry part (body, head with a bare face patch, haunches, feet, tail; ears
stay smooth), soft tapered hairs (alpha-to-coverage), slight droop and sway, ink outline hidden under the fur.
**Fur removed again and the follow camera added (austin, 2026-12-18):** austin found the AI does much better when the
character doesn't move around the screen. So Pip (simple shapes, no fur) always stays in the same spot at the same
size: `followFor(rig, cm)` in bunny-main.js zooms and moves every picture (page, AI feed, cut-out mask, painted room,
overlays) so Pip's feet sit at 90% down, centred, and Pip from feet to ear tips (`PIP_TALL` 1.15 m) fills 80% of the
height; the room slides by. Clicks are mapped back through it (`viewFollow`). The close-up option is gone (always on).
`pip-start.jpg` and `pip-char.jpg` were re-cut from "Pip's home" to this framing. Fur code deleted.

Higgsfield: on hold (austin, 2026-12-17); later that night he OK'd a test under 10 credits: two image-to-3D models
of his bunny (Rodin 2.5 Fast and IDOL Max Turbo, 3 credits each). Not downloaded: the workspace can't reach
Higgsfield's file host.

## Eden Game 5B / 14B added to test (2026-12-18)
- Model list now has `vast/eden-live-5b-game` and `vast/eden-live-14b-game`. No video goes in: the model runs its own
  built-in game (cat, puppy, herding, …), steered by WASD/arrows/space/Q/E. Pip's animation does not drive it.
- From the fal docs (PDF austin sent): `configured` returns the game's own scene `prompt`, controls (label, key, hold,
  command), instructions, actions. We keep the game's scene and add "Visual style: …" (or style only, a setting).
  World updates (configure/reset/prompt) are queued one at a time, each waiting for its `…applied` reply.
  Tap controls (hold:false) go only in `activated`. `image_url` uses the public GitHub address for built-in pictures,
  else a shrunk data URL under 60,000 chars. Settings: hud none/baked, condition_capture output/encoder/encoder_half
  (speed), dynamic_prompt (narrate the action; adds a little latency). Switching game / Restart round uses `reset`
  inside the same session (no new 10 s minimum). Ping every 3 s; stats show input latency and network time.
- Not yet tried live. Cost: 5B ~$0.0035/s, 14B ~$0.01/s, 10 s minimum.
- **Shelved (austin, same day):** they can't run our own game, only VAST's built-in ones, so they're taken out of the
  Model list (code stays; add them back to `FAL_APPS` in server.mjs to try). He'd want a way to inject our own game
  (maybe a real game engine such as Unity) someday.

## Old: waiting on austin (art), for the dropped 2D sprite approach

- **10 Midjourney sheets** (5 poses per action) and **2 room pictures** (16:9 edits) from the prompts he was given.
  When they arrive: cut them out like the hop frames (green key, despill, eye pin; the earlier scripts did
  `g>r+10 & g>b+10`, opening, hole fill, components over 5000 px, despill `g=min(g, max(r,b)+4)`), then build the
  room and the sprite bunny's actions (sit, eat facing you, facing away, stand, pet on back/belly, move in four directions).
- Important from austin: frames must all face the **same way** for a direction. Many earlier frames were 3/4 front views
  and can't be mixed into a side-view hop.

## Ideas raised (not started)

- Cel-shaded 3D bunny that reads as 2D (see chibi-galaxy.md "Ideas raised"): Higgsfield 3D model for 15 credits,
  waiting for austin's approval.
- From the README: each body part as its own picture pinned to the skeleton; more "smart objects" in the room; memory
  of the owner between visits.

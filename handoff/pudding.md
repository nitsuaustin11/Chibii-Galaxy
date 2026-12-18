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

## Open issues (found, not fixed; austin hadn't answered yet)

austin asked why the Pudding dream looks better than the bunny's. Differences found (my analysis, unconfirmed by tests):

1. The bunny **jumps between drawings** about every 0.1 s; realtime video models expect smooth motion and smear on
   jumps. Calmer timing (the animation lab) helps; a short **cross-fade between frames** would help more.
2. **Close-up is on by default** on the hop page (2.2× zoom blurs a flat sprite); off on Pudding.
3. The hop page's **starting picture is undimmed** while the live feed is dimmed (mismatch). Pudding's matches.
4. **Bug:** both pages save the starting picture under the same browser key (`pudding.dream.start`), so a Pudding
   starting picture can silently become the bunny's first frame. Give the hop page its own key.

Offered fixes: all four. Waiting on austin's OK.

## Hop timing (waiting on austin's tuning)

austin said the current hop has "way too many bounces" (it hops nonstop). The animation lab artifact holds calmer
starting animations: Hop (sheet 2/1) = 2 hops then a 1.2 s rest, Small hop, and **Walk (no jump)**. When he says which
one he likes, read it from the artifact's database (`db_list` collection `anims`) and put it into `public/js/hop.js`:
`move` = % of a body length (≈280 sprite px) travelled during the frame, `lift` = % of body height (270 px) by the
end of the frame, `ms` = frame time, plus `hops` (repeats), `rest` (ms) and `restFrame`. Then add the walk to the game.

## Waiting on austin (art)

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

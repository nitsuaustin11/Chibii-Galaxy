# Pudding: a procedural pet (prototype)

A 2D pet that lives in a little 3D room. **Nothing is a pre-made animation.** Its body is a 3D skeleton drawn
with flat 2D shapes, and every frame it works out:

- **Legs:** each foot stays planted on the ground and only steps when the body has moved too far from it, in a
  trot (diagonal pairs). So it never skates, at any speed or angle, and stands properly on the box.
- **Ears and tail:** springs that lag, flop and settle on their own; the tail wags faster the happier it is.
- **Head and face:** it turns to look at what interests it (you, the ball, its bowl, the window). The eyes,
  lids, ears and mouth change with its mood: happy, excited, curious, sleepy, sad, shy, grumpy, calm.
- **Depth:** it walks toward and away from you, gets smaller in the distance, turns to face you, and its far
  legs go behind its body. Parts are drawn far-to-near, mixed in with the room's things.
- **Squash and stretch:** it crouches before a jump, stretches in the air and squashes when it lands.

Tick **Show the bones** to see the skeleton: green circles are where each foot wants to be, a red foot is mid-step.

## Its brain

1. **Always on (free):** four needs drift over time (energy, tummy, play, love). It picks what to do by how much
   it wants each thing: nap on the cushion, eat from the bowl, chase or fetch the ball, hop on the box, come and
   sit by you, wander and sniff, zoomies. It reacts at once to a treat landing, a thrown ball or being petted.
2. **When you talk to it:** Claude Haiku reads what you said and picks a mood, an action, an emote and a little
   narrator thought (it's a pet, so no words). Without a Claude key it uses a small offline keyword brain instead.

The room's things tell it how they can be used (the box can be stood on, the bowl eaten from, the cushion slept on).
That "smart object" idea is how it can interact with new things without new animations.

## Try it

Drag the ball to throw it · click the floor to drop a treat · press and hold on the pet to pet it · type to it.

## Run it on a Mac

Install Node.js (the LTS version from nodejs.org) once, then paste this into Terminal:

```bash
cd ~ && curl -L -o pips.zip https://github.com/nitsuaustin11/Chibii-Galaxy/archive/refs/heads/claude/intelligent-heisenberg-pogd49.zip && unzip -oq pips.zip && bash "Chibii-Galaxy-claude-intelligent-heisenberg-pogd49/pet/Start pet.command"
```

It opens http://localhost:8899. To give it the Claude brain, make a file called `.env` in the `pet` folder with
one line, `ANTHROPIC_API_KEY=` followed by your key, and start it again. The key stays on your computer and is
never sent to the page. Each message costs a tiny fraction of a cent; the server allows at most 30 a minute.

## Dream mode (an AI redraws the scene live)

The pet's brain and body stay exactly the same. Dream mode streams the drawn room to a realtime video model
(Eden Live on fal.ai by default) and lays the redrawn video back over it, so the same kitten can look like a real kitten, clay,
crochet, a storybook or anything you type. Clicks and drags still go to the real scene underneath.

It works with either of two keys in `.env`:

| Key | Model | Cost |
| - | - | - |
| `FAL_KEY` (fal.ai) | **Eden Live 5B** (VAST), the default | about $0.0035 a second, at least 10 seconds a session: $0.04 for a 10-second test, $0.21 a minute |
| `FAL_KEY` (fal.ai) | Eden Live 14B (pick in the Model box): sharper, slower, 832 x 480 | about $0.01 a second, at least 10 seconds a session |
| `FAL_KEY` (fal.ai) | Lucy 2.6 or 2.5 (pick in the Model box; fal retires 2.5 on Dec 27, 2026) | about $0.02 a second: $1.20 a minute |
| `DECART_API_KEY` (Decart) | Lucy Restyle 2 | about $0.01 a second (Decart's sign-ups were paused in Dec 2026) |

If both are set it uses Decart, the cheaper one. Guard rails: each session stops by itself after 2 minutes, when
you hide the tab, or when you close it, and the server allows 10 sessions each time you start it. To change those,
add `DREAM_MINUTES=1` (0.5 to 10) or `DREAM_SESSIONS=3` to `.env`. The meter on the page counts every second from
the moment you click Start, so it never shows less than you're charged.

To turn it on with fal.ai:

1. Go to fal.ai, sign in, and add a little credit under **Billing**.
2. Under **API Keys**, create a key and copy it.
3. In Terminal, run this and paste the key when it asks (nothing shows while you paste):
   `cd ~/Chibii-Galaxy-claude-intelligent-heisenberg-pogd49/pet && touch .env && sed -i '' '/^FAL_KEY=/d' .env && read -s "k?Paste your fal key, then press Return: " && printf '\nFAL_KEY=%s\n' "$k" >> .env && echo " saved"`
4. Start the pet again. The Dream panel says "ready (fal.ai)".
5. Pick a style (or type your own, or add a picture of the character you want), then click **Start dreaming**.
   **Apply style** changes it while it runs. **Split** shows the plain scene and the dream side by side.

**Your own character (Eden).** Choose a picture of your character under "Your character", then click **Make starting
picture**. Pudding sits in the middle of the room, and an image model on fal (FLUX.2 klein 4B, about 1–2¢) redraws that
exact layout with your character in it. The picture is kept in your browser. Every Eden session then starts from it, with
Pudding put back on the same spot, so the AI knows which shape is the character and the look stays the same. The server
allows 10 pictures each time you start it (`DREAM_PICTURES` in `.env` changes that).

**What's happening.** With "Tell the AI what Pudding is doing" on, the page sends the model a short line whenever that
changes (sitting, napping, being petted…), at most every 1.5 seconds. Pick **Brush** or **Bath** under the room and press
on Pudding: the room shows a simple brush, or water and bubbles, and the AI is told "being brushed" or "getting a bath".

The key stays in `.env` on your computer. The page only ever gets a short-lived ticket for one session.
Dream mode needs Chrome, Edge or another Chromium browser.

## Hop test (one motion, your own frames)

Open http://localhost:8899/hop.html (or "Try the hop test" at the top of Pudding). Your bunny, drawn from your own
Midjourney frames like a flip book, hops left and right across a side-view room. Hold the arrow keys or the buttons to
steer. The frames are in `public/sprites/bunny-hop/` (cut from your two sheets; each frame is pinned to the bunny's eye
so the head moves smoothly). Dream mode works here too, and starts each session from the game's own first frame, so no
extra picture is made or paid for. The "What the AI gets" panel shows the video it's sent, the starting picture, and
every line of words it's given, live.

## Files

- `public/js/world.js`: the room, the camera (3D to screen), the ball and treat physics
- `public/js/pet.js`: the skeleton, stepping feet, springs, face and drawing
- `public/js/brain.js`: needs, behaviours, the offline keyword brain
- `public/js/main.js`: the page: mouse, buttons, chat
- `public/js/dream.js`: Dream mode: sends the scene to fal.ai or Decart and shows what comes back
- `server.mjs`: serves the page, asks Claude Haiku (`POST /api/brain`), and hands out one-session video tickets (`POST /api/dream-token`)

`npm test` runs the small tests.

## Next steps

- Swap the drawn shapes for your own art: each body part as its own picture, pinned to the skeleton.
- More things in the room that advertise what they're for (a scratching post, a window sill, a toy mouse).
- Remember the owner between visits, and let its personality drift with how it's treated.

## Pip, the 3D bunny (`/bunny.html`)

The same room, brain, care tools and Dream mode as Pudding, but drawn in real 3D (three.js, the same toon look as
Chibi Galaxy: flat pastel colours, warm shade, brown outlines) with austin's cream bunny instead of the cat. Nothing is
a pre-made animation: `public/js/bunny.js` works out the body every frame. It moves in hops (it turns on the ground,
crouches, then flies a short arc and lands with a squash, so its feet never slide), the ears are springs, the head
looks at things, and the body blends between stand, crouch, sit, beg and lie. `public/js/room3d.js` draws the room and
the bunny. The 3D camera is the same camera as the 2D room's, so every click lines up.

## Dream mode holds still while it connects

On both pages, from the moment you press Start dreaming until the first restyled picture shows, the game stands
perfectly still in its start pose (sitting in the middle, facing you), so every frame the model sees matches the
starting picture. Then it carries on. To use your own starting picture (free): press **Save the start frame** (it
downloads exactly what the model gets, 1280 x 704), make your picture from it, then pick it under **Use my own
starting picture**. Every session then starts from it.

## Xmax (a second live video service)

Put `XMAX_API_KEY=uk-…` in `pet/.env` and restart: **Xmax X2.2 Flash** and **Xmax X2.2** appear under Model in dream
mode. The page streams its canvas through Xmax's browser kit (`/vendor/xmax/`, from `node_modules/@xmaxai/web-sdk`);
the real key stays in `.env`: for each session the server asks Xmax for a temporary key good for one session, a few
minutes, and only as many points as the chosen length needs (X2.2 1 point a second, Flash half), then switches it off
when the session ends. Xmax bills from the moment it connects. In character-only mode the reference picture is
`public/pip-ref.png` (Pip alone on white, sent by its public GitHub address: Xmax storage refuses uploads from a page on localhost) with "replace the character in the video with the character in the reference
image"; otherwise the starting picture is sent as a style reference. `XMAX_REGION=china` for a key made on the China
site (the server also tries the other region by itself), `XMAX_RATE` = dollars per point for the cost meter.


## Eden Game (test)

Two more choices in Dream mode's Model list: **Eden Game 5B** and **Eden Game 14B**. These are different from the
others: no video goes in. The model runs one of its own little games (cat, puppy, herding, snowball…) from a scene
description and an opening picture, and you steer it with the keyboard (WASD or arrows, space to jump, Q/E to look).
Pip's own animation does not drive them. Settings: which game, autopilot, the words (the game's own scene plus our
style, or our style only), score and buttons hidden or drawn, speed (best picture / faster / fastest) and "narrate the
action". Switching game or pressing Restart round stays in the same session. 5B: about $0.0035 a second; 14B: about
$0.01 a second; 10 seconds minimum each.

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

## Files

- `public/js/world.js`: the room, the camera (3D to screen), the ball and treat physics
- `public/js/pet.js`: the skeleton, stepping feet, springs, face and drawing
- `public/js/brain.js`: needs, behaviours, the offline keyword brain
- `public/js/main.js`: the page: mouse, buttons, chat
- `server.mjs`: serves the page and asks Claude Haiku (`POST /api/brain`)

`npm test` runs the small tests.

## Next steps

- Swap the drawn shapes for your own art: each body part as its own picture, pinned to the skeleton.
- More things in the room that advertise what they're for (a scratching post, a window sill, a toy mouse).
- Remember the owner between visits, and let its personality drift with how it's treated.

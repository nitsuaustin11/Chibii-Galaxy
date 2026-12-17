# Character animation workflow (Higgsfield), tested on the ferret

The cost for one character with 6 animated loops was **21 credits** (about $2):

| Step | Model | Credits |
|---|---|---|
| 2 idle pictures from the client's character sheets, on flat green | Seedream 5.5, 2K, sheets as references | 3 |
| Each 3-second loop, 640×640 draft | Kling 4.5 Preview, 480p draft | 3 each |
| Optional: finish one loop at 1080p | Kling, finalise the draft | 7.5 |

## How the loops work
- Kling lets you lock a clip's **first frame** and **last frame**. Lock both to
  the idle picture, and the clip starts and ends on the same frame, so it loops
  without a jump (first-vs-last difference under 1 out of 255).
- **Turn around:** first frame = idle, last frame = the idle mirrored (flipped
  for free on the computer). Playing it backwards (`turn-back`) turns him
  back again, so that direction is free too.
- Every other clip (glance, think, startle, talk-left, talk-right) starts and
  ends on the idle, so any of them can play after any other, in random order.

## Files in gen/
- `<name>.mp4`: the green-screen clip, with Kling's added sound removed
- `<name>.webm`: the same clip with the green removed (transparent), ready
  for the website and the pips overlay
- `process-clip.sh <name> <url> [reverse]` makes both from a Higgsfield result

## Tips for prompts
- Ask for "locked camera, no zoom", "background stays one flat solid green",
  "he stays in the same spot", and "settles back into the exact starting pose".
- For calm motion, say "calm, chill, smooth, not jittery, not fast".
- Removing the green makes his teal tie look a little bluer. It's fine at this
  size, and can be tuned later.

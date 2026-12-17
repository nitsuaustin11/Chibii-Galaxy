# Ferret pip: prompts for ChatGPT, Gemini and Midjourney

The goal: make the stills with tools you already pay for, and use Higgsfield
credits only for what those tools can't do (the 3D model, and maybe the loops).

**Attach your 3 sheets** to every ChatGPT and Gemini prompt below: the
standing pose, the 4-view turnaround and the action sheet.

---

## The character (paste this at the top of any prompt)

```
CHARACTER: an anthropomorphic ferret office worker who stands upright on two legs
(a group of ferrets is called a "business"). Long slender neck, small round head,
round ears with pink insides, big glossy black eyes, black button nose, a few
whiskers, a small tuft of hair on top. Fur: warm chocolate-brown body, cream face
and throat, with a darker brown "bandit mask" band across the eyes. Long fluffy
brown tail. Outfit: crisp white collared dress shirt with the sleeves rolled to
the elbow, a teal-blue diagonally striped tie, a black belt with a silver buckle,
and baggy chocolate-brown trousers. Bare ferret feet. Personality: friendly,
a little smug, quietly confident, office-cute.
Match the attached character sheets exactly. Do not change his colours, outfit or proportions.
```

---

## 1. The idle pose (the "home" frame every animation starts and ends on)

### ChatGPT (image generation): 2D painted version
```
[paste CHARACTER]

Draw ONE full-body image of this character in his idle pose: facing the viewer,
standing relaxed, paws resting on his hips, tail curled out to his left side,
a calm closed-mouth smile, eyes looking straight at the viewer.
Style: soft painterly 2D storybook illustration with light pencil outlines,
exactly like the attached standing-pose sheet.
Background: one solid flat chroma-key green (#00FF00), no floor, no cast shadow,
no gradient, nothing else in the image. Leave a little green space around him on
all sides so no ear, foot or tail touches the edge. Square image.
```

### Gemini (image generation): cartoon-3D version
Gemini is very good at keeping a character the same from picture to picture.
```
[paste CHARACTER]

Make ONE full-body render of this exact character as a polished 3D animated-film
character: soft fur, fabric shirt, gentle studio lighting, cute stylised
proportions. Same idle pose: facing the viewer, relaxed, paws on hips,
tail curled to his left, calm closed-mouth smile, looking at the viewer.
Background: one solid flat chroma-key green (#00FF00), no floor, no shadow, no
props. Leave space around him on all sides. Square image.
```

### Midjourney
Upload `ferret-standing` first and use its link for `--oref` (keeps the
character) and `--sref` (keeps the style).
```
full body anthropomorphic ferret office worker standing upright, facing viewer, paws on hips, calm closed-mouth smile, chocolate-brown fur, cream face, dark bandit eye mask, round ears, long fluffy tail curled to the side, white dress shirt with rolled sleeves, teal blue striped tie, black belt, baggy brown trousers, soft painterly storybook illustration, light pencil linework, isolated on solid flat chroma green background --oref <link to ferret-standing> --ow 120 --sref <link to ferret-standing> --ar 1:1 --v 7 --no shadow, floor, text, frame, gradient
```
For the 3D look, change `soft painterly storybook illustration, light pencil
linework` to `stylised 3D animated film character, soft fur, studio lighting`
and drop the `--sref` part.

**Check before you send it to me:** the tie is still teal and striped, the mask
is still there, there are no extra fingers, and the green is one flat colour.

---

## 2. Expression frames (free, and they may replace the videos)

Use the same chat you made the idle in, so it stays the same ferret. Send one at a time:

```
Same character, same style, same green background, same framing and size.
Only change his head and face: he turns his head to look to HIS LEFT (our right), curious.
```
```
...he turns his head to look to HIS RIGHT (our left), curious.
```
```
...he is STARTLED: eyes wide, ears up, fur puffed, mouth a small "o", shoulders up.
```
```
...he gives a BIG HAPPY SMILE with his eyes squeezed shut.
```
```
...only his head and paws are poking up from the BOTTOM edge of the image, as if
he is peeking up from a hole in the ground. Body hidden below the edge.
```

With these 6 stills (idle + 5) I can animate him in pips with **no video
credits at all**. Pips already slides and bobs the characters, so swapping the
face for half a second, then back to idle, gives a cheap, clean "look left",
"startle" and so on. If that's enough, we skip Higgsfield video completely.

---

## 3. Looping videos (only if you want real motion)

Rule for every loop: **the first frame and the last frame are both the idle
image.** That way each clip flows straight back into the idle.

- **Midjourney video:** open the idle image, pick *Animate → Manual*, choose
  *Low motion*, and turn on *Loop* if your version has it. Loop makes the last
  frame match the first. Prompt example: `the ferret glances to his left, then
  back to the viewer and smiles, camera still, background stays flat green`.
- **Gemini (Veo), if your plan includes video:** use image-to-video with the
  idle image as the first frame, and the idle again as the last frame if it
  offers a "last frame" option.
- **Higgsfield fallback:** Kling 4.5 with the idle locked as the first and last
  frame. A 3-second low-res draft costs 3 credits, and the same clip at 1080p
  costs about 7.5.

---

## 4. The 3D model (Higgsfield only, 35 credits)

None of the other tools makes a real 3D file. For the best result, make this
picture in Gemini first and send it to me:

```
Same character as a 3D animated-film character, front view, standing straight
in a relaxed A-pose (arms held slightly away from his body, paws open), feet
apart, tail hanging down and visible behind one leg, neutral friendly face.
Plain light-grey background, even soft lighting, no shadows, whole body in frame.
```

I turn that into a textured 3D model with a skeleton (Meshy, 35 credits).

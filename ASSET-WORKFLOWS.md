# Making new art for Chibi Galaxy, and what it costs

Last updated 2026-12-15. This is the rule book for spending Higgsfield credits on this game.

## The rule

**No credits are spent until austin approves a workflow in chat.** Every workflow is priced the same way
(below) before it runs in bulk, so each kind of asset gets a known cost.

## Step 0: free first (0 credits)

The v2 design needs **no generated art to run**. The central chibi, all viewer buddies, their 5 moods, the
meadow, the sprites and every icon are drawn in code:

| What | Where | Cost to add more |
| --- | --- | --- |
| New character part (body, ears, horns, head-top, face, feet, extra, color) for the Character Studio and the buddies | `app/web/js/three/parts.js` + `chibi.js` | 0 credits, a few lines each |
| New mood (face) | `app/web/js/three/face.js` | 0 credits |
| New chibi stage look (hat, crown, flower...) | `centralSpec()` in `chibi.js` | 0 credits |
| Scenery (trees, flowers, rocks) | `app/web/js/three/world.js` | 0 credits |
| Icons | `app/web/js/icons.js` | 0 credits |

So Higgsfield is for **extra polish only**. Use it when code can't get the look.

## How a workflow gets its price (the pilot)

The Higgsfield connector in Claude can read the balance and the model list. It does not show prices, so
the price is measured:

1. Claude writes the workflow down: what it makes, the model, the exact prompt, how many runs, and where the
   result goes in the game.
2. austin says yes in chat.
3. **Pilot:** Claude checks the balance, runs it **once**, and checks the balance again. The difference is the
   price of one run. It goes in the cost log below.
4. Claude shows austin the result and the price. Only then, and only if austin says so, does it run the rest,
   up to the number of runs he approved.

Note: generating needs the **full** Higgsfield connector (the one connected now is read-only). austin adds it
here: https://higgsfield.ai/mcp?tab=claude

## Ways to get the most from each credit

- **Sheets, not singles.** Ask for one image with 6 to 9 things on a flat gray background (like austin's
  character sheet), then cut them apart on the computer for free. One run, many assets.
- **Reference, not final art.** For new buddy species, one sheet is enough. Claude rebuilds each species in
  code, so it gets the 5 moods, the outlines and the animations for free.
- **Pilot at the smallest size and cheapest setting.** Go bigger only once the prompt is right.
- **Never re-roll in a loop.** If a pilot misses, Claude changes the prompt and asks again before the next run.

## Workflows ready to price (none approved yet)

| # | Workflow | Makes | Model (pick at pilot) | Runs | Where it goes |
| --- | --- | --- | --- | --- | --- |
| W1 | Species sheet | 6 to 9 new buddy designs in austin's style, front view, flat gray | Nano Banana 2.1 or Seedream 5.5 (both made for character sheets) | 1 | Claude rebuilds them in `chibi.js` (0 credits after) |
| W2 | Painted sky | One soft painted sky and far hills, no characters, portrait 600×880 | GPT Image 2.6 or Nano Banana Pro | 1 to 2 | Behind the 3D island in the chibi pane |
| W3 | Special 3D prop | One object as a 3D model (for example a gift box or a trophy for big moments) | Rodin Gen-2.5 Fast ("quick, cheap") from one image | 1 image + 1 model | Shown in the 3D world with the same toon shading |

Not recommended:

- **3D models of the characters.** Image-to-3D bakes the face into the texture, so the chibi would lose its 5
  moods, its blinking and its reactions. The code-built characters already match the sheet.
- **Emotion videos** (like the Gemini clip). The 3D faces already do content, happy, joy, sad and surprised.
- **Icon packs.** The game has one hand-made SVG icon set; mixing in generated icons is what made v1 look
  pasted together.

## Cost log

| Date | Workflow | Model | Runs | Credits before | Credits after | Per run |
| --- | --- | --- | --- | --- | --- | --- |
| 2026-12-15 | Balance check only | — | 0 | 1,010 | 1,010 | — |
| 2026-12-15 | Character Studio + parts library (step 1, built in code) | — | 0 | 1,010 | 1,010 | — |

## Price quotes (free; Higgsfield quotes without running anything, 2026-12-15)

| Job | Model | Quoted credits per run |
| --- | --- | --- |
| Character sheet / turnaround image, 1k | Nano Banana 2.1 | 1.5 |
| Character sheet image, 2k | Seedream 5.5 | 1.5 |
| 3D model from 1-5 views, no texture, fast | Rodin Gen-2.5 Fast (Extreme-Low) | 3 |
| 3D model from 2-4 views, no texture | Tripo H3.1 Multiview | 6 |

A quote isn't the bill: the pilot still checks the balance before and after.

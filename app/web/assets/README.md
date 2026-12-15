> **Not used by the v2 design (branch `claude/intelligent-heisenberg-pogd49`).** In v2 the chibi, the viewer
> buddies, the meadow and the icons are drawn in code (`web/js/three/`, `web/js/icons.js`), so nothing here is
> loaded. These files are kept so the v1 design (branch `claude/project-thread-1ghz71`) still works, and as
> reference art for new species. See `ASSET-WORKFLOWS.md` at the repo root for how new art gets made now.

# Asset slots

Drop your art into this folder using the names below. Any of `.png`, `.webp`, `.gif`, `.jpg` or `.svg` works
(PNG or WebP with a transparent background is best). Open windows reload by themselves within a few seconds
when you add or remove a file, so you can see each piece land live. Anything you haven't supplied yet keeps
its placeholder.

Sizes are what each slot is drawn at. Supply art at **2x** those sizes so it stays crisp when a window is
scaled up in LIVE Studio.

## Central chibi — `chibi/`

The chibi in the middle grows through stages as everyone's sprites add up (stage names and thresholds are in
`server/config/game.js` → `centralChibi.stages`).

| File | Shown | Draw size |
| --- | --- | --- |
| `chibi/stage-0.png` | Egg | 320 × 320 |
| `chibi/stage-1.png` | Hatchling | 320 × 320 |
| `chibi/stage-2.png` | Puffball | 320 × 320 |
| `chibi/stage-3.png` | Chibi | 320 × 320 |
| `chibi/stage-4.png` | Bloom Chibi | 320 × 320 |
| `chibi/stage-5.png` | Grand Chibi | 320 × 320 |
| `chibi/stage-N-happy.png` | Optional. Swapped in for ~1.5s when something big happens (gift, follow, share, combo, evolution) | 320 × 320 |

Add more stages by adding rows to `centralChibi.stages` and files `stage-6.png`, `stage-7.png`, …
Keep the chibi's feet at the bottom edge of the image, centered, so every stage stands on the same spot.
An animated GIF/WebP works for idle animation; the window also adds a gentle bob and a hop on events.

### Viewer buddies — `chibi/friends/`

Every viewer gets one of these as their chibi buddy, picked from their TikTok id so it never changes.
Buddies show in the leaderboard, viewer card, top earners, pop-up alerts, and wander around the central
chibi's meadow while that viewer is active. Name them anything (`friend-01.webp`, `bunny.png`, …): every
image in this folder is used. Adding or removing images reshuffles who gets which buddy.

What's in here now (cut from austin's sheets, 2026-12-15): `friend-01` … `friend-30`.

### Current stage art (cut from austin's sheets — swap freely)

| Slot | Uses |
| --- | --- |
| `stage-0` | still the egg placeholder |
| `stage-1` (Hatchling) | `friend-04`, with `friend-22` as `stage-1-happy` |
| `stage-2` (Puffball) | `friend-27` |
| `stage-3` (Chibi) | `friend-13` |
| `stage-4` (Bloom Chibi) | `friend-18` |
| `stage-5` (Grand Chibi) | `friend-30` |

## Backgrounds — `backgrounds/`

| File | Used by | Size |
| --- | --- | --- |
| `backgrounds/chibi-scene.png` | Scene behind the central chibi (replaces the sun, clouds and hill) | 560 × 470 |

## Icons — `icons/`

All icons are square. They show at 20–64 px, so supply 128 × 128.

| File | Meaning |
| --- | --- |
| `icons/sprite.png` | Sprites (main currency) |
| `icons/upgrade-stone.png` | Upgrade stones |
| `icons/evolution-stone.png` | Evolution stones |
| `icons/diamond.png` | TikTok diamonds |
| `icons/like.png` | Like / tap |
| `icons/comment.png` | Comment / chat |
| `icons/share.png` | Share |
| `icons/follow.png` | Follow |
| `icons/gift.png` | Gift |
| `icons/idle.png` | Idle earnings |
| `icons/combo.png` | Combo |
| `icons/trophy.png` | Achievements / leaderboard title |
| `icons/power-generic.png` | Power stone, tier 1 |
| `icons/power-common.png` | Power stone, tier 2 |
| `icons/power-rare.png` | Power stone, tier 3 |
| `icons/power-epic.png` | Power stone, tier 4 |
| `icons/power-legendary.png` | Power stone, tier 5 |
| `icons/crown-1.png` | Leaderboard 1st place |
| `icons/crown-2.png` | Leaderboard 2nd place |
| `icons/crown-3.png` | Leaderboard 3rd place |

Icons filled in from austin's icon sheet: sprite (glowing spirit), diamond, like (heart), gift, combo
(lightning), trophy (star), upgrade-stone (blue potion), evolution-stone (purple potion), idle (campfire),
share (signpost), follow (sprout). Still placeholders: comment, power stones, crowns.

`icons/library/` holds every icon from the sheet (chest, coins, map, compass, lantern, tent, shield, swords,
pickaxe, fishing rod, droplet, leaf, calendar, gear, red potion, …) ready for new features. Copy one to a
slot name above to use it there.

## UI skin — `ui/`

| File | What it does |
| --- | --- |
| `ui/panel-frame.png` | 9-slice frame for **every** window. The outer 48 px on each side are the border/corners; the middle stretches. A 192 × 192 image works well. |
| `ui/title-banner.png` | Background of the wooden/ribbon title on each window (stretched to fit the text). About 400 × 80. |

## Font — `fonts/`

| File | What it does |
| --- | --- |
| `fonts/display.woff2` (or `.woff`, `.ttf`, `.otf`) | Replaces the default rounded font (Fredoka) everywhere. |

## Colors

Colors aren't images: change them at the top of `web/css/theme.css` (`--cg-ink`, `--cg-cream`, …).

## Not slots yet

Ask if you want any of these wired up: per-window background images, sound effects, viewer chibis
(one small chibi per viewer), per-evolution viewer badges.

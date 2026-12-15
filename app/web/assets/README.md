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

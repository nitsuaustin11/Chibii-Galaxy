# Chibi Galaxy: handoff

Read [00-START-HERE.md](00-START-HERE.md) first (rules, keys, local setup). The complete, detailed handover for this
project is [`../HANDOVER.md`](../HANDOVER.md) (last updated 2026-12-15). This file is the short version plus what
changed since. Last updated 2026-12-18.

## What it is

An idle game that runs on austin's **TikTok LIVE**. Viewer taps/likes, comments, shares, follows and gifts earn
**sprites**. Each viewer keeps their own progress (upgrades, stones, evolutions, achievements, levels). Every sprite is a
hit on the **villain** in the middle of a cozy pastel meadow; 20 villains in a row, then round 2. Despite the name it is
**not space themed**.

It's a local web page that TikTok LIVE Studio captures. Each on-screen piece is its own capturable **pane** (title,
chibi world, viewers, total sprites, progress bars), and **Pip** (an AI bunny) has its own phone-shaped green window
that peeks in from the edges and answers one chat message every 5 seconds.

## Status

- **v2** (the 3D toon meadow, characters built in code, 0 credits) is on `claude/intelligent-heisenberg-pogd49`, in `app/`.
  austin ran it on a **real LIVE on 2026-12-15 and it worked**.
- **v1** (painted art) is on `claude/project-thread-1ghz71`, PR 1 (open, into `main`). Leave it alone until austin picks.
- austin hasn't formally chosen v2 over v1 yet; no PR for v2.

## Run it

On austin's Mac: the **Chibi Galaxy** icon on his Desktop (installed by `app/mac/install.sh`). It fetches the newest
commit of the branch, installs Node if needed, links `~/ChibiGalaxy/settings` (his `.env`, Firebase key, saves), starts the
server and opens `/control`. **Every push to the branch reaches him the next time he opens it.**

By hand:

```bash
cd app && npm install && npm start
```
Opens http://localhost:4747 (`/control`, `/studio`, `/w/<pane>`, `/creator.html`, `/lab.html`). Tests: `npm test`.
Self-contained preview: `npm run preview:build` (pretend viewers). The non-technical go-live guide is `app/LIVE-TESTING.md`.

## How TikTok works here (useful for pips too)

Server-side, with `tiktok-live-connector` 2.6 and Euler Stream signing, using only `EULER_API_KEY` from
`~/ChibiGalaxy/settings/.env`. The server remembers the LIVE to connect to and retries every 30 s (2 min after 10 min),
so after one Connect it reconnects by itself. **This route is proven on a real LIVE.** (pips uses a different route,
a browser WebSocket with a short-lived Euler pass; see pips.md.)

## Architecture in one breath

Node ESM, Express 5 and `ws` in `app/server/` (game engine in `engine/game.js`, every tunable number in
`config/game.js`, Firestore or local-JSON store). Vanilla JS panes in `app/web/` with three.js r187 for the 3D meadow
(`js/three/`: toon shading, painted faces with moods, a parts library for characters, the world with up to 100 viewer
buddies, the spotlight camera, villain K.O. show). Details: HANDOVER.md section 5.

## Decided by austin (don't change without asking)

The panes and their rotation timing, Pip's peek-only behaviour and one reply per 5 seconds, sparse sound, villain HP
tiers, no phone frame, avoid clutter, achievements never reset, idle has no cap, TikTok rules. Full list: HANDOVER.md
section 6. Open guesses still needing his answer: section 7.

## Next steps (from HANDOVER.md section 8, still open)

1. austin picks v2 or v1; then take his touch-ups.
2. Confirm on a real LIVE that existing followers get the follower bonus (their keeper card should say "follower").
3. Firestore, once austin saves the service-account key locally.
4. Merge PR 1 (or a v2 PR) when he's happy.
5. Character Studio → viewer accounts (claim TikTok name, make your chibi, spend upgrades).
6. Milestone/achievement showings without crowding the screen.
7. Check the frame rate with 100 buddies on his stream computer.
8. More character parts as he sends sheets; later exponential growth and the separate overlay product (which became pips).

## Ideas raised since 12-15 (not started)

- austin likes the look of **cel-shaded 3D characters that read as 2D** (he mentioned the game Cat Soup as a reference
  for the style; use the style, don't copy that game). A proposal is waiting for his OK: make one 3D model of his bunny
  with Higgsfield (Hunyuan 3D, front + side pictures, **15 credits**, Meshy as a 38-credit fallback, nothing spent), draw it
  with the existing toon shader and outline, and animate the hop in code (squash, stretch, arc) using timings from the
  animation lab. Higgsfield's auto-rigging is for human shapes, and austin said no Higgsfield animation.

## Links

- v2 preview: https://claude.ai/artifact/8oA5QYUEQd4SE1f1JwuFJ1 · v1 preview: https://claude.ai/artifact/S642UG7sgDYQFowXgvt2fK
- Character Studio: https://claude.ai/artifact/75bgZwYVtSzbQCbwwStTVB
- More (design notes, TikTok event research): HANDOVER.md section 9.

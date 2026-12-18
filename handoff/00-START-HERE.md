# Start here: austin's three projects

This folder hands the work to new Claude conversations, one per project. Read this file first in every chat,
then the file for that chat's project. Last updated 2026-12-18.

| Project | What it is | Folder in the repo | Handoff file |
| --- | --- | --- | --- |
| **Chibi Galaxy** | An idle game played by viewers on austin's TikTok LIVE (taps, comments, gifts → sprites → defeat villains) | `app/` | [chibi-galaxy.md](chibi-galaxy.md) (full detail: [`../HANDOVER.md`](../HANDOVER.md)) |
| **pips.** | A product for other streamers: a tiny AI character that peeks into a stream and answers chat | `pips/` | [pips.md](pips.md) |
| **Pudding** | A procedural AI pet, plus Dream mode (a realtime AI video model restyles it live) and a 2D sprite hop test | `pet/` | [pudding.md](pudding.md) |

All three live in one GitHub repo: **https://github.com/nitsuaustin11/Chibii-Galaxy** (public), on the branch
**`claude/intelligent-heisenberg-pogd49`**. The Python files at the repo root and in `Context/` are an old 2025 version
of Chibi Galaxy: reference only, don't build on them.

---

## 1. Setting up the Claude project (austin)

1. In Claude, create a **Project** (for example "Chibi studio").
2. In the project's **Instructions**, paste the "Working with austin" section below (section 4).
3. Add these files to the project's **Files / Knowledge**: this file, `chibi-galaxy.md`, `pips.md`, `pudding.md`,
   and `../HANDOVER.md` (the long Chibi Galaxy handover).
4. Start one chat per project. First message, for example:
   *"This chat is for pips. Read 00-START-HERE.md and pips.md, then tell me where things stand."*

If you use **Claude Code** (it can read and change the code itself), open it in the repo folder from section 2. These
files are in the repo too, under `handoff/`.

## 2. A proper local copy (one folder, kept up to date by git)

Until now austin downloaded the branch as a zip into `~/Chibii-Galaxy-claude-intelligent-heisenberg-pogd49`. A git
copy is better for Claude Code: it can see changes, pull updates and push. One-time setup on the Mac:

```bash
brew install gh
```
(No Homebrew? Get GitHub CLI from https://cli.github.com instead.)

```bash
gh auth login
```
(Choose GitHub.com, HTTPS, and log in with a browser, as `nitsuaustin11`.)

```bash
cd ~ && gh repo clone nitsuaustin11/Chibii-Galaxy && cd Chibii-Galaxy && git checkout claude/intelligent-heisenberg-pogd49
```

Then copy the private key files from the old zip folder into the new copy (they are never in git):

```bash
cp ~/Chibii-Galaxy-claude-intelligent-heisenberg-pogd49/pips/.env ~/Chibii-Galaxy/pips/.env 2>/dev/null; cp ~/Chibii-Galaxy-claude-intelligent-heisenberg-pogd49/pet/.env ~/Chibii-Galaxy/pet/.env 2>/dev/null; echo done
```

Each project's file says how to install and start it. In short: Node.js 20.12+ (22 recommended, from nodejs.org), then
`npm install` once in the project's folder. Chibi Galaxy also has its own Desktop launcher (see its file).

Later, if austin wants, the three folders can be split into three separate repos. Not needed to work in separate chats.

## 3. Where the keys live (never in git, never pasted into a chat)

| Key | Used by | Where it lives on austin's Mac |
| --- | --- | --- |
| Claude API key (`sk-ant-api03-…`, from console.anthropic.com → API Keys) | all three | pips: `pips/.env` (or the Keys page, `http://localhost:8888/keys`); Pudding: `pet/.env`; Chibi Galaxy: typed on its control page or `~/ChibiGalaxy/settings/.env` |
| Euler Stream API key + account ID (TikTok LIVE access) | Chibi Galaxy, pips | Chibi Galaxy: `~/ChibiGalaxy/settings/.env` (`EULER_API_KEY`); pips: `pips/.env` / the Keys page (`EULER_API_KEY`, `EULER_ACCOUNT_ID`) |
| fal.ai key | Pudding (Dream mode, starting pictures) | `pet/.env` (`FAL_KEY`) |
| Decart key (optional) | Pudding | `pet/.env` (`DECART_API_KEY`) |
| Firebase service account | Chibi Galaxy (optional), pips (when online) | Chibi: `~/ChibiGalaxy/settings/firebase-service-account.json`; pips online: Netlify environment variables |
| Stripe keys | pips (when online) | Netlify environment variables |

`.gitignore` blocks `.env` files, Firebase key files and local data. The repo is public, so a committed key is a leaked key.
When a key is needed, save it with a page (like pips' Keys page) or a Terminal command that hides the typing. Never ask
austin to paste one into a chat.

## 4. Working with austin (paste into the project's Instructions)

- austin is **non-technical**, on a **Mac** (zsh, Terminal). Give click-by-click steps; put each Terminal command in its
  own code block; no jargon.
- He reviews by **looking**: send screenshots or a preview after changes.
- **Mark decisions made for him as "my call"** and ask about them; don't present guesses as his choices.
- **Credits and tokens:** be careful with his money.
  - **No Higgsfield credits without a priced, approved plan first.** He also said: no more animations from Higgsfield.
  - Multiple agents are fine for real work, but **no long code-review runs** (nothing that burns half an hour). Keep
    the goal simple and direct.
  - Say what a paid step costs before running it (fal.ai, Claude, Euler, Higgsfield).
- **Security:** no API keys in any HTML, page code, commit or chat. Keys stay server-side; pages get short-lived passes.
- **TikTok rules:** no QR codes or other-platform promotion on stream, no gambling-style paid random pulls, never leave
  the stream unattended.
- **Git:** work on the project's branch (`claude/intelligent-heisenberg-pogd49` unless told otherwise); don't touch
  `claude/project-thread-1ghz71` (Chibi Galaxy v1, PR 1). No pull request unless he asks. No model names in commits or code.
- **Games:** build his own designs and characters; don't recreate someone else's game (its name, characters or art).
  Using a style (like cel-shaded 3D that looks 2D) as a reference is fine.
- **Midjourney:** there is no Midjourney API or connector, and unofficial automation risks his account. He runs it
  himself; give him plain text prompts with no extra flags (he likes his standard settings; Midjourney always makes 4).
  If a prompt needs a picture, host it in the repo (`pet/art/`) and give the raw GitHub link.

## 5. Things that cut across projects

- **Animation lab** (Claude artifact, austin's): https://claude.ai/artifact/CZTbrWN6WL7SKYTJZFRJv8. Tune frame timing,
  distance and height for the bunny sprite animations; changes save to the artifact's database (collection `anims`,
  one document per animation) so Claude can read them with the artifact tools (`db_list` on slug
  `5d9cb824-22a1-49bc-a248-3bfaf3c27c4d`). The page's source is `pet/lab/`. Used by Pudding's hop test.
- **His bunny character** appears in all three: Chibi Galaxy's Pip (3D, built in code), pips' bunny pip, and
  Pudding's hop test (his Midjourney sprite frames).
- **Streaming:** he streams on TikTok LIVE through TikTok LIVE Studio, capturing browser windows and chroma-keying green.

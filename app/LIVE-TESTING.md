# Running Chibi Galaxy on your TikTok LIVE

The game runs on your Mac. You start it with the **Chibi Galaxy** icon on your Desktop.
Each time you double-click it, it gets the newest version of the game first, so Claude's changes reach you
on their own. Nothing else to install or update.

The game only **listens** to your LIVE: it never posts anything to TikTok.

---

## Every stream

1. Double-click **Chibi Galaxy** on your Desktop. A small black window opens and your browser opens the
   control page. **Keep the black window open** while you play: closing it stops the game (and saves).
2. Go live. The game connects to your LIVE by itself within about 30 seconds (the control page's status box
   turns green). The game panes are already in your LIVE Studio scene (set up once, below).

Double-clicking the icon while the game is running just opens the control page again.

To play on someone else's LIVE: on the control page, type their username and click **Connect**. It stays on
them (and reconnects whenever they're live) until you connect to someone else or click **Disconnect**.

---

## One-time setup

### 1. The icon (Claude does this)

Claude sets this up on your Mac once it can reach it (see the message from Claude). If you'd rather do it
yourself, it's one paste: open **Terminal** (press ⌘ Space, type *Terminal*, press Enter), paste this line,
press Enter, and wait for "Ready":

```
curl -fsSL https://raw.githubusercontent.com/nitsuaustin11/Chibii-Galaxy/claude/intelligent-heisenberg-pogd49/app/mac/install.sh | bash
```

It installs everything the game needs into a **ChibiGalaxy** folder in your home folder (no password, nothing
system-wide), and copies your settings (your Euler key and saves) from your old game folder if it finds one on
your Desktop, Downloads or Documents.

### 2. Firebase, so progress is saved online (3 minutes, only you can do this)

Without this, progress is still saved, but only on this Mac. The Firebase info you shared before is the
public "web config"; saving needs the **private key**, which only you can download:

1. Go to <https://console.firebase.google.com> and open the **chibi-galaxy** project.
2. In the left menu: **Build → Firestore Database**. If you see **Create database**, click it, keep the
   suggested location, choose **production mode**, click **Create**. (If you see data or an empty table,
   skip this.)
3. Click the **⚙ gear** next to *Project Overview* (top left) → **Project settings** → **Service accounts**
   → **Generate new private key** → **Generate key**. A file ending in `.json` lands in your **Downloads**.
4. Double-click **Chibi Galaxy**. It finds the key in Downloads by itself and says "Using your Firebase key".

Keep that file private: don't send it to anyone, including Claude.

### 3. Put the panes in your LIVE Studio scene

With the game running, open each pane in **its own browser window** (File → New Window, then paste the address):

| Pane | Address | Shape |
| --- | --- | --- |
| Title | <http://localhost:4747/w/title> | wide, about 800 × 180 (top of the screen) |
| Chibi world (the villain fight) | <http://localhost:4747/w/chibi> | tall, about 600 × 880 |
| Viewers (top keepers ↔ keeper cards) | <http://localhost:4747/w/viewers> | tall, about 440 × 880 |
| Total sprites | <http://localhost:4747/w/sprites> | wide, about 800 × 200 |
| Per-minute bars | <http://localhost:4747/w/bars> | wide, about 800 × 300 |

In TikTok LIVE Studio add a **Window Capture** for each window and place them where you like. Keep those
windows **open and not minimized**: browsers pause animation in minimized windows, which looks frozen on stream.
Optional: add `?bg=green` to an address for a green background you can key out.

**Pip, the AI bunny, has its own phone-shaped green screen:**
1. In Chrome, open a new tab and go to <http://localhost:4747/w/bunny>. You'll see a green phone screen with a dark
   border around it.
2. Click **Open as its own phone-size window** (top left). A separate window opens that is just the green phone
   screen, nothing else. Keep that window open (you can close the tab from step 1).
3. In LIVE Studio, add a **Window Capture** of that Pip window.
4. Move it to the **top** of your sources list, so it's in front of the game panes, and size it to fit over your LIVE.
5. Add a **Chroma Key** filter to it (key color: green). The green disappears and only Pip and the speech bubble show.

Pip peeks in from the edges of its phone screen now and then (a side, a corner or the top) with a little tan cloud
around it, answers chat, and ducks back out. It never walks into the middle.

**Sound:** click once inside the **Chibi world** window and once inside the **Pip** window after opening them (the
little "click for sound" chip disappears). Browsers keep a window silent until it's clicked. In LIVE Studio, make
sure the browser's audio is captured. Play your music in a **separate** browser tab and set the game sounds and
Pip's voice on the control page (**Sounds** sliders).

### Pip's brain (optional)

Pip works with no setup using free built-in replies. To make it smarter:

- **Free:** install Ollama from ollama.com, then in Terminal run `ollama pull llama3.2`. Pip finds it by itself
  (the control page says "Local AI: running").
- **Claude (costs a little):** on the control page under **Pip, the helper bunny**, paste your Claude API key into
  **Claude API key** and click **Save key**, then set **Brain** to **Claude**. Get a key at console.anthropic.com →
  API keys. Paste it only there: never in chat with Claude, never in a screenshot. The status box shows a running cost.
- **Pip only gives simple "Hi name" replies?** Then Claude isn't answering and Pip is using its free built-in lines.
  Type a question into **Ask Pip** and look at **Last problem** in Pip's status box: it says why (wrong key, no credit
  left on the Claude account, and so on). The key must be an API key from console.anthropic.com (it starts with
  `sk-ant-api`); a Claude app subscription doesn't include API use, so the account needs a little credit under Billing.

### 4. Connect once

On the control page, type your TikTok username in **Connect to a TikTok LIVE** and click **Connect**. If you're
not live, the status box says it's waiting and tries again by itself. From then on it remembers your username.

---

## Practice without going live

On the control page: **Use test-lab save** → **Auto viewers: off** (click it so it says **on**). Pretend viewers
start playing; watch the panes. Click it again to stop, and **Wipe test-lab** to clear the practice save
(it can't touch your real save). Then click **Connect** with your username again so it goes back to your LIVE.

Or try it anywhere with nothing set up, using pretend viewers: <https://claude.ai/artifact/8oA5QYUEQd4SE1f1JwuFJ1>

---

## What to check on your first real stream

Use a second account on your phone (or a friend):

- [ ] **First like** → a welcome card with their name, level and chibi, then the chibi jumps onto the field.
- [ ] **Taps** → sprites fly out of *their* chibi into the villain, its HP bar goes down, and red damage numbers pop off it.
- [ ] **Beat a villain** (a big gift helps) → "K.O.!", it goes poof, a 5 second countdown, then the next villain rises out of the ground.
- [ ] **Their name** shows over their chibi.
- [ ] The **spotlight** lands on them within a minute: sprites a minute, their bar, total added to the chibi.
- [ ] **#profile** in chat → their keeper card on the viewers pane.
- [ ] **Share, follow or a small gift** → a banner, and the chibi comes back if it had left.
- [ ] **Stop tapping for 30 seconds** → their chibi hops off the field.
- [ ] Chat commands: `#usemulti 1`, `#useidle 1`, `#useshare 1`, `#evolve like` (when ready).
- [ ] Type **hi Pip, how do I play?** in chat → within about 5 seconds Pip peeks in and answers in its bubble.
- [ ] Sounds: a welcome *pip-pop*, gift sparkles, and a big bonk on a K.O. (after clicking the windows once).
- [ ] With a crowd, does the chibi pane stay smooth?

Send Claude screenshots of anything that looks off, and any red text from the control page or the black window.
**Never** send your Euler key or the Firebase `.json` file.

TikTok rules: don't leave the stream unattended; the game shows no QR codes or other-platform info.

---

## If something goes wrong

| What you see | What to do |
| --- | --- |
| Double-clicking the icon says it can't be opened (unidentified developer) | Right-click the icon → **Open** → **Open**. Only needed once. |
| Panes say "Waiting for the Chibi Galaxy server…" | The game isn't running: double-click **Chibi Galaxy**. |
| Control page status is yellow, "Trying again every 30 seconds" | Normal when you're not live yet. Go live and wait, or click **Connect** to try right away. |
| It stays yellow even though you're definitely live | Check the username spelling and click **Connect** again. Still stuck: send Claude a screenshot. |
| Red text about "rate limit" or "sign" | Your Euler key is missing or wrong. Open the **ChibiGalaxy** folder in your home folder → **settings** → `.env` (press ⌘ Shift . to see hidden files), open it with TextEdit and fix the line `EULER_API_KEY=`. |
| Control page says Firestore failed, or saves only on this Mac | Do setup step 2 again with a fresh key; delete the old `firebase-service-account.json` from **ChibiGalaxy → settings** first. |
| A pane looks frozen on stream | Its browser window is minimized or hidden. See setup step 3. |
| The chibi pane stutters with a big crowd | Close other heavy apps and tell Claude: the number of chibis on the field can be lowered. |

# Running Chibi Galaxy on your TikTok LIVE

The game lives at its own web address (hosted on **Render**). Nothing to install, nothing to download.
When Claude changes the game, the new version goes live at the same address by itself.

The game only **listens** to your LIVE: it never posts anything to TikTok.

---

## Every stream: open your link

1. Start your LIVE as usual. The game panes are already in your LIVE Studio scene (set up once, part 3).
2. That's it. The game reconnects to your LIVE by itself, usually within 30 seconds of you going live
   (up to 2 minutes if it has been waiting a long time).
   (Want to check? Open your **control page** bookmark: the status box is green when connected.)

To play on someone else's LIVE instead: open your control page, type their username, click **Connect**.
It stays on that username (and reconnects whenever they're live) until you connect to someone else or click
**Disconnect**.

---

## One-time setup (about 15 minutes, never again)

You need: your Euler key (it's in the `.env` file of your old game folder; open that file with TextEdit and
copy what comes after `EULER_API_KEY=`), and a few minutes in Firebase and Render.

### 1. Get the Firebase private key (3 minutes)

The Firebase info you shared before is the public "web config". The game's server needs the **private key**
instead, which only you can download:

1. Go to <https://console.firebase.google.com> and open the **chibi-galaxy** project.
2. In the left menu: **Build → Firestore Database**. If you see a **Create database** button, click it, keep the
   suggested location, choose **production mode**, and click **Create**. (If you see data or an empty table,
   it already exists: skip this.)
3. Click the **⚙ gear** next to *Project Overview* (top left) → **Project settings** → **Service accounts** tab
   → **Generate new private key** → **Generate key**. A file ending in `.json` downloads.
4. Keep that file private. Don't send it to anyone, including Claude.

### 2. Put the game on Render (10 minutes)

1. Go to <https://dashboard.render.com/register> and click **GitHub** to sign up with your GitHub account.
2. In Render, click **New** (top right) → **Blueprint**.
3. Connect GitHub when asked, and give Render access to the **Chibii-Galaxy** repository.
4. Pick the **Chibii-Galaxy** repository. Where it asks for the **branch**, choose
   `claude/intelligent-heisenberg-pogd49`. Give it any name (for example *chibi-galaxy*).
5. Render reads the game's settings and asks for three values:

   | Box | What to put in it |
   | --- | --- |
   | `CONTROL_PASSWORD` | Make up a password. Only you need it, to use the control page. |
   | `EULER_API_KEY` | Your Euler key (see the top of this section). |
   | `FIREBASE_SERVICE_ACCOUNT_JSON` | Open the Firebase `.json` file from step 1 with TextEdit (right-click → Open With → TextEdit), press **⌘A** then **⌘C**, and paste it here. |

6. Click **Apply** (or **Deploy Blueprint**). Wait about 3 minutes until the service says **Live**.
7. At the top of the service page is your game's address, like `https://chibi-galaxy-xxxx.onrender.com`.
   Bookmark these (put your address in front of each):
   - `/control` (your control page)
   - `/w/chibi`, `/w/viewers`, `/w/sprites`, `/w/bars` (the 4 panes)
8. **Plan:** Render starts you on the free plan, which falls asleep after 15 quiet minutes and takes about
   a minute to wake. That's fine for trying it out. For real streams, open the service → **Settings** →
   **Instance Type** → **Starter** ($7 a month) so it's always awake and stays connected.

Changing a value later (new Euler key, new password): open the service in Render → **Environment** → edit →
**Save changes**. Render restarts the game with it.

### 3. Put the panes in your LIVE Studio scene

Open each pane in **its own browser window** (File → New Window, then paste the address):

| Pane | Address (after your game address) | Shape |
| --- | --- | --- |
| Chibi world | `/w/chibi` | tall, about 600 × 880 |
| Viewers (top keepers ↔ keeper cards) | `/w/viewers` | tall, about 440 × 880 |
| Total sprites | `/w/sprites` | wide, about 800 × 200 |
| Per-minute bars | `/w/bars` | wide, about 800 × 300 |

In TikTok LIVE Studio add a **Window Capture** for each window and place them where you like. Keep those
windows **open and not minimized**: browsers pause animation in minimized windows, which looks frozen on stream.
Optional: add `?bg=green` to an address for a green background you can key out.

### 4. Connect once

1. Open your `/control` bookmark. Type your TikTok username in **Connect to a TikTok LIVE** and click **Connect**.
2. It asks for your control password the first time (this browser remembers it).
3. If you're not live, the status box says it's waiting and trying again by itself. Go live and it turns
   **green**. From now on it remembers your username, even after updates.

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
- [ ] **Taps** → sprites fly out of *their* chibi into the growth bar, with a "+N" chip over them.
- [ ] **Their name** shows over their chibi.
- [ ] The **spotlight** lands on them within a minute: sprites a minute, their bar, total added to the chibi.
- [ ] **#profile** in chat → their keeper card on the viewers pane.
- [ ] **Share, follow or a small gift** → a banner, and the chibi comes back if it had left.
- [ ] **Stop tapping for 30 seconds** → their chibi hops off the field.
- [ ] Chat commands: `#usemulti 1`, `#useidle 1`, `#useshare 1`, `#evolve like` (when ready).
- [ ] With a crowd, does the chibi pane stay smooth?

Send Claude screenshots of anything that looks off, and any red text from the control page.
**Never** send your Euler key, the Firebase `.json` file or your control password.

TikTok rules: don't leave the stream unattended; the game shows no QR codes or other-platform info.

---

## If something goes wrong

| What you see | What to do |
| --- | --- |
| Panes say "Waiting for the Chibi Galaxy server…" | On the free plan it's waking up: wait a minute. If you just got an update, it's restarting: wait a minute. If it lasts longer, open the service in Render and check it says **Live**. |
| Control page status is yellow, "Trying again every 30 seconds" (or "2 minutes") | Normal when you're not live yet. Go live and wait. Clicking **Connect** tries right away. |
| It stays yellow even though you're definitely live | Check the username spelling and click **Connect** again. If it still won't connect, TikTok may be refusing the Render server: tell Claude (there's a backup, below). |
| Red text about "rate limit" or "sign" | Check your Euler key in Render → **Environment**. |
| Control page shows "Progress is NOT being saved permanently" | The Firebase key didn't work. Paste the whole `.json` file again in Render → **Environment** → `FIREBASE_SERVICE_ACCOUNT_JSON`, and check Firestore exists (setup step 1.2). |
| It asks for the password again, or says "Control password needed" | Type the `CONTROL_PASSWORD` you set in Render (Render → **Environment** shows it). |
| A pane looks frozen on stream | Its browser window is minimized or hidden. See part 3. |
| The chibi pane stutters with a big crowd | Close other heavy apps on the streaming computer, and tell Claude: the number of chibis on the field can be lowered. |

---

## Backup: run it on your Mac instead

Only needed if Render can't connect to TikTok. Install Node.js from <https://nodejs.org> (LTS), download
<https://github.com/nitsuaustin11/Chibii-Galaxy/archive/refs/heads/claude/intelligent-heisenberg-pogd49.zip>,
unzip it, open Terminal, type `cd ` and drag the **app** folder in, press Enter, then run `npm install` and
`npm start`. The game is then at <http://localhost:4747/control> (put your Euler key in a `.env` file as before).

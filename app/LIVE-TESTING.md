# Running Chibi Galaxy on your TikTok LIVE (Mac)

The game runs on your Mac and **listens** to your LIVE: it never posts anything to TikTok. Your viewers' taps,
comments, shares, follows and gifts come in, and the 4 game panes react. You capture those panes into your
stream like any other window.

There are four parts:
**A** setup (once) · **B** a 5-minute practice run (no LIVE needed) · **C** put the panes in your stream ·
**D** go live and test. Then **E** has fixes for common problems.

---

## A. One-time setup (about 10 minutes)

### 1. Install Node.js
1. Go to <https://nodejs.org> and click the big **LTS** download button (the macOS installer, a `.pkg` file).
2. Open the downloaded file and click through the installer.

### 2. Download the game (do this again whenever Claude says there's a new version)
1. Open <https://github.com/nitsuaustin11/Chibii-Galaxy/archive/refs/heads/claude/intelligent-heisenberg-pogd49.zip>
   (sign in to GitHub if asked). A zip downloads.
2. Double-click the zip in Downloads. You get a folder like `Chibii-Galaxy-claude-intelligent-heisenberg-pogd49`.
   Move it somewhere easy, like your Desktop.
3. **Already have an older copy?** Copy two things from the old copy's **app** folder into the new **app**
   folder so nothing is lost:
   - the **data** folder (your saved viewers and the chibi's progress, if you haven't set up Firebase), and
   - the **.env** file (your settings). It's hidden: in Finder press **⌘ Shift .** (period) to show hidden files.
   - (and `firebase-service-account.json`, if you set up Firebase)

### 3. Open Terminal in the game's folder
1. Press **⌘ Space**, type **Terminal**, press Enter.
2. Type `cd ` (with a space after it), then drag the **app** folder (inside the folder from step 2) onto the
   Terminal window. Press Enter.
3. Check it worked: type `node -v` and press Enter. You should see `v22...` or higher.

### 4. Install the game's parts
Type this and press Enter (takes a minute, warnings are fine):
```
npm install
```

### 5. Settings file
Skip this if you copied your old `.env` in step 2. Otherwise type this and press Enter:
```
cp .env.example .env && open -e .env
```
It opens in TextEdit. If you have an Euler key, paste it right after `EULER_API_KEY=` (no spaces). You can also
put your TikTok username after `DEFAULT_STREAMER=` so the control panel fills it in for you. Save (⌘S), close.
This file stays on your Mac only. Never share it or paste it in a chat.

### 6. (Optional) Firebase
Without it, progress saves to the **data** folder on your Mac, which is fine. To use Firebase later: Firebase
console → project **chibi-galaxy** → ⚙ Project settings → **Service accounts** → **Generate new private key**.
Rename the downloaded file to `firebase-service-account.json` and drop it into the **app** folder.

---

## B. Practice run before you go live (5 minutes, no LIVE needed)

1. In Terminal (in the **app** folder, see step A3), type `npm start` and press Enter.
   **Leave this Terminal window open** the whole time. Closing it stops the game.
2. In Chrome, open <http://localhost:4747/control>.
3. Under **Test without going live**, click **Use test-lab save**, then **Auto viewers: off** so it says **on**.
   Pretend viewers start tapping and chatting.
4. Open <http://localhost:4747/studio> in a new window and watch for a minute. You should see:

   | What | Where |
   | --- | --- |
   | A **welcome card** for each new viewer, then their chibi jumps onto the field | chibi pane, bottom |
   | A **name** over every chibi | chibi pane |
   | **Sprites flying out of the viewers' chibis** into the growth bar | chibi pane |
   | Every 15 seconds the **spotlight**: the camera follows one viewer for 5 seconds with their sprites a minute, their bar, total sprites added, power, stones and upgrades | chibi pane |
   | **How to play** slides up for 5 seconds every 30 seconds (never during a spotlight) | chibi pane |
   | Top keepers, then keeper cards (each shows **sprites added to the chibi** and their **sprites-a-minute bar**) | viewers pane |

5. Click **Auto viewers: on** again to stop them. Chibis hop off the field about 30 seconds after their viewer
   stops interacting.
6. (Optional) **Wipe test-lab** clears the practice save. It can only wipe the practice save, never your real one.

If all of that works, you're ready.

---

## C. Put the panes in your stream

The game has 4 panes. Open each one in **its own Chrome window** (File → New Window, then paste the address):

| Pane | Address | Best size |
| --- | --- | --- |
| Chibi world | <http://localhost:4747/w/chibi> | tall, 600 × 880 |
| Viewers (top keepers ↔ keeper cards) | <http://localhost:4747/w/viewers> | tall, 440 × 880 |
| Total sprites | <http://localhost:4747/w/sprites> | wide, 800 × 200 |
| Per-minute bars | <http://localhost:4747/w/bars> | wide, 800 × 300 |

Each pane stretches to fit its window, so the size only has to be roughly right.

In TikTok LIVE Studio, add a **Window Capture** source for each of those windows and place them where you want.
You set the layout. (Or open <http://localhost:4747/studio> full screen in one window and capture it once per
pane, cropping each to its pane.)

Optional: add `?bg=green` to an address (for example `http://localhost:4747/w/sprites?bg=green`) for a green
background you can key out.

**Important:** keep the pane windows **open and not minimized**. Browsers pause animation in minimized windows,
so a minimized pane looks frozen on stream. If a pane freezes when another window covers it, move the panes to a
second screen, or use the single `/studio` window.

---

## D. Go live and test it for real

1. Start the game (**B1**) and open the control panel (**B2**). Make sure **Auto viewers** says **off**.
2. **Start your LIVE in TikTok first.** The game can only connect while you're live.
3. In **Connect to a TikTok LIVE**, type your username (with or without `@`) and click **Connect**.
   The status turns **green**. The **Live log** at the bottom fills with your viewers' activity.
4. Test with a second account on your phone (or ask a friend) and check each item:
   - [ ] **First like** → welcome card with their name, level and chibi, then the chibi jumps onto the field.
   - [ ] **Taps** → sprites fly out of *their* chibi into the bar, with a "+N" chip over them.
   - [ ] **Their name** shows over their chibi.
   - [ ] **Spotlight** lands on them within a minute (needs them to have tapped recently).
   - [ ] Type **#profile** in your LIVE chat from that account → their keeper card shows on the viewers pane.
   - [ ] **Share, follow or a small gift** → a banner, and the chibi comes back if it had left.
   - [ ] **Stop tapping for 30 seconds** → their chibi hops off the field.
   - [ ] Other chat commands: `#usemulti 1`, `#useidle 1`, `#useshare 1` (spend upgrade stones),
         `#evolve like` (when their card says "Ready to evolve").
5. Watch how smooth the chibi pane is when lots of people are on the field. If it stutters, tell Claude.
6. When you're done: click **Disconnect** in the control panel, then click the Terminal window and press
   **Control + C** to stop the game. Progress is saved automatically (every 5 seconds and when you stop).

Things to keep in mind (TikTok rules): don't leave the stream unattended, and the game shows no QR codes or
other-platform info, so keep it that way if you add your own overlays.

**Send Claude** screenshots of anything that looks off, and copy any red text from Terminal or the control panel.
Nothing in those is secret, **except** the contents of `.env` and `firebase-service-account.json`: never share those.

---

## E. If something goes wrong

| What you see | What to do |
| --- | --- |
| `command not found: node` or `npm` | Node didn't install. Redo A1, then close and reopen Terminal. |
| `ENOENT ... package.json` | Terminal isn't in the **app** folder. Redo the `cd ` + drag step (A3). |
| `address already in use` | The game is already running in another Terminal window. Use that one, or press Control + C there first. |
| Status red: "Failed to retrieve Room ID" or "isn't live" | You (or whoever you typed) must be live at that moment. Check the spelling. If you just went live, wait 30 seconds and click Connect again. |
| Status red: rate limit / sign errors | Put your Euler key in `.env` (A5), then restart: Control + C, then `npm start`. |
| Connected, but nothing happens when people tap | Look at the **Live log**. If it's empty, Disconnect and Connect again. |
| Panes say "Waiting for the Chibi Galaxy server…" | The Terminal window running `npm start` was closed. Start it again; the panes reconnect on their own. |
| A pane looks frozen on stream | The window is minimized or hidden. See the note at the end of part C. |
| Panes look old after you download a new version | Make sure you started the **new** folder. Then refresh each pane window (⌘R). |
| The chibi pane stutters with a big crowd | Close other heavy apps. Tell Claude: the number of chibis on the field can be lowered. |

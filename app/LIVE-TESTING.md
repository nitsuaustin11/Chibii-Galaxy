# Testing Chibi Galaxy on a real TikTok LIVE (Mac)

This runs the game on your Mac and connects it to anyone who is LIVE right now: you, or any other streamer
(handy for testing, since a busy stream sends lots of taps and gifts). Nothing is posted to their stream; the
game only listens.

## One-time setup (about 10 minutes)

### 1. Install Node.js
1. Go to <https://nodejs.org> and click the big **LTS** download button (the macOS installer, a `.pkg` file).
2. Open the downloaded file and click through the installer.

### 2. Download the game
1. Open <https://github.com/nitsuaustin11/Chibii-Galaxy/archive/refs/heads/claude/intelligent-heisenberg-pogd49.zip>
   (sign in to GitHub if asked). A zip downloads. This is **v2**, the new clean 3D look.
2. Double-click the zip in Downloads. You get a folder like `Chibii-Galaxy-claude-intelligent-heisenberg-pogd49`.
   Move it somewhere you'll find it, like your Desktop.

   Want the old look (v1) instead? Use
   <https://github.com/nitsuaustin11/Chibii-Galaxy/archive/refs/heads/claude/project-thread-1ghz71.zip> and follow
   the same steps with that folder. Both can sit side by side; just run one at a time.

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

### 5. Add your settings (Euler key)
Type this and press Enter. It makes your settings file and opens it in TextEdit:
```
cp .env.example .env && open -e .env
```
Find the line `EULER_API_KEY=` and paste your Euler key right after the `=` (no spaces). Save (⌘S) and close
TextEdit. This file stays on your Mac only.

### 6. (Optional) Save progress to Firebase
Without this, progress saves to a file in `app/data/` on your Mac, which is fine for testing.
To use Firebase: Firebase console → project **chibi-galaxy** → ⚙ Project settings → **Service accounts** →
**Generate new private key**. Rename the downloaded file to `firebase-service-account.json` and drop it into
the **app** folder. Never share that file.

## Every time you test

1. Open Terminal, do the `cd ` + drag the **app** folder step again, then type:
   ```
   npm start
   ```
   Leave this Terminal window open. The game runs as long as it's open.
2. In Chrome or Safari, open <http://localhost:4747/control>.
3. Find someone who is LIVE right now (your own LIVE, or any streamer on the TikTok LIVE feed). Type their
   username in **Connect to a TikTok LIVE** (with or without `@`) and click **Connect**.
4. The status box turns **green** when connected. The **Live log** at the bottom starts filling with their
   viewers' likes, comments and gifts. If it turns **red**, read the message: usually the person isn't live,
   or the username is misspelled.
5. Open <http://localhost:4747/studio> in another tab to watch all 4 panes react. To try a chat command, type
   `#profile` in that LIVE's chat from your own account.
6. When you're done, click **Disconnect**, then in Terminal press **Control + C** to stop the game.

## Putting it on your own LIVE

1. Start the game (steps 1 to 4 above) with **your** username, while you're live.
2. Open <http://localhost:4747/studio> full screen.
3. In TikTok LIVE Studio, add a **Window Capture** (or Screen Capture) source of that browser window once per
   pane, and crop each one to its pane. Or open each pane on its own (`/w/chibi`, `/w/viewers`, `/w/sprites`,
   `/w/bars`) in separate browser windows and capture each window.

## If something goes wrong

| What you see | What to do |
| --- | --- |
| `command not found: node` or `npm` | Node didn't install. Redo step 1, then close and reopen Terminal. |
| `ENOENT ... package.json` | Terminal isn't in the **app** folder. Redo the `cd ` + drag step. |
| `address already in use` | The game is already running in another Terminal window. Use that one, or close it. |
| Status says the user isn't live | They must be live at that exact moment. Try someone else who is live. |
| Rate limit / sign errors | Check your Euler key is in `.env` (step 5), then restart with Control + C and `npm start`. |
| Panes say "Waiting for the Chibi Galaxy server…" | The Terminal window running `npm start` was closed. Start it again. |

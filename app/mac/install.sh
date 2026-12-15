#!/bin/bash
# One-time install for Chibi Galaxy on a Mac: puts a "Chibi Galaxy" icon on the Desktop and gets everything
# ready (newest game, Node.js if missing, the game's parts, settings from an old game folder if there is one).
# After this, double-clicking the icon is all it takes: it updates itself and starts the game.
set -u
ROOT="${CHIBI_HOME:-$HOME/ChibiGalaxy}"
RAW="https://raw.githubusercontent.com/nitsuaustin11/Chibii-Galaxy/claude/intelligent-heisenberg-pogd49/app/mac"
DESK="${CHIBI_DESKTOP:-$HOME/Desktop}"
mkdir -p "$ROOT" "$DESK"
curl -fsSL "$RAW/launch.sh" -o "$ROOT/launch.sh" || { echo "Couldn't download the launcher."; exit 1; }
ICON="$DESK/Chibi Galaxy.command"
cat > "$ICON" <<'CMD'
#!/bin/bash
# Double-click to play Chibi Galaxy. It gets the newest version first, then starts the game.
H="${CHIBI_HOME:-$HOME/ChibiGalaxy}"
mkdir -p "$H"
curl -fsSL "https://raw.githubusercontent.com/nitsuaustin11/Chibii-Galaxy/claude/intelligent-heisenberg-pogd49/app/mac/launch.sh" -o "$H/launch.sh.new" 2>/dev/null && mv "$H/launch.sh.new" "$H/launch.sh"
exec bash "$H/launch.sh"
CMD
chmod +x "$ICON"
xattr -d com.apple.quarantine "$ICON" 2>/dev/null || true
bash "$ROOT/launch.sh" --prepare

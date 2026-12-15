#!/bin/bash
# Chibi Galaxy launcher (macOS). The "Chibi Galaxy" icon on the Desktop runs this.
# Each time: get the newest version from GitHub (only when there is one), make sure Node.js and the game's
# parts are installed, then start the game and open the control page. Nothing here needs typing.
#
# Folders (in your home folder):
#   ~/ChibiGalaxy/game      the game itself, replaced on every update
#   ~/ChibiGalaxy/settings  yours, never touched by updates: .env, firebase-service-account.json, data/ (saves)
#   ~/ChibiGalaxy/node      Node.js, if your Mac didn't have it
#
# Options: --prepare (update and install, but don't start)
set -u
REPO="nitsuaustin11/Chibii-Galaxy"
BRANCH="claude/intelligent-heisenberg-pogd49"
ROOT="${CHIBI_HOME:-$HOME/ChibiGalaxy}"
GAME="$ROOT/game"
SETTINGS="$ROOT/settings"
NODE_DIR="$ROOT/node"
PORT="$(sed -n 's/^PORT=\([0-9][0-9]*\).*/\1/p' "$SETTINGS/.env" 2>/dev/null | tail -1)"
PORT="${PORT:-4747}"
URL="http://localhost:$PORT/control"
PREPARE=0
[ "${1:-}" = "--prepare" ] && PREPARE=1

say() { printf '  %s\n' "$*"; }
fail() { printf '\n  ⚠ %s\n\n' "$*"; exit 1; }
open_url() { open "$URL" 2>/dev/null || xdg-open "$URL" >/dev/null 2>&1 || true; }
is_key() { grep -q '"private_key"' "$1" 2>/dev/null && grep -q '"client_email"' "$1" 2>/dev/null; }
sha256() { if command -v shasum >/dev/null; then shasum -a 256 "$1" | cut -d' ' -f1; else sha256sum "$1" | cut -d' ' -f1; fi; }

printf '\n  ✦ Chibi Galaxy\n\n'
mkdir -p "$ROOT" "$SETTINGS/data"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

# ---------- already running? just open it ----------
if [ "$PREPARE" = 0 ] && curl -fsS "http://localhost:$PORT/api/health" >/dev/null 2>&1; then
  say "The game is already running. Opening the control page."
  open_url
  exit 0
fi

# ---------- Node.js (installs its own copy into ~/ChibiGalaxy/node if needed; no password) ----------
export PATH="$NODE_DIR/bin:$PATH"
node_ok() {
  local v maj min
  v="$(node -v 2>/dev/null)" || return 1
  v="${v#v}"; maj="${v%%.*}"; min="${v#*.}"; min="${min%%.*}"
  [ "$maj" -gt 20 ] 2>/dev/null || { [ "$maj" -eq 20 ] && [ "$min" -ge 12 ]; } 2>/dev/null
}
if [ -n "${CHIBI_FORCE_NODE:-}" ] || ! node_ok; then
  say "Getting Node.js (one time, about a minute)..."
  os="$(uname -s | tr '[:upper:]' '[:lower:]')"
  arch="$(uname -m)"
  case "$arch" in x86_64) arch=x64 ;; arm64|aarch64) arch=arm64 ;; esac
  base="https://nodejs.org/dist/latest-v22.x"
  curl -fsSL "$base/SHASUMS256.txt" -o "$TMP/sums" || fail "Couldn't reach nodejs.org. Check the internet and try again."
  file="$(awk '{print $2}' "$TMP/sums" | grep "^node-v.*-$os-$arch\.tar\.gz$" | head -1)"
  [ -n "$file" ] || fail "No Node.js download for $os-$arch."
  curl -fsSL "$base/$file" -o "$TMP/node.tgz" || fail "Node.js download failed. Try again."
  [ "$(sha256 "$TMP/node.tgz")" = "$(grep " $file\$" "$TMP/sums" | cut -d' ' -f1)" ] || fail "Node.js download was damaged. Try again."
  rm -rf "$NODE_DIR" && mkdir -p "$NODE_DIR"
  tar -xzf "$TMP/node.tgz" -C "$NODE_DIR" --strip-components 1 || fail "Couldn't unpack Node.js."
  hash -r
  node_ok || fail "Node.js didn't install."
fi

# ---------- the newest game version ----------
latest="$(curl -fsSL "https://api.github.com/repos/$REPO/commits/$BRANCH" 2>/dev/null | sed -n 's/^  "sha": "\([0-9a-f]*\)".*/\1/p' | head -1)"
current="$(cat "$ROOT/version" 2>/dev/null || true)"
if [ -n "$latest" ] && { [ "$latest" != "$current" ] || [ ! -f "$GAME/package.json" ]; }; then
  say "Getting the newest version..."
  if curl -fsSL "https://codeload.github.com/$REPO/zip/$latest" -o "$TMP/game.zip" && unzip -q "$TMP/game.zip" -d "$TMP/src"; then
    new="$(find "$TMP/src" -mindepth 2 -maxdepth 2 -type d -name app | head -1)"
    [ -n "$new" ] || fail "The download looked wrong. Try again."
    # keep the installed parts when they haven't changed (saves a minute)
    if [ -d "$GAME/node_modules" ] && cmp -s "$GAME/package-lock.json" "$new/package-lock.json"; then mv "$GAME/node_modules" "$new/"; fi
    rm -rf "$GAME.old"
    [ -d "$GAME" ] && mv "$GAME" "$GAME.old"
    mv "$new" "$GAME" && rm -rf "$GAME.old"
    echo "$latest" > "$ROOT/version"
    say "Updated to version ${latest:0:7}."
  else
    [ -f "$GAME/package.json" ] || fail "Couldn't download the game. Check the internet and try again."
    say "Couldn't check for updates; starting the version you have."
  fi
elif [ -z "$latest" ]; then
  [ -f "$GAME/package.json" ] || fail "Couldn't reach GitHub to download the game. Check the internet and try again."
  say "Offline? Starting the version you have."
else
  say "Up to date (version ${current:0:7})."
fi

# ---------- your settings (first time: copied from an old game folder, if there is one) ----------
if [ ! -f "$SETTINGS/.env" ]; then
  old=""
  for d in "$HOME/Desktop" "$HOME/Downloads" "$HOME/Documents"; do
    [ -d "$d" ] || continue
    old="$(find "$d" -maxdepth 4 -type f -name .env -ipath '*chibi*galaxy*/app/.env' 2>/dev/null | head -1)"
    [ -n "$old" ] && break
  done
  if [ -n "$old" ]; then
    olddir="$(dirname "$old")"
    say "Copying your settings from $olddir"
    cp "$old" "$SETTINGS/.env"
    for f in "$olddir"/*.json; do is_key "$f" && cp "$f" "$SETTINGS/firebase-service-account.json" && break; done
    [ -d "$olddir/data" ] && cp -n "$olddir"/data/*.json "$SETTINGS/data/" 2>/dev/null
  else
    cp "$GAME/.env.example" "$SETTINGS/.env"
  fi
fi
# no Firebase key yet? use one dropped in the settings folder, or a freshly downloaded chibi-galaxy key
if [ ! -f "$SETTINGS/firebase-service-account.json" ]; then
  for f in "$SETTINGS"/*.json; do is_key "$f" && mv "$f" "$SETTINGS/firebase-service-account.json" && break; done
fi
if [ ! -f "$SETTINGS/firebase-service-account.json" ]; then
  f="$(grep -l '"private_key"' "$HOME/Downloads"/chibi-galaxy*.json 2>/dev/null | head -1)"
  [ -n "$f" ] && is_key "$f" && cp "$f" "$SETTINGS/firebase-service-account.json" && say "Found your Firebase key in Downloads."
fi
rm -f "$GAME/firebase-service-account.json"
if [ -f "$SETTINGS/firebase-service-account.json" ]; then
  cp "$SETTINGS/firebase-service-account.json" "$GAME/firebase-service-account.json"
  grep -v '^FIREBASE_SERVICE_ACCOUNT=' "$SETTINGS/.env" > "$GAME/.env"
  printf '\nFIREBASE_SERVICE_ACCOUNT=./firebase-service-account.json\n' >> "$GAME/.env"
  say "Using your Firebase key to save progress."
else
  grep -v '^FIREBASE_SERVICE_ACCOUNT=' "$SETTINGS/.env" > "$GAME/.env"
  say "No Firebase key yet: progress is saved on this Mac."
fi
rm -rf "$GAME/data" && ln -s "$SETTINGS/data" "$GAME/data"

# ---------- the game's parts (only when they changed) ----------
lock="$(sha256 "$GAME/package-lock.json")"
if [ ! -d "$GAME/node_modules" ] || [ "$lock" != "$(cat "$ROOT/parts" 2>/dev/null || true)" ]; then
  say "Installing the game's parts (about a minute)..."
  (cd "$GAME" && npm ci --omit=dev --no-audit --no-fund --loglevel=error) || fail "Installing the game's parts failed. Try again."
  echo "$lock" > "$ROOT/parts"
fi

[ "$PREPARE" = 1 ] && { say "Ready. Double-click Chibi Galaxy on your Desktop to play."; exit 0; }

# ---------- start ----------
say "Starting. The control page opens in your browser."
say "Keep this window open while you play. Close it (or press Control + C) to stop; progress is saved."
echo
cd "$GAME" || exit 1
rm -rf "$TMP"
( for _ in $(seq 1 60); do sleep 0.5; curl -fsS "http://localhost:$PORT/api/health" >/dev/null 2>&1 && { open_url; break; }; done ) &
exec node server/index.js

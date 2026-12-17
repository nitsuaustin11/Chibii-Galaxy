#!/bin/bash
# Double-click this file on a Mac to run the pips. website on your own computer.
# It needs Node.js (free, from nodejs.org). Payments are pretend. Keys (optional) go in pips/.env; see README.
cd "$(dirname "$0")" || exit 1
echo "Starting pips. ..."
if ! command -v node >/dev/null 2>&1; then
  echo
  echo "Node.js isn't installed yet. Opening nodejs.org: download the LTS version, install it,"
  echo "then double-click this file again."
  open "https://nodejs.org/en/download"
  read -r -p "Press Enter to close this window."
  exit 1
fi
if [ ! -d node_modules ]; then
  echo "First time: installing the parts the site needs (takes a minute or two)..."
  npm install || { read -r -p "The install didn't finish. Press Enter to close."; exit 1; }
fi
(sleep 4; open "http://localhost:8888") &
echo
echo "The site opens in your browser at http://localhost:8888"
echo "Keep this window open while you look around. Close it (or press Control+C) to stop."
echo
npm run dev

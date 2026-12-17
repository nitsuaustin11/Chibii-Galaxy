#!/bin/bash
# Starts Pudding the procedural pet on this computer and opens it in your browser.
cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js isn't installed. Get the LTS version from https://nodejs.org, then run this again."
  read -r -p "Press Return to close." _
  exit 1
fi
if [ ! -d node_modules ] || [ package.json -nt node_modules/.package-lock.json ]; then
  echo "Installing (about a minute)…"
  npm install --silent || { echo "Install failed."; exit 1; }
fi
(sleep 1.5; open "http://localhost:8899") >/dev/null 2>&1 &
npm start

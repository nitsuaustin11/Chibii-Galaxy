#!/bin/zsh
# Double-click on a Mac with Xcode: builds the app and opens it in the iPhone simulator.
cd "$(dirname "$0")" || exit 1
if ! xcodebuild -version >/dev/null 2>&1; then echo "Install Xcode from the App Store and open it once, then run this again."; exit 1; fi
ID=$(xcrun simctl list devices available | grep -E '^ +iPhone' | tail -1 | grep -oE '[0-9A-F-]{36}')
[[ -z "$ID" ]] && { echo "Xcode has no iPhone simulator yet. In Xcode: Settings > Components, add an iOS simulator."; exit 1; }
open -a Simulator; xcrun simctl boot "$ID" 2>/dev/null; xcrun simctl bootstatus "$ID"
xcodebuild build -quiet -project Cutie.xcodeproj -scheme Cutie -destination "id=$ID" -derivedDataPath build CODE_SIGNING_ALLOWED=NO || exit 1
xcrun simctl install "$ID" build/Build/Products/Debug-iphonesimulator/Cutie.app && xcrun simctl launch "$ID" com.nitsuaustin.cutie
echo "Running. To add the widget: hold the Home Screen, Edit, Add Widget, search Cutie."

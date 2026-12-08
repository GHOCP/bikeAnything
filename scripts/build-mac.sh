#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
app="build/bikeAnything.app"
contents="$app/Contents"
workspace="$contents/Resources/Workspace"
mkdir -p "$contents/MacOS" "$workspace"
cp index.html app.js seed.js style.css "$workspace/"
cp -R diagrams "$workspace/"
cp macos/Info.plist "$contents/"
cache="$(mktemp -d "${TMPDIR:-/tmp}/bike-swift.XXXXXX")"
trap 'rm -rf "$cache"' EXIT
swiftc -module-cache-path "$cache" -O macos/App.swift -o "$contents/MacOS/bikeAnything"
xattr -cr "$app"
codesign --force --sign - "$app"
printf '%s\n' "$PWD/$app"

bash scripts/relaunch-mac.sh

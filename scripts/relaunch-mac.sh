#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
app="$PWD/build/bikeAnything.app"
executable="$app/Contents/MacOS/bikeAnything"
codesign --verify "$app"

running() {
    ps -ww -axo pid=,command= | awk -v executable="$executable" '
        {
            pid = $1
            sub(/^[[:space:]]*[0-9]+[[:space:]]+/, "")
            if ($0 == executable) print pid
        }
    '
}

previous="$(running)"
if [[ -n "$previous" ]]; then
    while IFS= read -r pid; do
        kill -TERM "$pid" 2>/dev/null || true
    done <<< "$previous"
    for ((attempt=0; attempt<50; attempt++)); do
        [[ -z "$(running)" ]] && break
        sleep 0.1
    done
    if [[ -n "$(running)" ]]; then
        printf 'The previous bikeAnything instance did not quit.\n' >&2
        exit 1
    fi
fi

open "$app"
for ((attempt=0; attempt<50; attempt++)); do
    current="$(running)"
    if [[ -n "$current" ]]; then
        printf 'bikeAnything relaunched (PID %s)\n' "$current"
        exit 0
    fi
    sleep 0.1
done
printf 'The rebuilt bikeAnything app did not start.\n' >&2
exit 1

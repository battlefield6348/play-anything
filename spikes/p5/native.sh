#!/bin/sh
# Run native.ps1 from WSL: copy the built pages (pnpm bench first) to a Windows temp folder,
# measure in Windows Chrome, print one JSON line per run, then delete the folder.
set -eu
cd "$(dirname "$0")"
win_temp=$(cmd.exe /c 'echo %TEMP%' 2>/dev/null)
win_temp=$(printf '%s' "$win_temp" | tr -d '\r')
[ -n "$win_temp" ] || { echo 'no Windows %TEMP%' >&2; exit 1; }
dir="$win_temp\\pa-spike-p5"
unix=$(wslpath -u "$dir")
mkdir -p "$unix"
cp cy.html sigma.html dist/cy.js dist/sigma.js dist/graph.js native.ps1 "$unix/"
status=0
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$dir\\native.ps1" -Dir "$dir" -Runs "${RUNS:-5}" > "$unix/out.txt" || status=$?
tr -d '\r' < "$unix/out.txt"
rm -rf "$unix"
exit "$status"

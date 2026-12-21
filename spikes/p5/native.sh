#!/bin/sh
# Run native.ps1 from WSL: copy the built pages (pnpm bench first) to a Windows temp folder,
# measure in Windows Chrome, print one JSON line per run, then delete the folder.
set -eu
cd "$(dirname "$0")"
win_temp=$(cmd.exe /c 'echo %TEMP%' 2>/dev/null | tr -d '\r')
dir="$win_temp\\pa-spike-p5"
unix=$(wslpath -u "$dir")
mkdir -p "$unix"
cp cy.html sigma.html dist/cy.js dist/sigma.js dist/graph.js native.ps1 "$unix/"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$dir\\native.ps1" -Dir "$dir" -Runs "${RUNS:-5}" | tr -d '\r'
rm -rf "$unix"

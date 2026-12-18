#!/bin/sh
# P2 spike: run ts-extract on every fixture and real repository, writing spikes/p2/out/<name>.json.
#   CLONES=<dir holding clones named as in eval/repos.json> sh spikes/p2/extract.sh
# git reads the pinned commit; node then runs in the sandbox of sandbox.sh (CR-011).
set -eu
cd "$(dirname "$0")/../.."
out=spikes/p2/out
mkdir -p "$out"
. spikes/p2/sandbox.sh

run() { NODE_OPTIONS="$sandbox" node spikes/p2/ts-extract/extract.ts "$1" > "$out/$1.json"; }
for name in express-basic express-layered express-hard; do
  git grep -I -z -n -e '' -- "fixtures/$name" | run "$name"
done
for name in clickstack-api verdaccio actual-sync-server; do
  set -- $(node -e 'const r = require("./eval/repos.json").repos.find((x) => x.name === process.argv[1]); console.log(r.commit, r.scope)' "$name")
  git -C "${CLONES:?set CLONES}/$name" grep -I -z -n -e '' "$1" -- "$2" ':(glob)**/package.json' ':(glob)**/tsconfig*.json' ':(exclude,glob)**/node_modules/**' | run "$name"
done
echo "wrote $out"

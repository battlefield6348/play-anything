#!/bin/sh
# T-P2-05: the extract pipeline with installed dependencies visible, for comparison with extract.sh.
#   DEPS=<dir holding clones with node_modules installed> sh spikes/p2/deps.sh
# Dependencies were installed in Docker without running any script (spikes/p2/deps.md). Only
# measurement: the product never reads node_modules. Output: spikes/p2/out/deps/<name>.{json,md}.
set -eu
# Analysis runs offline (owner's condition, 2026-12-18): re-exec in a network namespace with no interfaces.
[ -n "${PA_OFFLINE:-}" ] || PA_OFFLINE=1 exec unshare -rn sh "$0" "$@"
cd "$(dirname "$0")/../.."
node -e 'require("node:dns").lookup("registry.npmjs.org", (e) => { if (!e) process.exit(1); console.log("network control: refused") })' ||
  { echo "network control FAILED: DNS lookup succeeded" >&2; exit 1; }
out=spikes/p2/out/deps
mkdir -p "$out"
. spikes/p2/sandbox.sh
for name in clickstack-api verdaccio actual-sync-server; do
  dir=$(realpath "${DEPS:?set DEPS}/$name") # the permission model does not follow symlinks
  set -- $(node -e 'const r = require("./eval/repos.json").repos.find((x) => x.name === process.argv[1]); console.log(r.commit, r.scope)' "$name")
  src() { git -C "$dir" grep -I -z -n -e '' "$1" -- "$2" ':(glob)**/package.json' ':(glob)**/tsconfig*.json' ':(exclude,glob)**/node_modules/**'; }
  # Without dependencies (as extract.sh), then with them; stderr lists call sites typed any.
  src "$1" "$2" | PA_LIST=1 NODE_OPTIONS="$sandbox" node spikes/p2/ts-extract/extract.ts "$name" 2> "$out/$name.none.any" > /dev/null
  src "$1" "$2" | PA_LIST=1 PA_DEPS="$dir" NODE_OPTIONS="$sandbox --allow-fs-read=$dir" node spikes/p2/ts-extract/extract.ts "$name" 2> "$out/$name.deps.any" > "$out/$name.json"
  pnpm -s eval "$name" < "$out/$name.json" > "$out/$name.md"
  echo "$name: any-typed call sites $(grep -c '^ANY' "$out/$name.none.any") without dependencies, $(grep -c '^ANY' "$out/$name.deps.any") with; $(grep '^PA_DEPS' "$out/$name.deps.any")"
done

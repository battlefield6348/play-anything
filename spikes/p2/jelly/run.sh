#!/bin/sh
# T-P2-04: run Jelly (static analysis only) on every fixture and real repository in Docker, then
# convert to spikes/p2/out/jelly/<name>.json and score with `pnpm eval`.
#   JELLY=<dir with node_modules/@cs-au-dk/jelly> CLONES=<dir> sh spikes/p2/jelly/run.sh
# Needs spikes/p2/out/<name>.json from extract.sh (symbol names). Jelly was installed with
# `npm install --ignore-scripts` in a container. Analysis runs with no network, read-only mounts,
# and never with -d/--dynamic or --approx: both execute the analyzed code.
set -eu
cd "$(dirname "$0")/../../.."
out=spikes/p2/out/jelly
mkdir -p "$out"
# Entries: the files the TS spike analyzed (Jelly skips a scope that holds package.json dirs).
# Only direct calls, as in GT-CONVENTIONS: no heuristic external callbacks or implicit calls.
jelly() { # <source dir> <base dir inside it> <name>
  entries=$(node -e 'const p = require(process.argv[1]); console.log([...new Set(p.nodes.flatMap((n) => n.location ? ["/src/" + process.argv[2] + "/" + n.location.file] : []))].join(" "))' "$PWD/spikes/p2/out/$3.json" "$2")
  docker run --rm --network none -u "$(id -u):$(id -g)" -e HOME=/tmp \
    -v "${JELLY:?set JELLY}:/tool:ro" -v "$1:/src:ro" -v "$PWD/$out:/out" node:24-slim \
    node /tool/node_modules/@cs-au-dk/jelly/lib/main.js --typescript --ignore-unresolved \
    --no-callgraph-external --no-callgraph-implicit --no-callgraph-native --no-callgraph-require \
    -b "/src/$2" -j "/out/$3.raw.json" $entries > "$out/$3.log" 2>&1
  { cat "$out/$3.raw.json"; printf '\0'; cat "spikes/p2/out/$3.json"; } |
    node spikes/p2/jelly/convert.ts > "$out/$3.json"
  pnpm -s eval "$3" < "$out/$3.json" > "$out/$3.md"
  echo "$3: $(grep -E 'Analysis time' "$out/$3.log")"
}
for name in express-basic express-layered express-hard; do
  jelly "$PWD/fixtures" "$name" "$name"
done
for name in clickstack-api verdaccio actual-sync-server; do
  jelly "${CLONES:?set CLONES}/$name" . "$name"
done

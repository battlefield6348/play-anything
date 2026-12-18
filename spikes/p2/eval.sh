#!/bin/sh
# P2 spike: score every spikes/p2/out/<name>.json with `pnpm eval` (reports in spikes/p2/out/<name>.md).
set -eu
cd "$(dirname "$0")/../.."
for file in spikes/p2/out/*.json; do
  name=$(basename "$file" .json)
  pnpm -s --filter @play-anything/eval eval "$name" < "$file" > "spikes/p2/out/$name.md"
  echo "## $name"
  grep -E '^\| (Call|Random sample|Import|Route|Flow|Source)' "spikes/p2/out/$name.md" | grep -v 'n/a\|not scored' || true
done

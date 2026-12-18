#!/bin/sh
# P2 spike: clone the real repositories of eval/repos.json at their pinned commits, for reading only.
#   sh spikes/p2/clone.sh <dir>   (then: CLONES=<dir> pnpm spike:p2:extract)
# Blobless clone, then a checkout of the pinned commit, which fetches the blobs in one batch
# (git grep on a commit would fetch them one by one). Hooks are disabled; nothing in the clone is run.
set -eu
dir=${1:?usage: clone.sh <dir>}
cd "$(dirname "$0")/../.."
node -e 'for (const r of require("./eval/repos.json").repos) console.log(r.name, r.url, r.commit)' |
  while read -r name url commit; do
    [ -d "$dir/$name" ] || git clone -q --filter=blob:none --no-checkout "$url" "$dir/$name"
    git -C "$dir/$name" -c core.hooksPath=/dev/null -c advice.detachedHead=false checkout -q "$commit"
    echo "$name $commit"
  done

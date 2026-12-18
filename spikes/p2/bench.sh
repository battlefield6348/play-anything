#!/bin/sh
# T-P2-07: time the extract pipeline on the benchmark repo (CR-005), 5 runs, under the same
# sandbox as extract.sh. Prints each run's /usr/bin/time -v lines, then the medians.
#   CLONES=<dir> sh spikes/p2/bench.sh [name]
set -eu
cd "$(dirname "$0")/../.."
name=${1:-clickstack-api}
sandbox="--permission --allow-fs-read=$PWD"
set -- $(node -e 'const r = require("./eval/repos.json").repos.find((x) => x.name === process.argv[1]); console.log(r.commit, r.scope)' "$name")
tmp=$(mktemp -d)
for i in 1 2 3 4 5; do
  /usr/bin/time -v -o "$tmp/$i" sh -c "git -C '${CLONES:?set CLONES}/$name' grep -I -z -n -e '' $1 -- '$2' ':(glob)**/package.json' ':(glob)**/tsconfig*.json' ':(exclude,glob)**/node_modules/**' | NODE_OPTIONS='$sandbox' node spikes/p2/ts-extract/extract.ts '$name' > /dev/null"
  echo "run $i: $(grep -E 'Elapsed|Maximum resident' "$tmp/$i" | sed 's/^\s*//' | tr '\n' ' ')"
done
median() { sort -n | sed -n 3p; }
echo "median wall s: $(grep Elapsed "$tmp"/* | awk -F': ' '{split($NF, t, ":"); print t[1] * 60 + t[2]}' | median)"
echo "median peak RSS MiB: $(grep 'Maximum resident' "$tmp"/* | awk '{print int($NF / 1024)}' | median)"
rm -r "$tmp"

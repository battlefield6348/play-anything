#!/bin/sh
# P2 spike: run ts-extract on every fixture and real repository, writing spikes/p2/out/<name>.json.
#   CLONES=<dir holding clones named as in eval/repos.json> sh spikes/p2/extract.sh
# git reads the pinned commit; node then runs under the permission model: no subprocesses,
# workers or native addons, and file reads only inside this repository (CR-011).
# The repository path must not contain spaces (it goes into NODE_OPTIONS).
set -eu
cd "$(dirname "$0")/../.."
out=spikes/p2/out
mkdir -p "$out"
sandbox="--permission --allow-fs-read=$PWD"

# Control: the same sandbox must refuse a subprocess and a read outside the repository
# with ERR_ACCESS_DENIED (any other failure, such as a missing file, does not count).
deny() {
  NODE_OPTIONS="$sandbox" node -e "try { $1; process.exit(1) } catch (e) { process.exit(e.code === 'ERR_ACCESS_DENIED' ? 0 : 1) }"
}
deny "require('node:child_process').execFileSync(process.execPath, ['-v'])" ||
  { echo "sandbox control failed: subprocess" >&2; exit 1; }
deny "require('node:fs').readdirSync(require('node:os').tmpdir())" ||
  { echo "sandbox control failed: outside read" >&2; exit 1; }
echo "sandbox control: subprocess and outside read refused"

run() { NODE_OPTIONS="$sandbox" node spikes/p2/ts-extract/extract.ts "$1" > "$out/$1.json"; }
for name in express-basic express-layered express-hard; do
  git grep -I -z -n -e '' -- "fixtures/$name" | run "$name"
done
for name in clickstack-api verdaccio actual-sync-server; do
  set -- $(node -e 'const r = require("./eval/repos.json").repos.find((x) => x.name === process.argv[1]); console.log(r.commit, r.scope)' "$name")
  git -C "${CLONES:?set CLONES}/$name" grep -I -z -n -e '' "$1" -- "$2" ':(glob)**/package.json' ':(glob)**/tsconfig*.json' ':(exclude,glob)**/node_modules/**' | run "$name"
done
echo "wrote $out"

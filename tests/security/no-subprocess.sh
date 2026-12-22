#!/bin/sh
# testing-strategy §6, first row: analyzing a repository with npm lifecycle scripts, config files
# and a tsconfig plugin that write marker files starts no process and runs none of its code. Node's
# permission model refuses child processes, workers and native addons, and writes outside $out.
set -eu
cd "$(dirname "$0")/../.."
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
guard="--permission --allow-fs-read=* --allow-fs-write=$out"
fail() { echo "FAIL: $1" >&2; exit 1; }
markers() { find fixtures/malicious -name 'EXECUTED-*.marker'; }

[ -z "$(markers)" ] || fail 'a marker file exists already (an editor extension?); delete it first'
# The permission model also turns fsync off, which the atomic write calls; it is not needed here.
echo "require('node:fs').fsyncSync = () => {}; require('node:module').syncBuiltinESMExports();" >"$out/no-fsync.cjs"
# Control: the guard does refuse a child process here.
# shellcheck disable=SC2086
if node $guard -e "require('node:child_process').spawnSync(process.execPath, ['-v'])" 2>/dev/null; then
  fail 'the permission model did not refuse a child process'
fi
# shellcheck disable=SC2086
XDG_CONFIG_HOME="$out" node $guard --require "$out/no-fsync.cjs" packages/cli/dist/main.js \
  analyze fixtures/malicious/lifecycle-scripts --out "$out/graph.json" 2>"$out/log" ||
  { cat "$out/log" >&2; fail 'analyze needs more than reading files'; }
grep -q 'sym:src/index.ts#greet' "$out/graph.json" || fail 'the repository was not analyzed'
[ -z "$(markers)" ] || fail 'repository code ran: a marker file was written'
echo 'ok: no child process, no repository code run'

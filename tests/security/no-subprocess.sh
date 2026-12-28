#!/bin/sh
# testing-strategy §6, first row: analyzing a repository with npm lifecycle scripts, config files
# and a tsconfig plugin that write marker files starts no process and runs none of its code. Node's
# permission model refuses child processes, workers and native addons, and writes outside $out.
# An analyzer that swallows errors would hide a refusal, so the repository is a copy its code can
# write markers in, and every child_process call is recorded.
set -eu
cd "$(dirname "$0")/../.."
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
fail() { echo "FAIL: $1" >&2; exit 1; }
markers() { find "$1" -name 'EXECUTED-*.marker'; }
cp -R fixtures/malicious/lifecycle-scripts "$out/repo"
[ -z "$(markers "$out/repo")" ] || fail 'the fixture holds a marker file already (an editor extension?); delete it first'
cp -R "$out/repo" "$out/control"

cat >"$out/preload.cjs" <<'JS'
const fs = require('node:fs');
const cp = require('node:child_process');
// The permission model also turns fsync off, which the atomic write calls; it is not needed here.
fs.fsyncSync = () => {};
for (const name of ['spawn', 'spawnSync', 'exec', 'execSync', 'execFile', 'execFileSync', 'fork']) {
  const original = cp[name];
  cp[name] = (...args) => {
    fs.appendFileSync(process.env.CALLS, `${name} ${String(args[0])}\n`);
    return original(...args);
  };
}
require('node:module').syncBuiltinESMExports();
JS
guarded() {
  node --permission --allow-fs-read=* "--allow-fs-write=$out" --require "$out/preload.cjs" "$@"
}

# Controls: a refused child process and repository code are both seen when the error is swallowed.
export CALLS="$out/control-calls"
guarded --input-type=module -e "import { spawnSync } from 'node:child_process';
  try { spawnSync(process.execPath, ['-v']); } catch (e) { if (e.code === 'ERR_ACCESS_DENIED') process.exit(0); }
  process.exit(1);" || fail 'the permission model did not refuse a child process'
[ -s "$CALLS" ] || fail 'control: a child_process call was not recorded'
guarded -e "try { require('$out/control/vite.config.js'); } catch {}"
[ -n "$(markers "$out/control")" ] || fail 'control: repository code left no marker'

export CALLS="$out/calls"
XDG_CONFIG_HOME="$out" guarded packages/cli/dist/main.js \
  analyze "$out/repo" --out "$out/graph.json" 2>"$out/log" ||
  { cat "$out/log" >&2; fail 'analyze needs more than reading files'; }
grep -q 'sym:src/index.ts#greet' "$out/graph.json" || fail 'the repository was not analyzed'
[ ! -e "$CALLS" ] || { cat "$CALLS" >&2; fail 'analyze called child_process'; }
[ -z "$(markers "$out/repo")" ] || fail 'repository code ran: a marker file was written'
echo 'ok: no child process, no repository code run'

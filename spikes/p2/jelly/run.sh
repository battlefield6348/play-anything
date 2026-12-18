#!/bin/sh
# T-P2-04: run Jelly (static analysis only) on every fixture and real repository in Docker, then
# convert to spikes/p2/out/jelly/<name>.json and score with `pnpm eval`.
#   JELLY=<dir with node_modules/@cs-au-dk/jelly> CLONES=<dir> sh spikes/p2/jelly/run.sh
# Needs spikes/p2/out/<name>.json from extract.sh (symbol names). Jelly was installed with
# `npm install --ignore-scripts` in a container. Analysis runs with no network, read-only mounts,
# no capabilities, and never with -d/--dynamic or --approx: both execute the analyzed code.
set -eu
cd "$(dirname "$0")/../../.."
out=spikes/p2/out/jelly
mkdir -p "$out"
. spikes/p2/sandbox.sh
image=node@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8 # node:24-slim
# Entries: the analyzed set of extract.ts, from the same git grep stream, NUL-separated and passed
# after `--` so no file name can become an option. Only direct calls, as in GT-CONVENTIONS.
entries='
  const [stream, strip, scope, exclude] = process.argv.slice(1);
  const files = new Set(require("fs").readFileSync(stream, "latin1").split("\n").map((r) => r.split("\0")[0]).filter(Boolean));
  const out = [...files].map((l) => l.slice(strip.length)).filter((p) =>
    p.startsWith(scope) && /\.[cm]?[tj]sx?$/.test(p) && !p.endsWith(".d.ts") &&
    !/\/(node_modules|__tests__|tests?)\/|\.(test|spec)\.[^/]*$/.test(p) &&
    !JSON.parse(exclude).some((d) => p.startsWith(d + "/")));
  if (out.some((p) => /\s/.test(p))) throw new Error("whitespace in a path");
  if (out.join(" ").length > 100000) throw new Error("entry list too long for one xargs run");
  process.stdout.write(out.join("\0"));'
jelly() { # <source dir> <base dir inside it> <name> <label prefix> <scope> <exclude JSON>
  node -e "$entries" "$out/$3.src" "$4" "$5" "$6" > "$out/$3.entries"
  docker run --rm --network none --cap-drop ALL --security-opt no-new-privileges \
    --pids-limit 256 --memory 4g -u "$(id -u):$(id -g)" -e HOME=/tmp \
    -v "${JELLY:?set JELLY}:/tool:ro" -v "$1:/src:ro" -v "$PWD/$out:/out" -w "/src/$2" "$image" \
    xargs -0 -a "/out/$3.entries" node /tool/node_modules/@cs-au-dk/jelly/lib/main.js \
    --typescript --ignore-unresolved \
    --no-callgraph-external --no-callgraph-implicit --no-callgraph-native --no-callgraph-require \
    -b "/src/$2" -j "/out/$3.raw.json" -- > "$out/$3.log" 2>&1
  { cat "$out/$3.raw.json"; printf '\0'; cat "spikes/p2/out/$3.json"; printf '\0'; cat "$out/$3.src"; } |
    NODE_OPTIONS="$sandbox" node spikes/p2/jelly/convert.ts > "$out/$3.json"
  pnpm -s eval "$3" < "$out/$3.json" > "$out/$3.md"
  echo "$3: $(grep -E 'Analysis time' "$out/$3.log")"
}
for name in express-basic express-layered express-hard; do
  git grep -I -z -n -e '' -- "fixtures/$name" > "$out/$name.src"
  jelly "$PWD/fixtures" "$name" "$name" "fixtures/$name/" "src/" "[]"
done
for name in clickstack-api verdaccio actual-sync-server; do
  set -- $(node -e 'const r = require("./eval/repos.json").repos.find((x) => x.name === process.argv[1]); console.log(r.commit, r.scope, JSON.stringify(r.exclude ?? []))' "$name")
  git -C "${CLONES:?set CLONES}/$name" grep -I -z -n -e '' "$1" -- "$2" > "$out/$name.src"
  jelly "$CLONES/$name" . "$name" "$1:" "$2/" "$3"
done

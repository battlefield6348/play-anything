# Sourced by extract.sh and bench.sh (from the repository root): sets $sandbox and checks it.
# node runs under the permission model: no subprocesses, workers or native addons, and file reads
# only inside this repository (CR-011). The repository path must not contain spaces.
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

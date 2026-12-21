// The commit the repository is at, read from .git through SafeFs. git itself is never run on the
// repository: its config (core.fsmonitor, filter drivers) can make `git status` run commands
// the repository chose (security-design §4 rule 1).
import { SafeFsError, type SafeFs } from '@play-anything/analyzer-core';

const SHA = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;
// git's own rules (git check-ref-format), minus `..`, which is checked below.
const BRANCH = /^refs\/heads\/[^\0-\x20\x7f~^:?*[\\]{1,200}$/;

/** HEAD's commit, or undefined outside git, for a worktree / submodule (.git is a file) or an odd layout. */
export function readHead(fs: SafeFs): string | undefined {
  const read = (path: string) => {
    try {
      return fs.readText(path);
    } catch (error) {
      if (error instanceof SafeFsError) return undefined;
      throw error;
    }
  };
  const head = read('.git/HEAD')?.trim();
  if (head === undefined) return undefined;
  if (SHA.test(head)) return head; // detached
  const ref = /^ref: (.+)$/.exec(head)?.[1];
  if (!ref || !BRANCH.test(ref) || ref.split('/').includes('..')) return undefined;
  const loose = read(`.git/${ref}`)?.trim();
  if (loose !== undefined) return SHA.test(loose) ? loose : undefined;
  for (const line of read('.git/packed-refs')?.split('\n') ?? []) {
    const [sha, name] = line.trim().split(' ');
    if (name === ref && sha && SHA.test(sha)) return sha;
  }
  return undefined;
}

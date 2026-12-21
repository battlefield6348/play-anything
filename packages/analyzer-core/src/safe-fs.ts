// The only module that touches the file system (security-design §4 rule 3). Read-only.
// Paths are repo-relative; symlinks are never followed; every path must stay inside the root
// after realpath; files above the size limit are refused. Errors carry a code so callers can
// write a diagnostic and go on (rule 7) instead of crashing.
import {
  closeSync,
  constants,
  fstatSync,
  lstatSync,
  openSync,
  readdirSync,
  readSync,
  realpathSync,
} from 'node:fs';
import { basename, dirname, isAbsolute, join, normalize, sep } from 'node:path';

/** Default per-file size limit (security-design T3). */
export const DEFAULT_MAX_FILE_SIZE = 1024 * 1024;

export type SafeFsErrorCode =
  | 'absolute-path'
  | 'outside-root'
  | 'symlink'
  | 'too-large'
  | 'not-found'
  | 'not-a-file'
  | 'not-a-directory'
  | 'unreadable';

export class SafeFsError extends Error {
  constructor(
    readonly code: SafeFsErrorCode,
    /** The repo-relative path as given. */
    readonly path: string,
  ) {
    super(`${code}: ${path}`);
    this.name = 'SafeFsError';
  }
}

export interface DirEntry {
  name: string;
  /** Symlinks are reported, never followed. */
  kind: 'file' | 'directory' | 'symlink' | 'other';
}

export interface SafeFs {
  /** realpath of the repository root. */
  readonly root: string;
  readText(path: string): string;
  readDir(path: string): DirEntry[];
  /** What `path` is, without following symlinks; undefined if it is absent or refused. */
  kindOf(path: string): DirEntry['kind'] | undefined;
}

export function createSafeFs(
  root: string,
  { maxFileSize = DEFAULT_MAX_FILE_SIZE }: { maxFileSize?: number } = {},
): SafeFs {
  const base = realpathSync(root);

  /** Absolute path of a repo-relative one, after checking every component is a real directory or file. */
  const resolve = (path: string): string => {
    if (isAbsolute(path) || /^[A-Za-z]:/.test(path)) throw new SafeFsError('absolute-path', path);
    const relative = normalize(path);
    if (relative === '..' || relative.startsWith(`..${sep}`))
      throw new SafeFsError('outside-root', path);
    const parts = relative === '.' ? [] : relative.split(sep).filter(Boolean);
    let current = base;
    for (const part of parts) {
      current = join(current, part);
      let stat;
      try {
        stat = lstatSync(current);
      } catch {
        throw new SafeFsError('not-found', path);
      }
      if (stat.isSymbolicLink()) throw new SafeFsError('symlink', path);
    }
    // Defense in depth: no component is a symlink, so realpath must equal the joined path.
    let real;
    try {
      real = realpathSync(current);
    } catch {
      throw new SafeFsError('not-found', path);
    }
    if (real !== base && !real.startsWith(base + sep)) throw new SafeFsError('outside-root', path);
    return real;
  };

  const kindOf = (stat: {
    isFile(): boolean;
    isDirectory(): boolean;
    isSymbolicLink(): boolean;
  }): DirEntry['kind'] =>
    stat.isSymbolicLink()
      ? 'symlink'
      : stat.isFile()
        ? 'file'
        : stat.isDirectory()
          ? 'directory'
          : 'other';

  return {
    root: base,

    readText(path) {
      const absolute = resolve(path);
      let fd;
      try {
        // O_NOFOLLOW closes the race where the file becomes a symlink after the check (0 on Windows).
        fd = openSync(absolute, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
      } catch (error) {
        throw new SafeFsError(
          (error as NodeJS.ErrnoException).code === 'ELOOP' ? 'symlink' : 'unreadable',
          path,
        );
      }
      try {
        const stat = fstatSync(fd);
        if (!stat.isFile()) throw new SafeFsError('not-a-file', path);
        if (stat.size > maxFileSize) throw new SafeFsError('too-large', path);
        // Read at most one byte past fstat's size, so a file that grew past the limit is caught.
        const buffer = Buffer.alloc(stat.size + 1);
        let length = 0;
        for (
          let n;
          length < buffer.length &&
          (n = readSync(fd, buffer, length, buffer.length - length, null));
        )
          length += n;
        if (length > stat.size) throw new SafeFsError('too-large', path);
        return buffer.toString('utf8', 0, length);
      } finally {
        closeSync(fd);
      }
    },

    readDir(path) {
      const absolute = resolve(path);
      if (!lstatSync(absolute).isDirectory()) throw new SafeFsError('not-a-directory', path);
      return readdirSync(absolute, { withFileTypes: true })
        .map((entry) => ({ name: entry.name, kind: kindOf(entry) }))
        .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    },

    kindOf(path) {
      try {
        if (normalize(path) === '.') return 'directory';
        // Resolve the parent, then lstat the last component, so no symlink is ever followed.
        const parent = resolve(dirname(normalize(path)));
        return kindOf(lstatSync(join(parent, basename(path))));
      } catch (error) {
        if (error instanceof SafeFsError || (error as NodeJS.ErrnoException).code === 'ENOENT')
          return undefined;
        throw error;
      }
    },
  };
}

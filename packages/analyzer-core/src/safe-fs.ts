// The only module that touches the file system (security-design §4 rule 3). SafeFs is read-only;
// the one write is writeFileAtomic, for the analysis output at a path the user chose.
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
  renameSync,
  rmSync,
  fsyncSync,
  writeSync,
} from 'node:fs';
import { basename, dirname, isAbsolute, join, normalize, sep } from 'node:path';

/** Default per-file size limit (security-design T3). */
export const DEFAULT_MAX_FILE_SIZE = 1024 * 1024;

export type SafeFsErrorCode =
  | 'absolute-path'
  | 'outside-root'
  | 'symlink'
  | 'too-large'
  | 'hard-link'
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

/** Runs a native call, turning any failure into a SafeFsError so callers never see a raw error. */
function native<T>(path: string, call: () => T): T {
  try {
    return call();
  } catch (error) {
    if (error instanceof SafeFsError) throw error;
    const code = (error as NodeJS.ErrnoException).code;
    throw new SafeFsError(
      code === 'ENOENT' || code === 'ENOTDIR'
        ? 'not-found'
        : code === 'ELOOP'
          ? 'symlink'
          : 'unreadable',
      path,
    );
  }
}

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

export function createSafeFs(
  root: string,
  { maxFileSize = DEFAULT_MAX_FILE_SIZE }: { maxFileSize?: number } = {},
): SafeFs {
  const base = realpathSync(root);
  const inside = base.endsWith(sep) ? base : base + sep;

  /** The checked, normalized form of a repo-relative path; refuses absolute and escaping ones. */
  const relativeOf = (path: string): string => {
    if (path.includes('\0')) throw new SafeFsError('not-found', path);
    if (isAbsolute(path) || /^[A-Za-z]:/.test(path)) throw new SafeFsError('absolute-path', path);
    const relative = normalize(path);
    if (relative === '..' || relative.startsWith(`..${sep}`))
      throw new SafeFsError('outside-root', path);
    return relative;
  };

  /**
   * Absolute path of a repo-relative one, after checking that no component is a symlink, and the
   * lstat of its last component.
   */
  const resolve = (path: string) => {
    const relative = relativeOf(path);
    let current = base;
    let stat = native(path, () => lstatSync(base));
    for (const part of relative === '.' ? [] : relative.split(sep).filter(Boolean)) {
      current = join(current, part);
      stat = native(path, () => lstatSync(current));
      if (stat.isSymbolicLink()) throw new SafeFsError('symlink', path);
    }
    // Defense in depth: no component is a symlink, so realpath must equal the joined path.
    const real = native(path, () => realpathSync(current));
    if (real !== base && !real.startsWith(inside)) throw new SafeFsError('outside-root', path);
    return { absolute: real, stat };
  };

  return {
    root: base,

    readText(path) {
      const { absolute, stat: before } = resolve(path);
      // Checked before open: opening a FIFO or device could block forever.
      if (!before.isFile()) throw new SafeFsError('not-a-file', path);
      if (before.size > maxFileSize) throw new SafeFsError('too-large', path);
      // A hard link can share content with a file outside the root, and nothing shows where the other name is.
      if (before.nlink > 1) throw new SafeFsError('hard-link', path);
      // O_NOFOLLOW refuses a last component that became a symlink after the checks; O_NONBLOCK keeps
      // a file swapped for a FIFO from blocking (both 0 on Windows). A concurrent swap of a parent
      // directory is not covered: the threat model assumes nobody writes the tree during analysis.
      const fd = native(path, () =>
        openSync(
          absolute,
          constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0),
        ),
      );
      try {
        const stat = native(path, () => fstatSync(fd));
        if (!stat.isFile()) throw new SafeFsError('not-a-file', path);
        if (stat.size > maxFileSize) throw new SafeFsError('too-large', path);
        if (stat.nlink > 1) throw new SafeFsError('hard-link', path);
        // Read at most one byte past fstat's size, so a file that grew past the limit is caught.
        const buffer = Buffer.alloc(stat.size + 1);
        let length = 0;
        for (
          let n;
          length < buffer.length &&
          (n = native(path, () => readSync(fd, buffer, length, buffer.length - length, null)));
        )
          length += n;
        if (length > stat.size) throw new SafeFsError('too-large', path);
        return buffer.toString('utf8', 0, length);
      } finally {
        closeSync(fd);
      }
    },

    readDir(path) {
      const { absolute, stat } = resolve(path);
      if (!stat.isDirectory()) throw new SafeFsError('not-a-directory', path);
      return native(path, () => readdirSync(absolute, { withFileTypes: true }))
        .map((entry) => ({ name: entry.name, kind: kindOf(entry) }))
        .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    },

    kindOf(path) {
      try {
        const relative = relativeOf(path);
        if (relative === '.') return 'directory';
        // Resolve the parent, then lstat the last component, so no symlink is ever followed.
        const { absolute: parent } = resolve(dirname(relative));
        return kindOf(native(path, () => lstatSync(join(parent, basename(relative)))));
      } catch (error) {
        if (error instanceof SafeFsError) return undefined;
        throw error;
      }
    },
  };
}

/**
 * Writes the analysis output (system-design.md §6, Write): a temporary file in the same folder,
 * fsync, then rename, so an interrupted write never leaves a damaged file behind. `path` comes
 * from the user (CLI flag or default), never from the analyzed repository.
 */
export function writeFileAtomic(path: string, data: string): void {
  const temp = join(dirname(path), `.${basename(path)}.${process.pid}.tmp`);
  // O_EXCL: never write through a file or symlink someone placed at the temporary name.
  const fd = openSync(temp, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL, 0o644);
  try {
    try {
      const buffer = Buffer.from(data, 'utf8');
      for (let written = 0; written < buffer.length;)
        written += writeSync(fd, buffer, written, buffer.length - written);
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
    renameSync(temp, path);
  } catch (error) {
    rmSync(temp, { force: true });
    throw error;
  }
}

// The only module that touches the file system (security-design §4 rule 3). SafeFs is read-only;
// the one write is writeFileAtomic, for the analysis output at a path the user chose
// (prepareOutputDir creates its folder); readUserFile reads the user's own config, never a repository.
// Paths are repo-relative; symlinks are never followed; every path must stay inside the root
// after realpath; files above the size limit are refused. Errors carry a code so callers can
// write a diagnostic and go on (rule 7) instead of crashing.
import {
  closeSync,
  constants,
  fstatSync,
  lstatSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  statSync,
  readSync,
  realpathSync,
  renameSync,
  rmSync,
  fsyncSync,
  writeSync,
} from 'node:fs';
import { randomBytes } from 'node:crypto';
import { platform } from 'node:os';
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
  {
    maxFileSize = DEFAULT_MAX_FILE_SIZE,
    allowHardLinks = false,
  }: {
    maxFileSize?: number;
    /** Only for trusted trees we installed ourselves (pnpm hard-links package files); never a repository. */
    allowHardLinks?: boolean;
  } = {},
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
      if (before.nlink > 1 && !allowHardLinks) throw new SafeFsError('hard-link', path);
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
        if (stat.nlink > 1 && !allowHardLinks) throw new SafeFsError('hard-link', path);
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
 * Reads a small file the user owns, such as their config file; undefined when it is absent.
 * Unlike SafeFs it follows symlinks (dotfile managers link config files): never use it for a
 * path inside a repository.
 */
export function readUserFile(path: string, maxSize = DEFAULT_MAX_FILE_SIZE): string | undefined {
  let stat;
  try {
    stat = statSync(path);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') return undefined;
    throw error;
  }
  if (!stat.isFile()) throw new Error('not a file');
  if (stat.size > maxSize) throw new Error(`larger than ${maxSize} bytes`);
  return readFileSync(path, 'utf8');
}

/**
 * Creates the output folder if it is missing, then refuses it unless it is a real folder: the
 * default `.play-anything/` sits inside the analyzed repository, which could commit it as a
 * symlink to send the write elsewhere.
 */
export function prepareOutputDir(dir: string): void {
  mkdirSync(dir, { recursive: true });
  const stat = lstatSync(dir);
  if (stat.isSymbolicLink() || !stat.isDirectory()) throw new Error(`Not a folder: ${dir}`);
}

/**
 * Writes the analysis output (system-design.md §6, Write): a temporary file in the same folder,
 * fsync, then rename, so an interrupted write never leaves a damaged file behind. `path` comes
 * from the user (CLI flag or default), never from the analyzed repository.
 */
export function writeFileAtomic(path: string, data: string): void {
  const folder = dirname(path);
  // Keep the mode of the file being replaced (e.g. 0600); a symlink there is replaced, not followed.
  let mode = 0o644;
  try {
    const existing = lstatSync(path);
    if (existing.isFile()) mode = existing.mode & 0o777;
  } catch {
    // no file yet
  }
  // Random names, so a temporary file left by a killed run (PIDs repeat, e.g. PID 1 in containers)
  // never blocks the next one; O_EXCL still refuses a planted file or symlink.
  let temp = '';
  let fd = -1;
  for (let attempt = 0; fd < 0; attempt++) {
    temp = join(folder, `.${basename(path)}.${process.pid}.${randomBytes(6).toString('hex')}.tmp`);
    try {
      fd = openSync(temp, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL, mode);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST' || attempt >= 4) throw error;
    }
  }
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
  // Best effort: make the rename itself durable. Not possible on Windows; a failure here does not
  // undo a write that already succeeded.
  if (platform() !== 'win32') {
    try {
      const dir = openSync(folder, constants.O_RDONLY);
      try {
        fsyncSync(dir);
      } finally {
        closeSync(dir);
      }
    } catch {
      // ignored, see above
    }
  }
}

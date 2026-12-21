import ignore, { type Ignore } from 'ignore';
import type { Diagnostic } from '@play-anything/model';
import { SafeFsError, type SafeFs } from './safe-fs.js';

export const DEFAULT_MAX_FILES = 50_000;

export interface DiscoverOptions {
  maxFiles?: number;
}

export interface DiscoverResult {
  /** Repo-relative paths with `/` separators, sorted. */
  files: string[];
  diagnostics: Diagnostic[];
  /** True when the file limit stopped the walk. */
  partial: boolean;
}

// repository-analysis.md §1: always excluded, at any depth.
const ALWAYS_EXCLUDED = ignore().add([
  'node_modules/',
  '.git', // a folder, or the file a submodule or worktree has instead
  'dist/',
  'build/',
  'coverage/',
  'vendor/',
  '*.min.js',
  '.env*',
  '*.pem',
  '*.key',
]);

// Only code is read for the generated-file check; other files are listed unread.
const CODE = /\.(?:[cm]?[jt]s|[jt]sx)$/;
const GENERATED_HEADER = /@generated|DO NOT EDIT/;
const HEADER_LENGTH = 1024;
const MAX_AVERAGE_LINE = 300;

interface Rules {
  base: string;
  rules: Ignore;
}

interface AttributeRule {
  base: string;
  matches: (relative: string) => boolean;
  value: boolean;
}

/** Lists the files to analyze (repository-analysis.md §1); never follows a symlink. */
export function discover(fs: SafeFs, options: DiscoverOptions = {}): DiscoverResult {
  const maxFiles = options.maxFiles ?? DEFAULT_MAX_FILES;
  const files: string[] = [];
  const diagnostics: Diagnostic[] = [];
  const note = (code: string, severity: Diagnostic['severity'], message: string, file?: string) =>
    diagnostics.push({
      code,
      severity,
      message,
      ...(file === undefined
        ? {}
        : { location: { file, startLine: 1, startCol: 1, endLine: 1, endCol: 1 } }),
    });
  const read = (path: string): string | undefined => {
    try {
      return fs.readText(path);
    } catch (error) {
      if (!(error instanceof SafeFsError)) throw error;
      if (error.code !== 'not-found') {
        note(`file-${error.code}`, 'warning', `Skipped: ${error.code}`, path);
      }
      return undefined;
    }
  };

  // Iterative, so a deeply nested tree cannot overflow the stack.
  const pending: { dir: string; rules: Rules[]; attributes: AttributeRule[] }[] = [
    { dir: '', rules: [], attributes: [] },
  ];
  let partial = false;

  walk: while (pending.length > 0) {
    const { dir, rules: inherited, attributes: inheritedAttributes } = pending.pop()!;
    const attributes = [
      ...inheritedAttributes,
      ...attributeRules(dir, read(join(dir, '.gitattributes'))),
    ];
    const gitignore = read(join(dir, '.gitignore'));
    const rules =
      gitignore === undefined
        ? inherited
        : [...inherited, { base: dir, rules: ignore().add(gitignore) }];

    let entries;
    try {
      entries = fs.readDir(dir === '' ? '.' : dir);
    } catch (error) {
      if (!(error instanceof SafeFsError)) throw error;
      note(`file-${error.code}`, 'warning', `Directory skipped: ${error.code}`, dir || '.');
      continue;
    }

    const subdirs: string[] = [];
    for (const { name, kind } of entries) {
      const path = join(dir, name);
      const test = kind === 'directory' ? `${path}/` : path;
      if (ALWAYS_EXCLUDED.ignores(test) || ignored(rules, test)) continue;
      if (kind === 'directory') {
        subdirs.push(path);
        continue;
      }
      if (kind === 'symlink') {
        note('symlink-skipped', 'info', 'Symlink not followed', path);
        continue;
      }
      if (kind !== 'file') continue;
      // A code file is read now, so one SafeFs refuses (too large, hard link…) is dropped with a diagnostic.
      // shortcut: other files are listed unread, so their size limit is enforced when a later stage reads them.
      const marked = isGenerated(attributes, path);
      const text = CODE.test(path) && !marked ? read(path) : '';
      if (text === undefined) continue;
      if (marked || looksGenerated(text)) {
        note('generated-file', 'info', 'Generated file skipped', path);
        continue;
      }
      if (files.length >= maxFiles) {
        note('file-limit', 'warning', `File limit ${maxFiles} reached; analysis is partial`);
        partial = true;
        break walk;
      }
      files.push(path);
    }
    // Reversed so the stack pops them in sorted order.
    for (const sub of subdirs.reverse()) pending.push({ dir: sub, rules, attributes });
  }

  return { files: files.sort(), diagnostics, partial };
}

const join = (dir: string, name: string) => (dir === '' ? name : `${dir}/${name}`);

// Deeper .gitignore files override shallower ones, as in git.
function ignored(rules: Rules[], path: string): boolean {
  let result = false;
  for (const { base, rules: ig } of rules) {
    const { ignored, unignored } = ig.test(base === '' ? path : path.slice(base.length + 1));
    if (ignored) result = true;
    else if (unignored) result = false;
  }
  return result;
}

// `linguist-generated` in a .gitattributes file. `-x`, `!x` and `x=false` all clear it.
function attributeRules(base: string, text: string | undefined): AttributeRule[] {
  const out: AttributeRule[] = [];
  for (const line of text?.split(/\r?\n/) ?? []) {
    const [pattern, ...attributes] = line.trim().split(/\s+/);
    if (!pattern || pattern.startsWith('#')) continue;
    for (const attribute of attributes) {
      const set = /^linguist-generated(=true)?$/.test(attribute);
      if (set || /^([-!]linguist-generated|linguist-generated=false)$/.test(attribute)) {
        out.push({ base, matches: attributeMatcher(pattern), value: set });
      }
    }
  }
  return out;
}

// gitattributes patterns match the path itself, never a parent folder (unlike .gitignore),
// and a pattern ending in `/` matches no file.
export function attributeMatcher(pattern: string): (relative: string) => boolean {
  if (pattern.endsWith('/')) return () => false;
  const anchored = pattern.includes('/');
  const glob = pattern.replace(/^\//, '');
  let source = '';
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i]!;
    if (glob.startsWith('**/', i)) {
      source += '(?:.*/)?';
      i += 2;
    } else if (glob.startsWith('/**', i) && i + 3 === glob.length) {
      source += '/.*';
      i += 2;
    } else if (c === '*') source += '[^/]*';
    else if (c === '?') source += '[^/]';
    else if (c === '[') {
      const end = glob.indexOf(']', i + 2);
      if (end < 0) return () => false; // git: an unclosed bracket matches nothing
      source += `[${glob
        .slice(i + 1, end)
        .replace(/^!/, '^')
        .replace(/\\/g, '\\\\')}]`;
      i = end;
    } else source += c.replace(/[.+^${}()|[\\\]]/g, '\\$&');
  }
  const regex = new RegExp(`^${source}$`);
  return (relative) =>
    regex.test(anchored ? relative : relative.slice(relative.lastIndexOf('/') + 1));
}

// Deeper files come later; the last matching line wins, as in git.
function isGenerated(rules: AttributeRule[], path: string): boolean {
  for (let i = rules.length - 1; i >= 0; i--) {
    const { base, matches, value } = rules[i]!;
    if (matches(base === '' ? path : path.slice(base.length + 1))) return value;
  }
  return false;
}

function looksGenerated(text: string): boolean {
  if (text === '') return false;
  if (GENERATED_HEADER.test(text.slice(0, HEADER_LENGTH))) return true;
  const lines = text.split('\n').length;
  return text.length / lines > MAX_AVERAGE_LINE;
}

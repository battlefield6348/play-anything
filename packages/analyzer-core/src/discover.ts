import ignore, { type Ignore } from 'ignore';
import type { Diagnostic } from '@play-anything/model';
import { SafeFsError, type SafeFs } from './safe-fs.js';

export const DEFAULT_MAX_FILES = 50_000;

export interface DiscoverOptions {
  maxFiles?: number;
  /**
   * gitignore-syntax patterns; when non-empty, only code files matching one are kept. Other files
   * (package.json, tsconfig.json) stay, since they still shape how the kept code resolves.
   */
  include?: readonly string[];
  /** gitignore-syntax patterns excluded on top of the repository's own rules; a repo `!` cannot undo them. */
  exclude?: readonly string[];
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
  const include = options.include?.length ? ignore().add([...options.include]) : undefined;
  const exclude = ignore().add([...(options.exclude ?? [])]);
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
      if (ALWAYS_EXCLUDED.ignores(test) || exclude.ignores(test) || ignored(rules, test)) continue;
      if (kind === 'directory') {
        subdirs.push(path);
        continue;
      }
      if (kind === 'symlink') {
        note('symlink-skipped', 'info', 'Symlink not followed', path);
        continue;
      }
      if (kind !== 'file' || (include && CODE.test(path) && !include.ignores(path))) continue;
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
// and a pattern ending in `/` matches no file. Matched without RegExp: the pattern is repo input,
// and a regex built from it could throw or backtrack exponentially (security rule 7).
export function attributeMatcher(pattern: string): (relative: string) => boolean {
  if (pattern.endsWith('/')) return () => false;
  const anchored = pattern.includes('/');
  const segments = pattern.replace(/^\//, '').split('/');
  // `a/**` matches everything inside `a`, but not `a` itself.
  if (segments.length > 1 && segments.at(-1) === '**') segments.splice(-1, 1, '*', '**');
  return (relative) =>
    anchored
      ? wildmatch(segments, relative.split('/'), (p) => p === '**', glob)
      : glob(pattern, relative.slice(relative.lastIndexOf('/') + 1));
}

// Two-pointer wildcard match: one backtrack point, so O(pattern × text), never exponential.
function wildmatch<P, T>(
  pattern: readonly P[],
  text: readonly T[],
  isStar: (p: P, t: T | undefined) => boolean,
  one: (p: P, t: T) => boolean,
): boolean {
  let p = 0;
  let t = 0;
  let starP = -1;
  let starT = 0;
  while (t < text.length) {
    if (p < pattern.length && isStar(pattern[p]!, text[t])) {
      starP = p++;
      starT = t;
    } else if (p < pattern.length && one(pattern[p]!, text[t]!)) {
      p++;
      t++;
    } else if (starP >= 0) {
      p = starP + 1;
      t = ++starT;
    } else return false;
  }
  while (p < pattern.length && isStar(pattern[p]!, undefined)) p++;
  return p === pattern.length;
}

// shortcut: steps through code points where git steps through bytes, so `?` or a bracket on a
// non-ASCII name can differ from git; only changes which file counts as generated.
// One path segment, git wildmatch syntax: `*`, `?`, `[...]` with ranges and `[:class:]`, `\` escapes.
function glob(pattern: string, name: string): boolean {
  const tokens = tokenize(pattern);
  return (
    tokens !== undefined &&
    wildmatch(
      tokens,
      [...name],
      (k) => k === '*',
      (k, c) => k !== '*' && k(c),
    )
  );
}

type Token = '*' | ((c: string) => boolean);

function tokenize(pattern: string): Token[] | undefined {
  const tokens: Token[] = [];
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i]!;
    if (c === '*') {
      if (tokens.at(-1) !== '*') tokens.push('*');
    } else if (c === '?') tokens.push(() => true);
    else if (c === '\\') {
      if (i + 1 === pattern.length) return undefined; // git: a trailing backslash matches nothing
      const literal = pattern[++i]!;
      tokens.push((x) => x === literal);
    } else if (c === '[') {
      const set = bracket(pattern, i);
      if (!set) return undefined; // git: an unclosed or invalid bracket matches nothing
      tokens.push(set.test);
      i = set.end;
    } else tokens.push((x) => x === c);
  }
  return tokens;
}

const CLASSES: Record<string, (c: string) => boolean> = {
  alnum: (c) => /^[A-Za-z0-9]$/.test(c),
  alpha: (c) => /^[A-Za-z]$/.test(c),
  digit: (c) => /^[0-9]$/.test(c),
  lower: (c) => /^[a-z]$/.test(c),
  upper: (c) => /^[A-Z]$/.test(c),
  space: (c) => /^\s$/.test(c),
  xdigit: (c) => /^[0-9A-Fa-f]$/.test(c),
  punct: (c) => /^[!-/:-@[-`{-~]$/.test(c),
};

// Mirrors git's wildmatch: each character also matches itself, so `[z-a]` matches `z`.
function bracket(pattern: string, start: number) {
  let i = start + 1;
  const negate = pattern[i] === '!' || pattern[i] === '^';
  if (negate) i++;
  const parts: ((c: string) => boolean)[] = [];
  for (let first = true; i < pattern.length; first = false, i++) {
    let c = pattern[i]!;
    if (c === ']' && !first) {
      const test = (x: string) => parts.some((part) => part(x)) !== negate;
      return { test, end: i };
    }
    if (c === '[' && pattern[i + 1] === ':') {
      const close = pattern.indexOf(':]', i + 2);
      const cls = close < 0 ? undefined : CLASSES[pattern.slice(i + 2, close)];
      if (!cls) return undefined;
      parts.push(cls);
      i = close + 1;
      continue;
    }
    if (c === '\\' && i + 1 < pattern.length) c = pattern[++i]!;
    const low = c;
    parts.push((x) => x === low);
    if (pattern[i + 1] === '-' && i + 2 < pattern.length && pattern[i + 2] !== ']') {
      let high = pattern[i + 2]!;
      i += 2;
      if (high === '\\' && i + 1 < pattern.length) high = pattern[++i]!;
      parts.push((x) => x >= low && x <= high);
    }
  }
  return undefined;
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

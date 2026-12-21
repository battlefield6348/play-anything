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
  '.git/',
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

  const generated = generatedRules(read('.gitattributes'));
  // Iterative, so a deeply nested tree cannot overflow the stack.
  const pending: { dir: string; rules: Rules[] }[] = [{ dir: '', rules: [] }];
  let partial = false;

  walk: while (pending.length > 0) {
    const { dir, rules: inherited } = pending.pop()!;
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
      const text = CODE.test(path) && !isGenerated(generated, path) ? read(path) : '';
      if (text === undefined) continue;
      if (isGenerated(generated, path) || looksGenerated(text)) {
        note('generated-file', 'info', 'Generated file skipped', path);
        continue;
      }
      if (files.length === maxFiles) {
        note('file-limit', 'warning', `File limit ${maxFiles} reached; analysis is partial`);
        partial = true;
        break walk;
      }
      files.push(path);
    }
    // Reversed so the stack pops them in sorted order.
    for (const sub of subdirs.reverse()) pending.push({ dir: sub, rules });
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

// Root .gitattributes `linguist-generated`; the last matching line wins, as in git.
function generatedRules(text: string | undefined): { rules: Ignore; value: boolean }[] {
  const out: { rules: Ignore; value: boolean }[] = [];
  for (const line of text?.split(/\r?\n/) ?? []) {
    const [pattern, ...attributes] = line.trim().split(/\s+/);
    if (!pattern || pattern.startsWith('#')) continue;
    for (const attribute of attributes) {
      if (/^linguist-generated(=true)?$/.test(attribute))
        out.push({ rules: ignore().add(pattern), value: true });
      if (/^(-linguist-generated|linguist-generated=false)$/.test(attribute)) {
        out.push({ rules: ignore().add(pattern), value: false });
      }
    }
  }
  return out;
}

function isGenerated(rules: { rules: Ignore; value: boolean }[], path: string): boolean {
  for (let i = rules.length - 1; i >= 0; i--)
    if (rules[i]!.rules.ignores(path)) return rules[i]!.value;
  return false;
}

function looksGenerated(text: string): boolean {
  if (text === '') return false;
  if (GENERATED_HEADER.test(text.slice(0, HEADER_LENGTH))) return true;
  const lines = text.split('\n').length;
  return text.length / lines > MAX_AVERAGE_LINE;
}

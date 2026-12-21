import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';
import { attributeMatcher, discover } from './discover.js';
import { createSafeFs, SafeFsError, type SafeFs } from './safe-fs.js';
import golden from '../test-data/discover.golden.json' with { type: 'json' };

const fixture = (name: string) =>
  createSafeFs(fileURLToPath(new URL(`../../../fixtures/${name}`, import.meta.url)));
const fs = fixture('discover');

test('lists the fixture exactly as the golden file', () => {
  expect(discover(fs)).toEqual(golden);
});

test('every excluded fixture file exists, so the golden is not passing by accident', () => {
  for (const path of [
    'src/ignored.ts',
    'src/nested/local.ts',
    'debug.log',
    'logs/a.txt',
    'node_modules/pkg/index.js',
    'dist/out.js',
    'build/out.js',
    'coverage/c.json',
    'vendor/v.js',
    'packages/lib/dist/index.js',
    'app.min.js',
    '.env',
    '.env.local',
    'server.pem',
    'server.key',
    'src/gen/client.ts',
    'src/header.ts',
    'src/long.ts',
    'src/other.tmp.ts',
    'src/nested/anchored.ts',
    'src/nested/marked.ts',
  ])
    expect(fs.kindOf(path), path).toBe('file');
  expect(fs.kindOf('src/link.ts')).toBe('symlink');
});

test('stops at the file limit with a diagnostic and a partial result', () => {
  const result = discover(fs, { maxFiles: 3 });
  expect(result.files).toHaveLength(3);
  expect(result.partial).toBe(true);
  expect(result.diagnostics.filter((d) => d.code === 'file-limit')).toHaveLength(1);
});

test('include keeps only matching code files and every other file; exclude wins over a repository `!` rule', () => {
  const code = (f: string) => /\.(?:[cm]?[jt]s|[jt]sx)$/.test(f);
  expect(discover(fs, { include: ['packages/'] }).files).toEqual(
    golden.files.filter((f) => !code(f) || f.startsWith('packages/')),
  );
  expect(discover(fs, { include: ['packages/'] }).files).toContain('package.json');
  expect(discover(fs, { include: ['src/nested/'] }).files.filter(code)).toEqual(
    golden.files.filter((f) => code(f) && f.startsWith('src/nested/')),
  );
  // The fixture's src/nested/.gitignore re-includes keep.tmp.ts with `!`; a user exclude still drops it.
  const result = discover(fs, { exclude: ['*.tmp.ts', 'packages/'] });
  expect(result.files).toEqual(
    golden.files.filter((f) => !f.endsWith('.tmp.ts') && !f.startsWith('packages/')),
  );
});

test('drops a code file SafeFs refuses, with a diagnostic', () => {
  const small = createSafeFs(fs.root, { maxFileSize: 30 });
  const result = discover(small);
  expect(result.files).not.toContain('src/long.ts');
  expect(
    result.diagnostics.filter((d) => d.code === 'file-too-large').map((d) => d.location?.file),
  ).toContain('src/long.ts');
});

test('records one diagnostic per symlink and reads nothing behind it', () => {
  const result = discover(fixture('malicious/symlink-escape'));
  expect(
    result.diagnostics.filter((d) => d.code === 'symlink-skipped').map((d) => d.location?.file),
  ).toEqual(['src/linked-dir', 'src/linked-file.ts']);
  expect(result.files.some((f) => f.includes('linked'))).toBe(false);
});

test('a negative limit lists nothing', () => {
  expect(discover(fs, { maxFiles: -1 })).toMatchObject({ files: [], partial: true });
});

// Expected values from `git check-attr linguist-generated` (git 2.43) on the same patterns.
test.each([
  ['gen/', 'gen/a.ts', false],
  ['gen2', 'gen2/b.ts', false],
  ['gen2', 'gen2', true],
  ['src/gen/**', 'src/gen/c.ts', true],
  ['src/gen/**', 'src/gen/d/e.ts', true],
  ['*.pb.ts', 'x/y.pb.ts', true],
  ['/top.ts', 'top.ts', true],
  ['/top.ts', 'sub/top.ts', false],
  ['a/**/z.ts', 'a/z.ts', true],
  ['a/**/z.ts', 'a/b/c/z.ts', true],
  ['f[0-9].ts', 'f1.ts', true],
  ['f[0-9].ts', 'fa.ts', false],
  ['q?.ts', 'qa.ts', true],
  ['q?.ts', 'qab.ts', false],
  ['x[.ts', 'x[.ts', false],
  ['\\*.ts', '*.ts', true],
  ['\\*.ts', 'a.ts', false],
  ['[[:digit:]]x', '3x', true],
  ['[[:digit:]]x', 'ax', false],
  ['[z-a]', 'z', true],
  ['[z-a]', 'a', false],
  ['abc/**', 'abc', false],
  ['abc/**', 'abc/d', true],
  ['abc/**', 'abc/d/e', true],
  ['[!a]y', 'by', true],
  ['[!a]y', 'ay', false],
  ['[]]w', ']w', true],
  ['k[[:bogus:]]', 'kb', false],
  ['f\\', 'f\\', false],
] as const)('gitattributes pattern %s on %s is %s, as in git', (pattern, path, expected) => {
  expect(attributeMatcher(pattern)(path)).toBe(expected);
});

const stub = (overrides: Partial<SafeFs>): SafeFs => ({
  root: '/stub',
  readText: () => {
    throw new SafeFsError('not-found', 'x');
  },
  readDir: (path) =>
    path === '.'
      ? [
          { name: '.git', kind: 'file' },
          { name: 'a.ts', kind: 'file' },
        ]
      : [],
  kindOf: () => undefined,
  ...overrides,
});

test('excludes a .git file, as submodules and worktrees have', () => {
  const result = discover(
    stub({ readText: (path) => (path === 'a.ts' ? 'export {};' : stub({}).readText(path)) }),
  );
  expect(result.files).toEqual(['a.ts']);
});

test('rethrows an error that is not a SafeFsError', () => {
  expect(() =>
    discover(
      stub({
        readText: () => {
          throw new Error('bug');
        },
      }),
    ),
  ).toThrow('bug');
});

test('never opens an excluded directory', () => {
  const opened: string[] = [];
  discover({
    ...fs,
    readDir: (path) => {
      opened.push(path);
      return fs.readDir(path);
    },
  });
  expect(opened).toEqual(expect.arrayContaining(['.', 'src', 'src/nested', 'packages/lib']));
  for (const excluded of [
    'node_modules',
    'dist',
    'build',
    'coverage',
    'vendor',
    'logs',
    'packages/lib/dist',
  ])
    expect(opened).not.toContain(excluded);
});

test('a hostile gitattributes pattern neither throws nor backtracks', () => {
  const name = 'a'.repeat(255);
  const started = performance.now();
  expect(attributeMatcher('*a*a*a*a*a*a*a*b')(name)).toBe(false);
  expect(attributeMatcher('x/**/**/**/**/**/**/b')(`x/${'a/'.repeat(100)}c`)).toBe(false);
  expect(performance.now() - started).toBeLessThan(50);
  expect(attributeMatcher('[a-\\d]')('b')).toBe(true);
});

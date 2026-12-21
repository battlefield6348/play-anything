import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';
import { discover } from './discover.js';
import { createSafeFs } from './safe-fs.js';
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

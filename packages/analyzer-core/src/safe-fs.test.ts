import { fileURLToPath } from 'node:url';
import { platform, tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, vi } from 'vitest';

// Counts opens, to prove a device is refused before open (opening a FIFO can block forever).
const opened = vi.hoisted(() => ({ count: 0 }));
vi.mock('node:fs', async (importOriginal) => {
  const original = await importOriginal<{ openSync: (...args: unknown[]) => number }>();
  return {
    ...original,
    openSync: (...args: unknown[]) => {
      opened.count++;
      return original.openSync(...args);
    },
  };
});
import { createSafeFs, SafeFsError, type SafeFsErrorCode } from './safe-fs.js';

// Checked-in symlinks: src/linked-file.ts -> ../../_outside/canary.ts, src/linked-dir -> ../../_outside.
const root = fileURLToPath(new URL('../../../fixtures/malicious/symlink-escape', import.meta.url));
const fs = createSafeFs(root);

const refused = (read: () => unknown, code: SafeFsErrorCode) => {
  expect(read).toThrow(SafeFsError);
  try {
    read();
  } catch (error) {
    expect((error as SafeFsError).code).toBe(code);
  }
};

test('reads a normal file and lists a directory', () => {
  expect(fs.readText('src/index.ts')).toContain('export');
  expect(fs.readText('./src/../src/index.ts')).toBe(fs.readText('src/index.ts'));
  expect(fs.readDir('src')).toEqual([
    { name: 'index.ts', kind: 'file' },
    { name: 'linked-dir', kind: 'symlink' },
    { name: 'linked-file.ts', kind: 'symlink' },
  ]);
  expect(fs.kindOf('.')).toBe('directory');
  expect(fs.kindOf('src/index.ts')).toBe('file');
});

test('never follows a symlink, to a file or through a directory', () => {
  refused(() => fs.readText('src/linked-file.ts'), 'symlink');
  refused(() => fs.readText('src/linked-dir/canary.ts'), 'symlink');
  refused(() => fs.readDir('src/linked-dir'), 'symlink');
  expect(fs.kindOf('src/linked-file.ts')).toBe('symlink');
  expect(fs.kindOf('src/linked-dir/canary.ts')).toBeUndefined();
});

test('refuses paths that leave the root', () => {
  refused(() => fs.readText('../_outside/canary.ts'), 'outside-root');
  refused(() => fs.readText('src/../../_outside/canary.ts'), 'outside-root');
  refused(() => fs.readDir('..'), 'outside-root');
  expect(fs.kindOf('../_outside/canary.ts')).toBeUndefined();
});

test('refuses absolute paths', () => {
  refused(
    () =>
      fs.readText(
        fileURLToPath(new URL('../../../fixtures/malicious/_outside/canary.ts', import.meta.url)),
      ),
    'absolute-path',
  );
  refused(() => fs.readText('/etc/hostname'), 'absolute-path');
  refused(() => fs.readText('C:/Windows/win.ini'), 'absolute-path');
  expect(fs.kindOf('/etc/hostname')).toBeUndefined();
});

test('refuses files above the size limit', () => {
  const size = Buffer.byteLength(fs.readText('src/index.ts'));
  expect(createSafeFs(root, { maxFileSize: size }).readText('src/index.ts')).toHaveLength(size);
  refused(
    () => createSafeFs(root, { maxFileSize: size - 1 }).readText('src/index.ts'),
    'too-large',
  );
});

test('reports missing paths and wrong kinds', () => {
  refused(() => fs.readText('src/missing.ts'), 'not-found');
  refused(() => fs.readText('src'), 'not-a-file');
  refused(() => fs.readDir('src/index.ts'), 'not-a-directory');
  expect(fs.kindOf('src/missing.ts')).toBeUndefined();
});

test('maps every native failure to a SafeFsError', () => {
  refused(() => fs.readText('src/index.ts/package.json'), 'not-found');
  refused(() => fs.readText('src/a\0.ts'), 'not-found');
  refused(() => fs.readText('a'.repeat(5000)), 'unreadable');
  expect(fs.kindOf('src/index.ts/package.json')).toBeUndefined();
  expect(fs.kindOf('src/a\0.ts')).toBeUndefined();
  expect(fs.kindOf('a'.repeat(5000))).toBeUndefined();
  expect(fs.kindOf('..')).toBeUndefined();
  expect(fs.kindOf('src/missing/..')).toBe('directory');
});

// A FIFO or device must be refused before open, which could block forever on a FIFO.
test.skipIf(platform() === 'win32')('refuses devices and FIFOs without opening them', () => {
  const dev = createSafeFs('/dev');
  const before = opened.count;
  refused(() => dev.readText('null'), 'not-a-file');
  expect(opened.count).toBe(before);
  expect(dev.kindOf('null')).toBe('other');
});

const root0 = createSafeFs('/');
test.skipIf(platform() === 'win32' || root0.kindOf('root') !== 'directory' || canList('root'))(
  'reports an unreadable directory instead of crashing',
  () => refused(() => root0.readDir('root'), 'unreadable'),
);

function canList(path: string) {
  try {
    root0.readDir(path);
    return true;
  } catch {
    return false;
  }
}

test('refuses a hard link, which may share a file outside the root', async () => {
  // Git cannot store hard links, so the fixture is made here.
  const real = await vi.importActual<RealFs>('node:fs');
  const dir = real.mkdtempSync(join(tmpdir(), 'safefs-'));
  try {
    real.mkdirSync(join(dir, 'repo'));
    real.writeFileSync(join(dir, 'secret.txt'), 'secret');
    real.writeFileSync(join(dir, 'repo', 'plain.txt'), 'plain');
    real.linkSync(join(dir, 'secret.txt'), join(dir, 'repo', 'linked.txt'));
    const repo = createSafeFs(join(dir, 'repo'));
    const before = opened.count;
    refused(() => repo.readText('linked.txt'), 'hard-link');
    expect(opened.count).toBe(before);
    expect(repo.readText('plain.txt')).toBe('plain');
    // Only a tree we installed ourselves may opt out (TypeScript's lib under pnpm).
    expect(createSafeFs(join(dir, 'repo'), { allowHardLinks: true }).readText('linked.txt')).toBe(
      'secret',
    );
  } finally {
    real.rmSync(dir, { recursive: true, force: true });
  }
});

// Spelled out: a `typeof import('node:fs')` type would count as an fs dependency (check:deps).
interface RealFs {
  mkdtempSync(prefix: string): string;
  mkdirSync(path: string): void;
  writeFileSync(path: string, data: string): void;
  linkSync(existing: string, link: string): void;
  rmSync(path: string, options: { recursive: boolean; force: boolean }): void;
}

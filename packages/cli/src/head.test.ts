import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createSafeFs } from '@play-anything/analyzer-core';
import { readHead } from './head.js';

interface RealFs {
  mkdtempSync(prefix: string): string;
  mkdirSync(path: string, options: { recursive: boolean }): void;
  writeFileSync(path: string, data: string): void;
  rmSync(path: string, options: { recursive: boolean; force: boolean }): void;
}
let real: RealFs;
let dir: string;
beforeEach(async () => {
  real = await vi.importActual<RealFs>('node:fs');
  dir = real.mkdtempSync(join(tmpdir(), 'head-'));
  real.mkdirSync(join(dir, '.git/refs/heads/feat'), { recursive: true });
});
afterEach(() => real.rmSync(dir, { recursive: true, force: true }));
const put = (path: string, text: string) => real.writeFileSync(join(dir, path), text);
const A = 'a'.repeat(40);
const B = 'b'.repeat(40);

test('follows a branch to its loose ref, then to packed-refs', () => {
  put('.git/HEAD', 'ref: refs/heads/feat/x\n');
  put('.git/packed-refs', `# pack-refs\n${B} refs/heads/feat/x\n`);
  expect(readHead(createSafeFs(dir))).toBe(B);
  put('.git/refs/heads/feat/x', `${A}\n`);
  expect(readHead(createSafeFs(dir))).toBe(A);
});

test('branch names git allows, such as + @ and non-ASCII', () => {
  for (const branch of ['fix+1', 'user@x', 'función']) {
    real.mkdirSync(join(dir, '.git/refs/heads'), { recursive: true });
    put('.git/HEAD', `ref: refs/heads/${branch}`);
    put(`.git/refs/heads/${branch}`, A);
    expect(readHead(createSafeFs(dir)), branch).toBe(A);
  }
});

test('a detached HEAD is the commit itself', () => {
  put('.git/HEAD', `${A}\n`);
  expect(readHead(createSafeFs(dir))).toBe(A);
});

test('nothing for no git, odd refs or refs that leave .git', () => {
  expect(readHead(createSafeFs(dir))).toBeUndefined();
  for (const head of [
    'ref: refs/heads/../../../etc/x',
    'ref: refs/tags/v1',
    'garbage',
    'ref: refs/heads/none',
  ]) {
    put('.git/HEAD', head);
    expect(readHead(createSafeFs(dir)), head).toBeUndefined();
  }
  put('.git/HEAD', 'ref: refs/heads/main');
  put('.git/refs/heads/main', 'not a sha');
  expect(readHead(createSafeFs(dir))).toBeUndefined();
});

import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

// Fails the Nth writeSync call, to simulate a write interrupted half-way (disk full, crash).
const failure = vi.hoisted(() => ({ atWrite: 0, writes: 0 }));
vi.mock('node:fs', async (importOriginal) => {
  const original = await importOriginal<{ writeSync: (...args: unknown[]) => number }>();
  return {
    ...original,
    writeSync: (...args: unknown[]) => {
      if (++failure.writes === failure.atWrite) throw new Error('disk full');
      return original.writeSync(...args);
    },
  };
});
// Predictable temporary names: the nth name ends in the hex of n (0 = random, as in production).
const names = vi.hoisted(() => ({ predictable: false, next: 0 }));
vi.mock('node:crypto', async (importOriginal) => {
  const original = await importOriginal<{ randomBytes: (n: number) => Buffer }>();
  return {
    ...original,
    randomBytes: (n: number) =>
      names.predictable ? Buffer.alloc(n, names.next++) : original.randomBytes(n),
  };
});
import { prepareOutputDir, readUserFile, writeFileAtomic } from './safe-fs.js';

const tempName = (n: number) =>
  `.graph.json.${process.pid}.${Buffer.alloc(6, n).toString('hex')}.tmp`;

// Spelled out: a `typeof import('node:fs')` type would count as an fs dependency (check:deps).
interface RealFs {
  mkdtempSync(prefix: string): string;
  readFileSync(path: string, encoding: 'utf8'): string;
  writeFileSync(path: string, data: string): void;
  readdirSync(path: string): string[];
  rmSync(path: string, options: { recursive: boolean; force: boolean }): void;
  chmodSync(path: string, mode: number): void;
  statSync(path: string): { mode: number };
  symlinkSync(target: string, path: string): void;
  mkdirSync(path: string): void;
}
let real: RealFs;
let dir: string;
beforeEach(async () => {
  real = await vi.importActual<RealFs>('node:fs');
  dir = real.mkdtempSync(join(tmpdir(), 'atomic-'));
  failure.atWrite = 0;
  failure.writes = 0;
  names.predictable = false;
  names.next = 0;
});
afterEach(() => real.rmSync(dir, { recursive: true, force: true }));

test('writes the whole file', () => {
  writeFileAtomic(join(dir, 'graph.json'), '{"a":1}');
  expect(real.readFileSync(join(dir, 'graph.json'), 'utf8')).toBe('{"a":1}');
  expect(real.readdirSync(dir)).toEqual(['graph.json']);
});

test('an interrupted write keeps the previous file intact and leaves no temporary file', () => {
  const path = join(dir, 'graph.json');
  real.writeFileSync(path, 'previous');
  failure.atWrite = 1;
  expect(() => writeFileAtomic(path, 'x'.repeat(1_000_000))).toThrow('disk full');
  expect(real.readFileSync(path, 'utf8')).toBe('previous');
  expect(real.readdirSync(dir)).toEqual(['graph.json']);
});

test('a temporary file left by a killed run does not block the next write', () => {
  const path = join(dir, 'graph.json');
  real.writeFileSync(join(dir, `.graph.json.${process.pid}.tmp`), 'left over');
  writeFileAtomic(path, 'new');
  expect(real.readFileSync(path, 'utf8')).toBe('new');
});

test('keeps the mode of the file it replaces', () => {
  const path = join(dir, 'graph.json');
  real.writeFileSync(path, 'old');
  real.chmodSync(path, 0o600);
  writeFileAtomic(path, 'new');
  expect(real.statSync(path).mode & 0o777).toBe(0o600);
});

test('never writes through a file or symlink planted at the temporary name', () => {
  const path = join(dir, 'graph.json');
  const outside = join(dir, 'outside.txt');
  real.writeFileSync(outside, 'outside');
  names.predictable = true;
  real.writeFileSync(join(dir, tempName(0)), 'planted');
  real.symlinkSync(outside, join(dir, tempName(1)));
  writeFileAtomic(path, 'new');
  expect(real.readFileSync(path, 'utf8')).toBe('new');
  expect(real.readFileSync(join(dir, tempName(0)), 'utf8')).toBe('planted');
  expect(real.readFileSync(outside, 'utf8')).toBe('outside');
});

test('gives up after five taken names and leaves everything as it was', () => {
  const path = join(dir, 'graph.json');
  real.writeFileSync(path, 'previous');
  names.predictable = true;
  for (let n = 0; n < 5; n++) real.writeFileSync(join(dir, tempName(n)), `planted ${n}`);
  expect(() => writeFileAtomic(path, 'new')).toThrow(/EEXIST/);
  expect(real.readFileSync(path, 'utf8')).toBe('previous');
  for (let n = 0; n < 5; n++)
    expect(real.readFileSync(join(dir, tempName(n)), 'utf8')).toBe(`planted ${n}`);
});

test('prepareOutputDir creates a missing folder and refuses a symlink or a file', () => {
  prepareOutputDir(join(dir, 'a', '.play-anything'));
  writeFileAtomic(join(dir, 'a', '.play-anything', 'graph.json'), '{}');
  expect(real.readFileSync(join(dir, 'a', '.play-anything', 'graph.json'), 'utf8')).toBe('{}');
  prepareOutputDir(join(dir, 'a', '.play-anything')); // already there: fine

  real.mkdirSync(join(dir, 'elsewhere'));
  real.symlinkSync(join(dir, 'elsewhere'), join(dir, 'link'));
  expect(() => prepareOutputDir(join(dir, 'link'))).toThrow('Not a folder');
  real.writeFileSync(join(dir, 'file'), 'x');
  expect(() => prepareOutputDir(join(dir, 'file'))).toThrow();
  expect(real.readdirSync(join(dir, 'elsewhere'))).toEqual([]);
});

test('readUserFile follows a symlink, and refuses a folder or a file over the limit', () => {
  real.writeFileSync(join(dir, 'real.json'), '{}');
  real.symlinkSync(join(dir, 'real.json'), join(dir, 'link.json'));
  expect(readUserFile(join(dir, 'link.json'))).toBe('{}');
  expect(readUserFile(join(dir, 'missing.json'))).toBeUndefined();
  expect(readUserFile(join(dir, 'real.json', 'below'))).toBeUndefined();
  real.mkdirSync(join(dir, 'folder'));
  expect(() => readUserFile(join(dir, 'folder'))).toThrow('not a file');
  expect(() => readUserFile(join(dir, 'real.json'), 1)).toThrow('larger than 1 bytes');
});

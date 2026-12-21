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
import { writeFileAtomic } from './safe-fs.js';

// Spelled out: a `typeof import('node:fs')` type would count as an fs dependency (check:deps).
interface RealFs {
  mkdtempSync(prefix: string): string;
  readFileSync(path: string, encoding: 'utf8'): string;
  writeFileSync(path: string, data: string): void;
  readdirSync(path: string): string[];
  rmSync(path: string, options: { recursive: boolean; force: boolean }): void;
  chmodSync(path: string, mode: number): void;
  statSync(path: string): { mode: number };
}
let real: RealFs;
let dir: string;
beforeEach(async () => {
  real = await vi.importActual<RealFs>('node:fs');
  dir = real.mkdtempSync(join(tmpdir(), 'atomic-'));
  failure.atWrite = 0;
  failure.writes = 0;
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

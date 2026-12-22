import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Ajv } from 'ajv';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { Graph } from '@play-anything/model';
import schema from '../../../schemas/graph.schema.json' with { type: 'json' };
import pkg from '../package.json' with { type: 'json' };
import { run, type Io } from './run.js';
import { version } from './version.js';

const validate = new Ajv({ allErrors: true, strict: true, allowUnionTypes: true })
  .addFormat('date-time', /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z$/)
  .compile(schema);
const fixture = (name: string) =>
  fileURLToPath(new URL(`../../../fixtures/${name}`, import.meta.url));

interface RealFs {
  mkdtempSync(prefix: string): string;
  mkdirSync(path: string, options?: { recursive: boolean }): void;
  readFileSync(path: string, encoding: 'utf8'): string;
  writeFileSync(path: string, data: string): void;
  readdirSync(path: string): string[];
  existsSync(path: string): boolean;
  symlinkSync(target: string, path: string): void;
  cpSync(from: string, to: string, options: { recursive: boolean }): void;
  rmSync(path: string, options: { recursive: boolean; force: boolean }): void;
}
let real: RealFs;
let dir: string;
let config: string;
beforeEach(async () => {
  real = await vi.importActual<RealFs>('node:fs');
  dir = real.mkdtempSync(join(tmpdir(), 'cli-'));
  config = join(dir, 'config'); // XDG_CONFIG_HOME: never the real user's config
});
afterEach(() => real.rmSync(dir, { recursive: true, force: true }));

function io(onLine: (line: string) => void = () => {}): Io & { err: string[]; out: string[] } {
  const err: string[] = [];
  const out: string[] = [];
  return {
    err,
    out,
    stdout: (line) => out.push(line),
    stderr: (line) => {
      err.push(line);
      onLine(line);
    },
    env: { XDG_CONFIG_HOME: config },
    cwd: dir,
  };
}
const readGraph = (path: string) => JSON.parse(real.readFileSync(path, 'utf8')) as Graph;
const copy = (name: string) => {
  const to = join(dir, name);
  real.cpSync(fixture(name), to, { recursive: true });
  return to;
};

test('analyzes a fixture: exit 0 and a graph that passes the schema and has the fixture symbols', async () => {
  const out = join(dir, 'graph.json');
  const code = await run(['analyze', fixture('express-basic'), '--out', out], io());
  expect(code).toBe(0);
  const graph = readGraph(out);
  expect(validate(graph), JSON.stringify(validate.errors)).toBe(true);
  expect(graph.repository).toEqual({ name: 'express-basic', dirty: false, root: '.' });
  expect(graph.analysis.partial).toBeUndefined();
  expect(graph.nodes.some((n) => n.kind === 'symbol')).toBe(true);
  expect(graph.edges.some((e) => e.kind === 'calls')).toBe(true);
  expect(JSON.stringify(graph)).not.toContain(dir); // no absolute path in the output
});

test('two runs give the same bytes apart from startedAt', async () => {
  for (const name of ['express-basic', 'express-layered', 'express-hard']) {
    const [a, b] = [join(dir, 'a.json'), join(dir, 'b.json')];
    expect(await run(['analyze', fixture(name), '--out', a], io())).toBe(0);
    expect(await run(['analyze', fixture(name), '--out', b], io())).toBe(0);
    const bytes = (path: string) =>
      real.readFileSync(path, 'utf8').replace(/"startedAt":\s*"[^"]*"/, '');
    expect(bytes(a)).toBe(bytes(b));
  }
});

test('writes to <path>/.play-anything/graph.json by default', async () => {
  const repo = copy('express-basic');
  expect(await run(['analyze'], { ...io(), cwd: repo })).toBe(0);
  expect(validate(readGraph(join(repo, '.play-anything/graph.json')))).toBe(true);
});

test('a missing path, a file, an unknown command or a bad flag exit 1', async () => {
  real.writeFileSync(join(dir, 'file.txt'), 'x');
  for (const argv of [
    ['analyze', join(dir, 'missing')],
    ['analyze', join(dir, 'file.txt')],
    ['analyse', '.'],
    ['analyze', '.', '--max-files', '0'],
    ['analyze', '.', '--nope'],
    [],
  ])
    expect(await run(argv, io()), argv.join(' ')).toBe(1);
  expect(real.existsSync(join(dir, '.play-anything'))).toBe(false);
});

// Ctrl-C relies on Node's default (end at once, exit 130, nothing written): a SIGINT listener
// would hold Ctrl-C until a synchronous stage ends, so none may be added.
test('registers no SIGINT listener while analyzing', async () => {
  const counts: number[] = [];
  const streams = io(() => counts.push(process.listenerCount('SIGINT')));
  expect(
    await run(['analyze', fixture('express-basic'), '--out', join(dir, 'g.json')], streams),
  ).toBe(0);
  expect(counts.length).toBeGreaterThan(3);
  expect(new Set(counts)).toEqual(new Set([process.listenerCount('SIGINT')]));
});

test('a repository config that tries to relax limits is ignored with a warning', async () => {
  const repo = copy('express-basic');
  real.writeFileSync(
    join(repo, 'play-anything.json'),
    JSON.stringify({ limits: { maxFiles: 1e9 }, ai: true, exclude: ['src/routes/'] }),
  );
  const out = join(dir, 'graph.json');
  const streams = io();
  expect(await run(['analyze', repo, '--out', out, '--max-files', '2'], streams)).toBe(0);
  const graph = readGraph(out);
  expect(graph.analysis.partial).toBe(true); // the flag's limit held
  expect(graph.analysis.config.exclude).toEqual(['src/routes/']);
  expect(
    graph.diagnostics
      .filter((d) => d.code === 'config-ignored')
      .map((d) => d.message.split(' ')[0]),
  ).toEqual(['"ai"', '"limits"']);
  expect(streams.err.filter((l) => l.startsWith('warning:'))).toHaveLength(2);
});

test('the user config sets limits; a broken user config exits 1', async () => {
  real.mkdirSync(join(config, 'play-anything'), { recursive: true });
  real.writeFileSync(join(config, 'play-anything/config.json'), '{"limits":{"maxFiles":1}}');
  const out = join(dir, 'graph.json');
  expect(await run(['analyze', fixture('express-basic'), '--out', out], io())).toBe(0);
  expect(readGraph(out).analysis.partial).toBe(true);
  real.writeFileSync(join(config, 'play-anything/config.json'), '{"limits":{"maxFiles":"all"}}');
  expect(await run(['analyze', fixture('express-basic'), '--out', out], io())).toBe(1);
});

test('refuses a .play-anything folder the repository made a symlink', async () => {
  const repo = copy('express-basic');
  real.mkdirSync(join(dir, 'elsewhere'));
  real.symlinkSync(join(dir, 'elsewhere'), join(repo, '.play-anything'));
  expect(await run(['analyze', repo], io())).toBe(1);
  expect(real.readdirSync(join(dir, 'elsewhere'))).toEqual([]);
});

test('a long repository path in a diagnostic still gives a schema-valid graph', async () => {
  const deep = join(dir, 'deep', ...Array<string>(6).fill('abcdefghijklmnopqrstuvwxyz'));
  real.cpSync(fixture('express-basic'), deep, { recursive: true });
  const out = join(dir, 'graph.json');
  expect(await run(['analyze', join(dir, 'deep'), '--out', out], io())).toBe(0);
  const graph = readGraph(out);
  expect(validate(graph), JSON.stringify(validate.errors)).toBe(true);
  expect(graph.diagnostics.some((d) => d.code === 'tsconfig-selected')).toBe(true);
});

test('pattern flags are checked like config patterns', async () => {
  const out = join(dir, 'graph.json');
  expect(
    await run(
      ['analyze', fixture('express-basic'), '--out', out, '--exclude', 'x'.repeat(1025)],
      io(),
    ),
  ).toBe(1);
  expect(real.existsSync(out)).toBe(false);
});

test('a user config that is a symlink (dotfile managers) is followed', async () => {
  real.mkdirSync(join(config, 'play-anything'), { recursive: true });
  real.writeFileSync(join(dir, 'dotfile.json'), '{"limits":{"maxFiles":1}}');
  real.symlinkSync(join(dir, 'dotfile.json'), join(config, 'play-anything/config.json'));
  const out = join(dir, 'graph.json');
  expect(await run(['analyze', fixture('express-basic'), '--out', out], io())).toBe(0);
  expect(readGraph(out).analysis.partial).toBe(true);
  real.rmSync(join(config, 'play-anything/config.json'), { recursive: false, force: true });
  real.mkdirSync(join(config, 'play-anything/config.json'));
  expect(await run(['analyze', fixture('express-basic'), '--out', out], io())).toBe(1); // a folder
});

test('picks the shallowest tsconfig.json when the root has none', async () => {
  const repo = join(dir, 'mono');
  real.cpSync(fixture('express-basic'), join(repo, 'packages/api'), { recursive: true });
  const out = join(dir, 'graph.json');
  expect(await run(['analyze', repo, '--out', out], io())).toBe(0);
  const graph = readGraph(out);
  expect(graph.diagnostics.find((d) => d.code === 'tsconfig-selected')?.message).toContain(
    'packages/api/tsconfig.json',
  );
  expect(graph.edges.some((e) => e.kind === 'calls')).toBe(true);
});

test('--version prints the package version', async () => {
  const streams = io();
  expect(await run(['--version'], streams)).toBe(0);
  expect(streams.out).toEqual([pkg.version]);
  expect(version).toBe(pkg.version);
});

test('each command refuses the options of the other', async () => {
  const lines: string[] = [];
  const io = { stdout: () => {}, stderr: (l: string) => lines.push(l), env: {}, cwd: '/' };
  expect(await run(['serve', '--out', 'x'], io)).toBe(1);
  expect(await run(['analyze', '--port', '1'], io)).toBe(1);
  expect(lines[0]).toContain('serve does not take --out');
});

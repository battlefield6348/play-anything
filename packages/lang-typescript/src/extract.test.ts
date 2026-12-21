import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';
import { createSafeFs, discover, SafeFsError, type SafeFs } from '@play-anything/analyzer-core';
import { invariantErrors, SCHEMA_VERSION, type Graph } from '@play-anything/model';
import { createRepoProgram } from './program.js';
import { ANALYZER_ID, extract } from './extract.js';

interface GroundTruth {
  symbols: { id: string; kind: string; range: [number, number] }[];
  imports: { from: string; to: string }[];
  calls: { from: string; to: string; callSiteLine: number; expect: string }[];
}

function run(name: string) {
  const fs = createSafeFs(fileURLToPath(new URL(`../../../fixtures/${name}`, import.meta.url)));
  const { files } = discover(fs, { maxFiles: 1000 });
  const gt = JSON.parse(fs.readText('ground-truth.json')) as GroundTruth;
  return { gt, ...extract(createRepoProgram(fs, files, {}), files) };
}

function graphOf(nodes: Graph['nodes'], edges: Graph['edges']): Graph {
  return {
    schemaVersion: SCHEMA_VERSION,
    repository: { name: 'test', dirty: false, root: '.' },
    analysis: {
      tool: 'play-anything',
      toolVersion: '0.0.0',
      startedAt: '2026-12-21T00:00:00Z',
      analyzers: [{ id: ANALYZER_ID, version: '6.0.3' }],
      config: { include: [], exclude: [] },
    },
    nodes,
    edges,
    flows: [],
    diagnostics: [],
  };
}

const sorted = (xs: Iterable<string>) => [...xs].sort();

// The fixtures' ground truth (eval/GT-CONVENTIONS.md) is matched exactly, not just above a threshold.
test.each(['express-basic', 'express-layered', 'express-hard'])(
  '%s: symbols, imports and calls match the ground truth',
  (name) => {
    const { gt, nodes, edges } = run(name);
    expect(
      sorted(
        nodes.flatMap((n) =>
          n.kind === 'symbol'
            ? [`${n.id} ${n.symbolKind} ${n.location!.startLine}-${n.location!.endLine}`]
            : [],
        ),
      ),
    ).toEqual(sorted(gt.symbols.map((s) => `${s.id} ${s.kind} ${s.range[0]}-${s.range[1]}`)));
    expect(
      sorted(edges.filter((e) => e.kind === 'imports').map((e) => `${e.from} ${e.to}`)),
    ).toEqual(sorted(gt.imports.map((i) => `file:${i.from} file:${i.to}`)));
    // Module-level calls come from the file node; the ground truth names them `<module>`.
    const caller = (id: string) => (id.startsWith('file:') ? `sym:${id.slice(5)}#<module>` : id);
    expect(
      sorted(
        edges
          .filter((e) => e.kind === 'calls')
          .flatMap((e) =>
            e.evidence.map(
              (v) => `${caller(e.from)} ${e.to} ${v.location.startLine} ${e.confidence}`,
            ),
          ),
      ),
    ).toEqual(
      sorted(
        gt.calls
          .filter((c) => c.expect !== 'unknown')
          .map((c) => `${c.from} ${c.to} ${c.callSiteLine} ${c.expect}`),
      ),
    );
  },
);

test.each(['express-basic', 'express-layered', 'express-hard'])(
  '%s: every node and edge has evidence and the graph holds the IR invariants',
  (name) => {
    const { nodes, edges } = run(name);
    expect(invariantErrors(graphOf(nodes, edges))).toEqual([]);
    // Each file is contained once; each symbol once, by its file or its class.
    const contained = edges.filter((e) => e.kind === 'contains').map((e) => e.to);
    expect(sorted(contained)).toEqual(
      sorted(nodes.filter((n) => n.kind === 'symbol').map((n) => n.id)),
    );
  },
);

function inMemory(files: Record<string, string>) {
  const fs: SafeFs = {
    root: '/memory',
    readText: (p) => {
      const text = files[p];
      if (text === undefined) throw new SafeFsError('not-found', p);
      return text;
    },
    readDir: () => [],
    kindOf: (p) =>
      p in files
        ? 'file'
        : Object.keys(files).some((f) => f.startsWith(`${p}/`))
          ? 'directory'
          : undefined,
  };
  return extract(createRepoProgram(fs, Object.keys(files)), Object.keys(files));
}

test('a confirmed and an inferred call between the same symbols stay separate edges', () => {
  const { edges } = inMemory({
    'a.ts': [
      'interface Repo { find(): void }',
      'class Db implements Repo { find() {} }',
      'export function use(repo: Repo, db: Db) {',
      '  repo.find();',
      '  db.find();',
      '}',
    ].join('\n'),
  });
  const calls = edges.filter((e) => e.kind === 'calls');
  expect(calls.map((e) => `${e.from} ${e.to} ${e.confidence} ${e.evidence.length}`).sort()).toEqual(
    ['sym:a.ts#use sym:a.ts#Db.find confirmed 1', 'sym:a.ts#use sym:a.ts#Db.find inferred 1'],
  );
  expect(new Set(calls.map((e) => e.id)).size).toBe(calls.length);
  for (const e of calls)
    expect(
      e.evidence.every((v) => (e.confidence === 'inferred') === (v.type === 'heuristic')),
    ).toBe(true);
});

test('the output is the same on every run', () => {
  expect(JSON.stringify(run('express-hard'))).toBe(JSON.stringify(run('express-hard')));
});

const callsOf = (edges: Graph['edges']) =>
  edges
    .filter((e) => e.kind === 'calls')
    .map((e) => `${e.from} ${e.to} ${e.confidence}`)
    .sort();
const importsOf = (edges: Graph['edges']) =>
  edges
    .filter((e) => e.kind === 'imports')
    .map((e) => `${e.from} ${e.to} ${e.confidence}`)
    .sort();

test('a workspace package whose main points at unbuilt dist/ resolves to its src/, inferred', () => {
  const { edges } = inMemory({
    'packages/core/package.json': JSON.stringify({ name: '@x/core', main: 'dist/index.js' }),
    'packages/core/src/index.ts': 'export function c() {}\nexport { d } from "./d";\n',
    'packages/core/src/d.ts': 'export function d() {}\n',
    'packages/app/src/a.ts': 'import { c, d } from "@x/core";\nexport function a() { c(); d(); }\n',
  });
  expect(importsOf(edges)).toEqual([
    'file:packages/app/src/a.ts file:packages/core/src/index.ts inferred',
    'file:packages/core/src/index.ts file:packages/core/src/d.ts confirmed',
  ]);
  expect(callsOf(edges)).toEqual([
    'sym:packages/app/src/a.ts#a sym:packages/core/src/d.ts#d confirmed',
    'sym:packages/app/src/a.ts#a sym:packages/core/src/index.ts#c confirmed',
  ]);
});

test('package.json#imports resolves even under node10 resolution, inferred', () => {
  const { edges } = inMemory({
    'package.json': JSON.stringify({ imports: { '#lib/*': './src/lib/*.ts' } }),
    'tsconfig.json': JSON.stringify({
      compilerOptions: { module: 'commonjs', moduleResolution: 'node' },
    }),
    'src/lib/x.ts': 'export function x() {}\n',
    'src/a.ts': 'import { x } from "#lib/x";\nx();\n',
  });
  expect(importsOf(edges)).toEqual(['file:src/a.ts file:src/lib/x.ts inferred']);
  expect(callsOf(edges)).toEqual(['file:src/a.ts sym:src/lib/x.ts#x confirmed']);
});

test('paths, require and export-from resolve through TypeScript, confirmed', () => {
  const { edges } = inMemory({
    'tsconfig.json': JSON.stringify({
      compilerOptions: { baseUrl: '.', paths: { '@/*': ['src/*'] } },
    }),
    'src/x.ts': 'export function x() {}\n',
    'src/y.js': 'exports.y = function y() {};\n',
    'src/re.ts': 'export { x } from "./x";\n',
    'src/a.ts': 'import { x } from "@/re";\nconst { y } = require("./y");\nx();\n',
  });
  expect(importsOf(edges)).toEqual([
    'file:src/a.ts file:src/re.ts confirmed',
    'file:src/a.ts file:src/y.js confirmed',
    'file:src/re.ts file:src/x.ts confirmed',
  ]);
  expect(callsOf(edges)).toEqual(['file:src/a.ts sym:src/x.ts#x confirmed']);
});

test('a factory that calls a predicate with req still returns a symbol; a wrapper does not', () => {
  const { nodes, edges } = inMemory({
    'a.ts': [
      'function audit(req: unknown) {}',
      'export function requireRole(check: (r: unknown) => boolean) {',
      '  return (req: unknown, res: unknown, next: () => void) => {',
      '    if (!check(req)) return;',
      '    audit(req);',
      '    next();',
      '  };',
      '}',
      'export function wrap(fn: Function) {',
      '  return function (req: unknown, res: unknown, next: unknown) {',
      '    return fn.call(this, req, res, next);',
      '  };',
      '}',
      'export function wrapApply(fn: Function) {',
      '  return function (req: unknown, res: unknown) {',
      '    return fn.apply(this, arguments);',
      '  };',
      '}',
    ].join('\n'),
  });
  expect(sorted(nodes.filter((n) => n.kind === 'symbol').map((n) => n.id))).toEqual([
    'sym:a.ts#audit',
    'sym:a.ts#requireRole',
    'sym:a.ts#requireRole.<anonymous>@3',
    'sym:a.ts#wrap',
    'sym:a.ts#wrapApply',
  ]);
  expect(callsOf(edges)).toEqual(['sym:a.ts#requireRole.<anonymous>@3 sym:a.ts#audit confirmed']);
});

test('a class merged with an earlier interface keeps the IR invariants', () => {
  const { nodes, edges } = inMemory({
    'a.ts': 'interface Foo { bar(): void }\nclass Foo { bar() {} baz() {} }\nexport { Foo };\n',
  });
  expect(invariantErrors(graphOf(nodes, edges))).toEqual([]);
  expect(nodes.find((n) => n.id === 'sym:a.ts#Foo.baz')).toBeDefined();
});

test('a const alias of a function is followed; a let is not', () => {
  const { edges } = inMemory({
    'a.ts': [
      'function load() {}',
      'const g = load;',
      'let h = load;',
      'export function f() { g(); h(); }',
    ].join('\n'),
  });
  const calls = edges.filter((e) => e.kind === 'calls');
  expect(callsOf(calls)).toEqual(['sym:a.ts#f sym:a.ts#load confirmed']);
  // Only the call through g (line 4, column 23); the call through the let is not an edge.
  expect(calls[0]!.evidence.map((v) => v.location.startCol)).toEqual([23]);
});

test('a name over 200 characters is cut and hashed in the id', () => {
  const long = 'k'.repeat(10_000);
  const { nodes, edges } = inMemory({ 'a.ts': `export const o = { '${long}': () => {} };\n` });
  const ids = nodes.map((n) => n.id);
  expect(Math.max(...ids.map((id) => id.length))).toBeLessThan(260);
  expect(ids.some((id) => id.startsWith(`sym:a.ts#o.${'k'.repeat(180)}~`))).toBe(true);
  expect(invariantErrors(graphOf(nodes, edges))).toEqual([]);
});

test('an import map in a package.json Discover did not keep is ignored', () => {
  const files = {
    'package.json': JSON.stringify({ imports: { '#x': './x.ts' } }),
    'x.ts': 'export function x() {}\n',
    'a.ts': 'import { x } from "#x";\nx();\n',
  };
  const fs: SafeFs = {
    root: '/memory',
    readText: (p) => files[p as keyof typeof files],
    readDir: () => [],
    kindOf: (p) => (p in files ? 'file' : undefined),
  };
  const kept = ['x.ts', 'a.ts'];
  expect(importsOf(extract(createRepoProgram(fs, kept), kept).edges)).toEqual([]);
});

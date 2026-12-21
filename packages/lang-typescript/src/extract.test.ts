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
    const graph: Graph = {
      schemaVersion: SCHEMA_VERSION,
      repository: { name, dirty: false, root: '.' },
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
    expect(invariantErrors(graph)).toEqual([]);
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
    kindOf: (p) => (p in files ? 'file' : undefined),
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

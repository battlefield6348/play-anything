import { SCHEMA_VERSION, type Evidence, type Graph } from './graph.js';

const at = (file: string, startLine: number, endLine = startLine): Evidence => ({
  type: 'syntax',
  location: { file, startLine, startCol: 1, endLine, endCol: 1 },
  analyzer: 'ts-compiler',
});

/** A small graph that satisfies the schema and every invariant: one route, its handler and a service call. */
export function exampleGraph(): Graph {
  const fact = (file: string, line: number, end?: number) => ({
    confidence: 'confirmed' as const,
    evidence: [at(file, line, end)],
  });
  return {
    schemaVersion: SCHEMA_VERSION,
    repository: { name: 'example-api', commit: '9f44c8d', dirty: false, root: '.' },
    analysis: {
      tool: 'play-anything',
      toolVersion: '0.1.0',
      startedAt: '2026-12-21T00:00:00Z',
      analyzers: [{ id: 'ts-compiler', version: '6.0.3' }],
      config: { include: ['src/**'], exclude: [] },
    },
    nodes: [
      { id: 'repo:example-api', kind: 'repository', name: 'example-api', ...fact('src/app.ts', 1) },
      { id: 'mod:src', kind: 'module', name: 'src', ...fact('src/app.ts', 1) },
      { id: 'file:src/app.ts', kind: 'file', name: 'app.ts', ...fact('src/app.ts', 1, 9) },
      { id: 'file:src/orders.ts', kind: 'file', name: 'orders.ts', ...fact('src/orders.ts', 1, 9) },
      {
        id: 'sym:src/app.ts#auth',
        kind: 'symbol',
        symbolKind: 'function',
        name: 'auth',
        ...fact('src/app.ts', 3),
      },
      {
        id: 'sym:src/orders.ts#create',
        kind: 'symbol',
        symbolKind: 'function',
        name: 'create',
        ...fact('src/orders.ts', 2, 5),
      },
      {
        id: 'sym:src/orders.ts#save',
        kind: 'symbol',
        symbolKind: 'function',
        name: 'save',
        ...fact('src/orders.ts', 7, 9),
      },
      {
        id: 'ep:POST /orders',
        kind: 'entrypoint',
        entryKind: 'http-route',
        method: 'POST',
        path: '/orders',
        name: 'POST /orders',
        ...fact('src/app.ts', 6),
      },
      { id: 'ext:pg', kind: 'external', name: 'pg', ...fact('src/orders.ts', 1) },
    ],
    edges: [
      {
        id: 'e1',
        kind: 'contains',
        from: 'mod:src',
        to: 'file:src/app.ts',
        ...fact('src/app.ts', 1),
      },
      {
        id: 'e2',
        kind: 'imports',
        from: 'file:src/app.ts',
        to: 'file:src/orders.ts',
        ...fact('src/app.ts', 1),
      },
      {
        id: 'e3',
        kind: 'handles',
        from: 'ep:POST /orders',
        to: 'sym:src/orders.ts#create',
        ...fact('src/app.ts', 6),
      },
      {
        id: 'e4',
        kind: 'middleware',
        from: 'ep:POST /orders',
        to: 'sym:src/app.ts#auth',
        order: 0,
        ...fact('src/app.ts', 6),
      },
      {
        id: 'e5',
        kind: 'calls',
        from: 'sym:src/orders.ts#create',
        to: 'sym:src/orders.ts#save',
        ...fact('src/orders.ts', 3),
      },
      {
        id: 'e6',
        kind: 'uses-external',
        from: 'sym:src/orders.ts#save',
        to: 'ext:pg',
        ...fact('src/orders.ts', 8),
      },
    ],
    flows: [
      {
        id: 'flow:POST /orders',
        entry: 'ep:POST /orders',
        steps: [
          { node: 'sym:src/app.ts#auth', via: 'e4', depth: 0 },
          { node: 'sym:src/orders.ts#create', via: 'e3', depth: 1 },
          { node: 'sym:src/orders.ts#save', via: 'e5', depth: 2 },
        ],
        unresolved: [
          {
            at: 'sym:src/orders.ts#create',
            callSite: { file: 'src/orders.ts', startLine: 4, startCol: 3, endLine: 4, endCol: 9 },
            reason: 'callback',
          },
        ],
      },
    ],
    diagnostics: [
      {
        code: 'unresolved-call',
        severity: 'info',
        message: 'callback parameter',
        node: 'sym:src/orders.ts#create',
      },
    ],
  };
}

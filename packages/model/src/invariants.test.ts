import { expect, test } from 'vitest';
import { exampleGraph } from './example.js';
import type { Graph } from './graph.js';
import { invariantErrors } from './invariants.js';

test('the example graph holds every invariant', () => {
  expect(invariantErrors(exampleGraph())).toEqual([]);
});

const violations: [string, (g: Graph) => void, string][] = [
  ['duplicate node id', (g) => g.nodes.push({ ...g.nodes[1]! }), 'node mod:src: duplicate id'],
  [
    'id prefix that does not match the kind',
    (g) => (g.nodes[0]!.id = 'mod:example-api'),
    'a repository id must start with repo:',
  ],
  ['edge to a missing node', (g) => (g.edges[5]!.to = 'ext:gone'), 'to ext:gone is not a node'],
  [
    'edge between the wrong node kinds',
    (g) => (g.edges[2]!.from = 'file:src/app.ts'),
    'a handles edge cannot go from a file',
  ],
  [
    'middleware edge without order',
    (g) => delete g.edges[3]!.order,
    'order is required on middleware edges',
  ],
  ['fact without evidence', (g) => (g.edges[0]!.evidence = []), 'edge e1: no evidence'],
  [
    'evidence from an undeclared analyzer',
    (g) => (g.nodes[0]!.evidence[0]!.analyzer = 'jelly'),
    'unknown analyzer jelly',
  ],
  [
    'location that ends before it starts',
    (g) => (g.nodes[2]!.evidence[0]!.location.endLine = 0),
    'location ends before it starts',
  ],
  [
    'flow step via a missing edge',
    (g) => (g.flows[0]!.steps[1]!.via = 'e99'),
    'step via e99 is not an edge',
  ],
  [
    'flow entry that is not an entrypoint',
    (g) => (g.flows[0]!.entry = 'sym:src/app.ts#auth'),
    'is not an entrypoint',
  ],
  [
    'contains in the wrong direction',
    (g) => ([g.edges[0]!.from, g.edges[0]!.to] = ['file:src/app.ts', 'mod:src']),
    'a contains edge cannot go from a file to a module',
  ],
  [
    'order on a non-middleware edge',
    (g) => (g.edges[4]!.order = 1),
    'order is required on middleware edges and only there',
  ],
  [
    'two middleware with the same order',
    (g) => g.edges.push({ ...g.edges[3]!, id: 'e7', to: 'sym:src/orders.ts#save' }),
    'middleware order 0 repeats',
  ],
  [
    'a call edge created by an LLM',
    (g) => (g.edges[4]!.evidence[0]!.type = 'llm'),
    'an LLM cannot create a calls edge',
  ],
  [
    'confidence above its evidence',
    (g) => (g.edges[1]!.evidence[0]!.type = 'heuristic'),
    'confidence confirmed does not match its evidence (inferred)',
  ],
  [
    'flow step via an edge to another node',
    (g) => (g.flows[0]!.steps[2]!.via = 'e3'),
    'step via e3 does not lead to',
  ],
  [
    'duplicate flow id',
    (g) => g.flows.push({ ...g.flows[0]! }),
    'flow flow:POST /orders: duplicate id',
  ],
  [
    'unresolved call at an external',
    (g) => (g.flows[0]!.unresolved[0]!.at = 'ext:pg'),
    'which is not a symbol or file',
  ],
  [
    'a node created by an LLM',
    (g) => (g.nodes[6]!.evidence[0]!.type = 'llm'),
    'an LLM cannot create a node',
  ],
  [
    'a reason on another diagnostic',
    (g) => Object.assign(g.diagnostics[0]!, { code: 'file-too-large', reason: 'callback' }),
    'reason belongs to unresolved-call only',
  ],
];

test.each(violations)('reports %s', (_, break_, message) => {
  const graph = exampleGraph();
  break_(graph);
  const errors = invariantErrors(graph);
  expect(errors).toHaveLength(1);
  expect(errors[0]).toContain(message);
});

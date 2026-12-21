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
  [
    'edge to a missing node',
    (g) => (g.edges[4]!.to = 'sym:src/gone.ts#x'),
    'to sym:src/gone.ts#x is not a node',
  ],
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
];

test.each(violations)('reports %s', (_, break_, message) => {
  const graph = exampleGraph();
  break_(graph);
  const errors = invariantErrors(graph);
  expect(errors).toHaveLength(1);
  expect(errors[0]).toContain(message);
});

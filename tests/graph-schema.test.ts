import { Ajv } from 'ajv';
import { expect, test } from 'vitest';
import { exampleGraph } from '../packages/model/src/example.ts';
import schema from '../schemas/graph.schema.json' with { type: 'json' };

const validate = new Ajv({ allErrors: true, strict: true, allowUnionTypes: true })
  .addFormat('date-time', /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z$/)
  .compile(schema);

test('the example graph matches schemas/graph.schema.json', () => {
  expect(validate(exampleGraph()), JSON.stringify(validate.errors)).toBe(true);
});

test('the schema rejects what the types forbid', () => {
  const missing = exampleGraph() as Partial<ReturnType<typeof exampleGraph>>;
  delete missing.flows;
  const noEvidence = exampleGraph();
  noEvidence.nodes[0]!.evidence = [];
  const badKind = exampleGraph() as unknown as { edges: { kind: string }[] };
  badKind.edges[0]!.kind = 'reads';
  const extra = { ...exampleGraph(), source: 'const secret = 1' };
  for (const graph of [missing, noEvidence, badKind, extra]) expect(validate(graph)).toBe(false);
});

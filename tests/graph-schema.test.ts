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

test('the schema keeps source text and absolute paths out of the IR', () => {
  const variants: ((g: ReturnType<typeof exampleGraph>) => void)[] = [
    (g) => (g.nodes[0]!.evidence[0]!.detail = 'x'.repeat(201)),
    (g) => (g.diagnostics[0]!.message = 'x'.repeat(201)),
    (g) => (g.nodes[0]!.name = 'x'.repeat(201)),
    (g) => (g.nodes[0]!.evidence[0]!.location.file = '/home/user/app.ts'),
    (g) => (g.nodes[0]!.evidence[0]!.location.file = 'C:/repo/app.ts'),
    (g) => (g.nodes[0]!.evidence[0]!.location.file = 'src/../../etc/passwd'),
    (g) => Object.assign(g.nodes[7]!, { method: 'post' }),
    (g) => (g.diagnostics[0]!.code = 'x'.repeat(201)),
    (g) => (g.edges[0]!.id = 'x'.repeat(1501)),
  ];
  for (const change of variants) {
    const graph = exampleGraph();
    change(graph);
    expect(validate(graph)).toBe(false);
  }
  const ok = exampleGraph();
  ok.analysis.partial = true;
  ok.nodes[0]!.evidence[0]!.location.file = 'src/..hidden/a..b.ts';
  expect(validate(ok), JSON.stringify(validate.errors)).toBe(true);
});

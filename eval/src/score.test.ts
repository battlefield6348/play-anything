import { describe, expect, test } from 'vitest';
import groundTruth from '../test-data/ground-truth.json' with { type: 'json' };
import empty from '../test-data/prediction-empty.json' with { type: 'json' };
import flawed from '../test-data/prediction-flawed.json' with { type: 'json' };
import perfect from '../test-data/prediction-perfect.json' with { type: 'json' };
import { gtErrors, type GroundTruth } from './gt-schema.ts';
import { predictionErrors, type Prediction } from './prediction.ts';
import { toMarkdown } from './report.ts';
import { score } from './score.ts';

const gt = groundTruth as unknown as GroundTruth;
const of = (hits: number, total: number) => ({ hits, total, value: total ? hits / total : null });

test('test data is valid', () => {
  expect(gtErrors(gt)).toEqual([]);
  for (const prediction of [perfect, flawed, empty]) {
    expect(predictionErrors(prediction)).toEqual([]);
  }
});

// Expected numbers below are worked out by hand from eval/test-data, never copied from the output.
describe('hand-computed scores', () => {
  test('perfect prediction', () => {
    const s = score(gt, perfect);
    expect(s.calls.precision).toEqual({ confirmed: of(8, 8), inferred: of(2, 2) });
    expect(s.calls.recall).toEqual({ all: of(10, 10), confirmed: of(8, 8), inferred: of(2, 2) });
    expect(s.calls.falsePositives).toEqual([]);
    expect(s.calls.falseNegatives).toEqual([]);
    expect(s.imports).toMatchObject({ precision: of(2, 2), recall: of(2, 2) });
    expect(s.routes.recall).toEqual(of(2, 2));
    expect(s.flows).toEqual({ exact: of(2, 2), prefix: of(2, 2), mismatches: [] });
    // 9 symbol ranges + 10 call lines
    expect(s.sourceRefs).toEqual({ accuracy: of(19, 19), errors: [] });
  });

  test('2 false positives and 3 false negatives', () => {
    const s = score(gt, flawed);
    // 7 of the 10 edges found, all reported as confirmed, plus 2 wrong confirmed edges.
    expect(s.calls.precision).toEqual({ confirmed: of(7, 9), inferred: of(0, 0) });
    expect(s.calls.recall).toEqual({ all: of(7, 10), confirmed: of(6, 8), inferred: of(1, 2) });
    expect(s.calls.falsePositives).toEqual([
      'src/app.ts:19 sym:src/app.ts#create -> sym:src/svc.ts#load (confirmed)',
      'src/app.ts:13 sym:src/app.ts#list -> sym:src/svc.ts#save (confirmed)',
    ]);
    expect(s.calls.falseNegatives).toEqual([
      'src/app.ts:12 sym:src/app.ts#list -> sym:src/svc.ts#log (confirmed)',
      'src/svc.ts:9 sym:src/svc.ts#save -> sym:src/repo.ts#B.put (inferred)',
      'src/svc.ts:11 sym:src/svc.ts#save -> sym:src/svc.ts#log (confirmed)',
    ]);
    expect(s.calls.inferredAtUnknown).toEqual([
      'src/svc.ts:4 sym:src/svc.ts#load -> sym:src/svc.ts#check',
    ]);
    expect(s.calls.overconfident).toEqual([
      'src/svc.ts:9 sym:src/svc.ts#save -> sym:src/repo.ts#A.put',
    ]);
    expect(s.routes.recall).toEqual(of(2, 2));
    expect(s.flows.exact).toEqual(of(0, 2));
    expect(s.flows.prefix).toEqual(of(0, 2));
    // load -> check is inferred at an unknown site, so it is not in either flow.
    expect(s.flows.mismatches[0]!.actual.map((id) => id.split('#')[1])).toEqual([
      'list',
      'load',
      'save',
      'A.put',
    ]);
    // 9 symbols (load has a wrong end) + 7 calls (list -> load has a wrong line)
    expect(s.sourceRefs.accuracy).toEqual(of(14, 16));
    expect(s.sourceRefs.errors).toEqual([
      'sym:src/svc.ts#load is 3-6, reported 3-7',
      'src/app.ts:11 sym:src/app.ts#list -> sym:src/svc.ts#load, reported line 12',
    ]);
  });

  test('empty prediction', () => {
    const s = score(gt, empty);
    expect(s.calls.precision).toEqual({ confirmed: of(0, 0), inferred: of(0, 0) });
    expect(s.calls.recall).toEqual({ all: of(0, 10), confirmed: of(0, 8), inferred: of(0, 2) });
    expect(s.calls.falseNegatives).toHaveLength(10);
    expect(s.imports).toMatchObject({ precision: of(0, 0), recall: of(0, 2) });
    expect(s.routes.recall).toEqual(of(0, 2));
    expect(s.flows).toMatchObject({ exact: of(0, 2), prefix: of(0, 2) });
    expect(s.sourceRefs.accuracy).toEqual(of(0, 0));
  });
});

test('a partial ground truth is scored only at its annotated call sites', () => {
  const partial: GroundTruth = {
    ...gt,
    scope: 'partial',
    calls: gt.calls.filter((c) => ['list', 'load'].includes(c.from.split('#')[1]!)),
    entrypoints: gt.entrypoints.slice(0, 1),
    flows: gt.flows.slice(0, 1),
  };
  const s = score(partial, perfect);
  // list -> load and list -> log are annotated; the other 8 predicted calls are not.
  expect(s.calls.recall.all).toEqual(of(2, 2));
  expect(s.calls.precision.confirmed).toEqual(of(2, 2));
  expect(s.calls.outOfScope).toBe(8);
  expect(s.imports).toBeNull();
  expect(s.routes).toEqual({ recall: of(1, 1), missing: [], unexpected: [] });
  // A wrong target at an annotated call site is still a false positive.
  const wrong = structuredClone(perfect) as Prediction;
  wrong.edges.find((e) => e.kind === 'calls' && e.to.endsWith('#load'))!.to = 'sym:src/svc.ts#save';
  expect(score(partial, wrong).calls.precision.confirmed).toEqual(of(1, 2));
});

test('a route with the wrong handler is missed, and a truncated flow is a prefix', () => {
  const p = structuredClone(perfect) as Prediction;
  p.edges.find((e) => e.kind === 'handles')!.to = 'sym:src/app.ts#create';
  expect(score(gt, p).routes).toEqual({
    recall: of(1, 2),
    missing: ['GET /items -> sym:src/app.ts#list'],
    unexpected: ['GET /items -> sym:src/app.ts#create'],
  });

  const cut = structuredClone(perfect) as Prediction;
  cut.edges = cut.edges.filter((e) => !(e.from.endsWith('#list') && e.to.endsWith('#log')));
  expect(score(gt, cut).flows).toMatchObject({ exact: of(1, 2), prefix: of(2, 2) });
});

test('calls on one line are told apart and ordered by column', () => {
  const list = 'sym:src/app.ts#list';
  const [load, log] = ['sym:src/svc.ts#load', 'sym:src/svc.ts#log'];
  const sameLine: GroundTruth = {
    ...gt,
    calls: [log, load, load].map((to) => ({
      from: list,
      to,
      callSiteLine: 11,
      expect: 'confirmed',
    })),
    flows: [{ entry: 'GET /items', path: [list, log, load] }],
  };
  const call = (to: string, ...cols: number[]) => ({
    kind: 'calls',
    from: list,
    to,
    confidence: 'confirmed',
    evidence: cols.map((startCol) => ({ location: { startLine: 11, startCol } })),
  });
  const p = structuredClone(perfect) as Prediction;
  p.edges = [...p.edges.filter((e) => e.kind !== 'calls'), call(load, 9, 20), call(log, 3)];
  const s = score(sameLine, p);
  expect(s.calls.recall.all).toEqual(of(3, 3));
  expect(s.flows.exact).toEqual(of(1, 1));
});

test('rejects malformed predictions', () => {
  expect(predictionErrors({ nodes: [] })).not.toEqual([]);
  const noEvidence = structuredClone(perfect) as Prediction;
  delete noEvidence.edges.find((e) => e.kind === 'calls')!.evidence;
  expect(predictionErrors(noEvidence)).toContain("/edges/5 must have required property 'evidence'");
});

test('the Markdown report shows the numbers and lists every miss', () => {
  const s = score(gt, flawed);
  const report = toMarkdown(s);
  expect(report).toContain('| Call precision, confirmed | 0.778 (7/9) |');
  expect(report).toContain('| Call precision, inferred | n/a (0/0) |');
  for (const item of [...s.calls.falsePositives, ...s.calls.falseNegatives]) {
    expect(report).toContain(`- ${item}`);
  }
});

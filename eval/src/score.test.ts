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
    expect(s.imports).toMatchObject({
      precision: { confirmed: of(2, 2), inferred: of(0, 0) },
      recall: of(2, 2),
    });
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
      'sym:src/svc.ts#load is at 3-6, reported src/svc.ts:3-7',
      'src/app.ts:11 sym:src/app.ts#list -> sym:src/svc.ts#load, reported src/app.ts:10',
    ]);
  });

  test('empty prediction', () => {
    const s = score(gt, empty);
    expect(s.calls.precision).toEqual({ confirmed: of(0, 0), inferred: of(0, 0) });
    expect(s.calls.recall).toEqual({ all: of(0, 10), confirmed: of(0, 8), inferred: of(0, 2) });
    expect(s.calls.falseNegatives).toHaveLength(10);
    expect(s.imports).toMatchObject({ precision: { confirmed: of(0, 0) }, recall: of(0, 2) });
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

test('the random sample is scored on its own, by call site position', () => {
  const load = 'sym:src/svc.ts#load';
  const put = ['sym:src/repo.ts#A.put', 'sym:src/repo.ts#B.put'];
  const sampled: GroundTruth = {
    ...gt,
    scope: 'partial',
    sample: [
      { file: 'src/app.ts', line: 11, col: 3, callee: 'load', target: 'internal', to: [load] },
      { file: 'src/svc.ts', line: 9, col: 3, callee: 'put', target: 'internal', to: put },
      { file: 'src/app.ts', line: 19, col: 3, callee: 'cb', target: 'unknown' },
      { file: 'src/app.ts', line: 13, col: 5, callee: 'json', target: 'external' },
    ],
  };
  expect(gtErrors(sampled)).toEqual([]);
  expect(score(gt, perfect).sample).toBeNull();
  expect(score(sampled, perfect).sample).toEqual({
    sites: 4,
    precision: { confirmed: of(1, 1), inferred: of(2, 2) },
    recall: { all: of(3, 3), confirmed: of(1, 1), inferred: of(2, 2) },
    falsePositives: [],
    falseNegatives: [],
  });

  const p = structuredClone(perfect) as Prediction;
  const add = (from: string, to: string, startLine: number, startCol: number, confidence: string) =>
    p.edges.push({
      kind: 'calls',
      from,
      to,
      confidence,
      evidence: [{ location: { file: 'src/app.ts', startLine, startCol } }],
    });
  // load is missed; a call elsewhere on its line does not make up for it.
  p.edges = p.edges.filter((e) => e.kind !== 'calls' || e.to !== load);
  add('sym:src/app.ts#list', load, 11, 20, 'confirmed');
  p.edges.find((e) => e.to === put[0])!.confidence = 'confirmed';
  // Unknown site: confirmed is wrong, inferred is not scored. External site: any edge is wrong.
  add('sym:src/app.ts#create', load, 19, 3, 'confirmed');
  add('sym:src/app.ts#create', 'sym:src/svc.ts#log', 19, 3, 'inferred');
  add('sym:src/app.ts#list', load, 13, 5, 'confirmed');
  const s = score(sampled, p);
  expect(s.sample).toMatchObject({
    precision: { confirmed: of(1, 3), inferred: of(1, 1) },
    recall: { all: of(2, 3), confirmed: of(0, 1), inferred: of(2, 2) },
  });
  expect(s.sample!.falsePositives).toHaveLength(2);
  expect(s.sample!.falseNegatives).toEqual([
    `src/app.ts:11 sym:src/app.ts#list -> ${load} (confirmed)`,
  ]);
  // The edge at the external call also counts against the overall call precision.
  expect(s.calls.falsePositives).toContain(
    `src/app.ts:13 sym:src/app.ts#list -> ${load} (confirmed)`,
  );
  expect(toMarkdown(s)).toContain('| Random sample precision, confirmed | 0.333 (1/3) |');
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
    evidence: cols.map((startCol) => ({
      location: { file: 'src/app.ts', startLine: 11, startCol },
    })),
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
    expect(report).toContain(`- \`${item}\``);
  }
});

describe('cases that would skew a score', () => {
  const clone = () => structuredClone(perfect) as Prediction;
  const id = (file: string, name: string) => `sym:src/${file}.ts#${name}`;
  const call = (from: string, to: string, startLine: number, confidence = 'confirmed') => ({
    kind: 'calls',
    from,
    to,
    confidence,
    evidence: [{ location: { file: from.slice(4).split('#')[0]!, startLine, startCol: 3 } }],
  });
  const without = (p: Prediction, from: string, to: string) => {
    p.edges = p.edges.filter((e) => e.kind !== 'calls' || e.from !== from || e.to !== to);
    return p;
  };
  const list = id('app', 'list');
  const load = id('svc', 'load');
  const log = id('svc', 'log');

  test('edge order does not matter', () => {
    const p = clone();
    p.edges.reverse();
    expect(score(gt, p)).toEqual(score(gt, perfect));

    // A missed call reported at a wrong line, next to an inferred edge at its real, also unknown, site.
    const save = id('svc', 'save');
    const bPut = id('repo', 'B.put');
    const mixed: GroundTruth = {
      ...gt,
      calls: [...gt.calls, { from: save, callSiteLine: 9, expect: 'unknown' }],
    };
    const q = without(clone(), save, bPut);
    q.edges.push(
      call(save, bPut, 50),
      call(save, load, 9, 'inferred'),
      call(save, bPut, 51, 'inferred'),
    );
    const r = structuredClone(q);
    r.edges.reverse();
    expect(score(mixed, r).calls.precision).toEqual(score(mixed, q).calls.precision);
    expect(score(mixed, q).calls.precision).toEqual({ confirmed: of(9, 9), inferred: of(1, 3) });
  });

  test('a wrong target at another call site is a false positive, not a wrong line', () => {
    // load (line 11) is missed and the log call on line 12 is resolved to load.
    const p = without(without(clone(), list, load), list, log);
    p.edges.push(call(list, load, 12));
    for (const scope of ['complete', 'partial'] as const) {
      const s = score({ ...gt, scope }, p);
      expect(s.calls.precision.confirmed).toEqual(of(6, 7));
      expect(s.calls.recall.all).toEqual(of(8, 10));
    }
  });

  test('partial ground truth gives no credit for a right edge at an unannotated line', () => {
    const p = without(clone(), list, load);
    p.edges.push(call(list, load, 13));
    const s = score({ ...gt, scope: 'partial' }, p);
    expect(s.calls.recall.all).toEqual(of(9, 10));
    expect(s.calls.outOfScope).toBe(1);
  });

  test('a wrong file or start line is a source reference error', () => {
    const p = clone();
    p.nodes[0]!.location!.file = 'src/other.ts';
    p.nodes[1]!.location!.startLine = 9;
    p.edges.find((e) => e.kind === 'calls')!.evidence![0]!.location.file = 'src/other.ts';
    expect(score(gt, p).sourceRefs.accuracy).toEqual(of(16, 19));
  });

  test('imports of external packages are ignored, wrong files are false positives', () => {
    const p = clone();
    const add = (to: string, confidence: string) =>
      p.edges.push({ kind: 'imports', from: 'file:src/repo.ts', to, confidence });
    add('external:express', 'confirmed');
    add('file:src/app.ts', 'inferred');
    p.edges.push({ ...p.edges.find((e) => e.kind === 'imports')!, confidence: 'inferred' });
    expect(score(gt, p).imports).toEqual({
      precision: { confirmed: of(2, 2), inferred: of(0, 1) },
      recall: of(2, 2),
      falsePositives: ['src/repo.ts -> src/app.ts (inferred)'],
      falseNegatives: [],
    });
  });

  test('an edge reported with both confidences counts once, as confirmed', () => {
    const p = clone();
    p.edges.unshift(call(list, load, 11, 'inferred'));
    p.edges.push(call(list, load, 11, 'inferred'));
    expect(score(gt, p).calls.precision).toEqual({ confirmed: of(8, 8), inferred: of(2, 2) });
  });

  test('an inferred edge is not excused when the same line also misses a known call', () => {
    const save = id('svc', 'save');
    const mixed: GroundTruth = {
      ...gt,
      calls: [...gt.calls, { from: save, callSiteLine: 9, expect: 'unknown' }],
    };
    const p = without(clone(), save, id('repo', 'B.put'));
    p.edges.push(call(save, load, 9, 'inferred'));
    const s = score(mixed, p);
    expect(s.calls.inferredAtUnknown).toEqual([]);
    expect(s.calls.precision.inferred).toEqual(of(1, 2));
  });

  test('a second handler for one route is reported and changes the flow', () => {
    const p = clone();
    const put = id('repo', 'A.put');
    p.edges.push({ kind: 'handles', from: 'ep:GET /items', to: put, confidence: 'confirmed' });
    const s = score(gt, p);
    expect(s.routes.unexpected).toEqual([`GET /items -> ${put}`]);
    expect(s.flows.exact).toEqual(of(1, 2));

    const twice = clone();
    twice.nodes.push({ id: 'ep:again', kind: 'entrypoint', method: 'GET', path: '/items' });
    twice.edges.push({ kind: 'handles', from: 'ep:again', to: put, confidence: 'confirmed' });
    expect(score(gt, twice).flows.exact).toEqual(of(1, 2));
  });

  test('flows follow middleware order, order candidates by line and stop at cycles', () => {
    const auth = id('app', 'auth');
    const check = id('svc', 'check');
    const aPut = id('repo', 'A.put');
    const bPut = id('repo', 'B.put');
    const cyclic: GroundTruth = {
      ...gt,
      flows: [{ entry: 'GET /items', path: [auth, check, list, bPut, load, log, aPut] }],
    };
    const p = clone();
    p.edges = p.edges.filter((e) => e.kind !== 'calls');
    const middleware = (to: string, order: number) =>
      p.edges.push({
        kind: 'middleware',
        from: 'ep:GET /items',
        to,
        order,
        confidence: 'confirmed',
      });
    middleware(check, 2);
    middleware(auth, 1);
    // Line 11 first; its candidates by file (repo, svc), then by declaration line (load, log).
    p.edges.push(call(load, list, 5), call(list, aPut, 12), call(list, log, 11));
    p.edges.push(call(list, load, 11), call(list, bPut, 11));
    expect(score(cyclic, p).flows.exact).toEqual(of(1, 1));
  });
});

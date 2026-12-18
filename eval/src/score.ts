import { sampledCall, type GroundTruth } from './gt-schema.ts';
import type { Confidence, Prediction } from './prediction.ts';

/** `value` is null when there is nothing to divide by, e.g. the precision of an empty output. */
export interface Ratio {
  hits: number;
  total: number;
  value: number | null;
}

export interface Score {
  repo: string;
  scope: GroundTruth['scope'];
  calls: {
    precision: Record<Confidence, Ratio>;
    recall: Record<Confidence | 'all', Ratio>;
    falsePositives: string[];
    falseNegatives: string[];
    /** Inferred edges at call sites the ground truth marks unknown: listed, not scored (CR-008). */
    inferredAtUnknown: string[];
    /** Correct edges reported as confirmed where the ground truth only supports inferred. */
    overconfident: string[];
    /** Partial ground truth only: predicted calls at call sites that were not annotated. */
    outOfScope: number;
  };
  /** The random call sites only, matched by position; null without a sample. */
  sample: {
    sites: number;
    precision: Record<Confidence, Ratio>;
    recall: Record<Confidence | 'all', Ratio>;
    falsePositives: string[];
    falseNegatives: string[];
  } | null;
  /** Null for partial ground truth, which does not list every import. */
  imports: {
    precision: Record<Confidence, Ratio>;
    recall: Ratio;
    falsePositives: string[];
    falseNegatives: string[];
  } | null;
  routes: { recall: Ratio; missing: string[]; unexpected: string[] };
  flows: { exact: Ratio; prefix: Ratio; mismatches: FlowMismatch[] };
  sourceRefs: { accuracy: Ratio; errors: string[] };
}

export interface FlowMismatch {
  entry: string;
  expected: string[];
  actual: string[];
}

interface Call {
  from: string;
  to: string;
  file: string;
  line: number;
  col: number;
  confidence: Confidence;
}

const ratio = (hits: number, total: number): Ratio => ({
  hits,
  total,
  value: total === 0 ? null : hits / total,
});

const fileOf = (id: string) => id.replace(/^\w+:/, '').split('#')[0]!;
const showCall = (c: { from: string; to?: string }, line: number) =>
  `${fileOf(c.from)}:${line} ${c.from} -> ${c.to ?? '?'}`;

export function score(gt: GroundTruth, prediction: Prediction): Score {
  const predicted = predictedCalls(prediction);
  const calls = scoreCalls(gt, predicted);
  return {
    repo: gt.repo.name,
    scope: gt.scope,
    calls: calls.result,
    sample: scoreSample(gt, predicted),
    imports: gt.scope === 'complete' ? scoreImports(gt, prediction) : null,
    routes: scoreRoutes(gt, prediction),
    flows: scoreFlows(gt, prediction, calls.flowCalls),
    sourceRefs: scoreSourceRefs(gt, prediction, calls.matches),
  };
}

/** One entry per call site; module-level calls use the ground truth's `<module>` pseudo-symbol. */
function predictedCalls(prediction: Prediction): Call[] {
  const calls = new Map<string, Call>();
  for (const edge of prediction.edges) {
    if (edge.kind !== 'calls') continue;
    const from = edge.from.startsWith('file:') ? `sym:${fileOf(edge.from)}#<module>` : edge.from;
    for (const { location } of edge.evidence ?? []) {
      const key = `${from} ${edge.to} ${location.startLine}:${location.startCol}`;
      const known = calls.get(key);
      if (known?.confidence === 'confirmed') continue;
      calls.set(key, {
        from,
        to: edge.to,
        file: location.file,
        line: location.startLine,
        col: location.startCol,
        confidence: edge.confidence as Confidence,
      });
    }
  }
  // Confirmed first, so that results do not depend on edge order.
  return [...calls.values()].sort(
    (a, b) => Number(b.confidence === 'confirmed') - Number(a.confidence === 'confirmed'),
  );
}

function scoreCalls(gt: GroundTruth, predicted: Call[]) {
  const unknownSites = new Set<string>();
  const annotatedSites = new Set<string>();
  const annotatedLines = new Set<string>();
  const open = new Set<GroundTruth['calls'][number]>();
  for (const call of gt.calls) {
    annotatedLines.add(`${fileOf(call.from)}:${call.callSiteLine}`);
    annotatedSites.add(`${call.from}:${call.callSiteLine}`);
    if (call.expect === 'unknown') unknownSites.add(`${call.from}:${call.callSiteLine}`);
    else open.add(call);
  }
  // Every call on a sampled line is annotated, so an edge at an external call is a false positive.
  for (const { file, line } of gt.sample ?? []) annotatedLines.add(`${file}:${line}`);

  const matches: { call: Call; expected: GroundTruth['calls'][number] }[] = [];
  const take = (call: Call, sameLine: boolean) => {
    for (const expected of open) {
      if (expected.from !== call.from || expected.to !== call.to) continue;
      if (sameLine && expected.callSiteLine !== call.line) continue;
      open.delete(expected);
      matches.push({ call, expected });
      return true;
    }
    return false;
  };

  const unmatched = predicted.filter((call) => !take(call, true));
  const missedSites = new Set([...open].map((c) => `${c.from}:${c.callSiteLine}`));
  const falsePositives: Call[] = [];
  const inferredAtUnknown: Call[] = [];
  let outOfScope = 0;
  for (const call of unmatched) {
    const site = `${call.from}:${call.line}`;
    if (unknownSites.has(site) && call.confidence === 'inferred' && !missedSites.has(site)) {
      inferredAtUnknown.push(call);
    } else if (gt.scope === 'partial') {
      // Unannotated lines may hold correct calls, so no guess is made about them.
      if (annotatedLines.has(`${fileOf(call.from)}:${call.line}`)) falsePositives.push(call);
      else outOfScope++;
    } else if (annotatedSites.has(site) || !take(call, false)) {
      // A right edge at a line without any call counts as found, with a source reference error.
      falsePositives.push(call);
    }
  }

  const precision = (confidence: Confidence) => {
    const hits = matches.filter((m) => m.call.confidence === confidence).length;
    const misses = falsePositives.filter((c) => c.confidence === confidence).length;
    return ratio(hits, hits + misses);
  };
  const recall = (expect?: Confidence) => {
    const hits = matches.filter((m) => !expect || m.expected.expect === expect).length;
    const misses = [...open].filter((c) => !expect || c.expect === expect).length;
    return ratio(hits, hits + misses);
  };
  return {
    matches,
    flowCalls: predicted.filter((call) => !inferredAtUnknown.includes(call)),
    result: {
      precision: { confirmed: precision('confirmed'), inferred: precision('inferred') },
      recall: { all: recall(), confirmed: recall('confirmed'), inferred: recall('inferred') },
      falsePositives: falsePositives.map((c) => `${showCall(c, c.line)} (${c.confidence})`),
      falseNegatives: [...open].map((c) => `${showCall(c, c.callSiteLine)} (${c.expect})`),
      inferredAtUnknown: inferredAtUnknown.map((c) => showCall(c, c.line)),
      overconfident: matches
        .filter((m) => m.call.confidence === 'confirmed' && m.expected.expect === 'inferred')
        .map((m) => showCall(m.call, m.call.line)),
      outOfScope,
    },
  };
}

/** Unlike `calls`, leaves out other calls on the same line and calls annotated only for a flow. */
function scoreSample(gt: GroundTruth, predicted: Call[]): Score['sample'] {
  if (!gt.sample) return null;
  const position = (c: { file: string; line: number; col: number }) =>
    `${c.file}:${c.line}:${c.col}`;
  const bySite = Map.groupBy(predicted, position);
  const hits: { confidence: Confidence; expect: string }[] = [];
  const wrong: Call[] = [];
  const missed: GroundTruth['calls'] = [];
  for (const site of gt.sample) {
    const reported = new Set(bySite.get(position(site)));
    for (const to of site.to ?? []) {
      const expected = sampledCall(gt, site, to)!;
      const call = [...reported].find((c) => c.from === expected.from && c.to === to);
      if (!call) {
        missed.push(expected);
        continue;
      }
      reported.delete(call);
      hits.push({ confidence: call.confidence, expect: expected.expect });
    }
    for (const call of reported) {
      // Inferred edges at unknown sites are not scored (CR-008).
      if (site.target !== 'unknown' || call.confidence === 'confirmed') wrong.push(call);
    }
  }

  const precision = (confidence: Confidence) => {
    const right = hits.filter((h) => h.confidence === confidence).length;
    return ratio(right, right + wrong.filter((c) => c.confidence === confidence).length);
  };
  const recall = (expect?: Confidence) => {
    const found = hits.filter((h) => !expect || h.expect === expect).length;
    return ratio(found, found + missed.filter((c) => !expect || c.expect === expect).length);
  };
  return {
    sites: gt.sample.length,
    precision: { confirmed: precision('confirmed'), inferred: precision('inferred') },
    recall: { all: recall(), confirmed: recall('confirmed'), inferred: recall('inferred') },
    falsePositives: wrong.map((c) => `${showCall(c, c.line)} (${c.confidence})`),
    falseNegatives: missed.map((c) => `${showCall(c, c.callSiteLine)} (${c.expect})`),
  };
}

function scoreImports(gt: GroundTruth, prediction: Prediction): Score['imports'] {
  const expected = new Set(gt.imports.map((i) => `${i.from} -> ${i.to}`));
  const actual = new Map<string, string>();
  for (const { kind, from, to, confidence } of prediction.edges) {
    // Imports of external packages are valid IR but not annotated.
    if (kind !== 'imports' || !to.startsWith('file:')) continue;
    const key = `${fileOf(from)} -> ${fileOf(to)}`;
    if (actual.get(key) !== 'confirmed') actual.set(key, confidence);
  }
  const precision = (wanted: Confidence) => {
    const reported = [...actual].filter(([, confidence]) => confidence === wanted);
    return ratio(reported.filter(([key]) => expected.has(key)).length, reported.length);
  };
  const falseNegatives = [...expected].filter((i) => !actual.has(i));
  return {
    precision: { confirmed: precision('confirmed'), inferred: precision('inferred') },
    recall: ratio(expected.size - falseNegatives.length, expected.size),
    falsePositives: [...actual]
      .filter(([key]) => !expected.has(key))
      .map(([key, confidence]) => `${key} (${confidence})`),
    falseNegatives,
  };
}

/** Predicted entrypoints as `METHOD path`, each with its handlers and ordered middleware. */
function predictedRoutes(prediction: Prediction) {
  return prediction.nodes
    .filter((n) => n.kind === 'entrypoint')
    .map((n) => ({
      entry: `${n.method} ${n.path}`,
      handlers: prediction.edges
        .filter((e) => e.kind === 'handles' && e.from === n.id)
        .map((e) => e.to),
      middleware: prediction.edges
        .filter((e) => e.kind === 'middleware' && e.from === n.id)
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
        .map((e) => e.to),
    }));
}

function scoreRoutes(gt: GroundTruth, prediction: Prediction): Score['routes'] {
  const entries = new Set(gt.entrypoints.map((e) => `${e.method} ${e.path}`));
  const expected = gt.entrypoints.map((e) => `${e.method} ${e.path} -> ${e.handler}`);
  const actual = predictedRoutes(prediction)
    .filter((r) => gt.scope === 'complete' || entries.has(r.entry))
    .flatMap((r) => (r.handlers.length ? r.handlers : ['?']).map((h) => `${r.entry} -> ${h}`));
  const missing = expected.filter((r) => !actual.includes(r));
  return {
    recall: ratio(expected.length - missing.length, expected.length),
    missing,
    unexpected: actual.filter((r) => !expected.includes(r)),
  };
}

function scoreFlows(gt: GroundTruth, prediction: Prediction, calls: Call[]): Score['flows'] {
  const routes = predictedRoutes(prediction);
  const startLines = new Map(prediction.nodes.map((n) => [n.id, n.location?.startLine ?? 0]));
  const byCaller = Map.groupBy(
    calls.toSorted(
      (a, b) =>
        a.line - b.line ||
        a.col - b.col ||
        compare(fileOf(a.to), fileOf(b.to)) ||
        (startLines.get(a.to) ?? 0) - (startLines.get(b.to) ?? 0),
    ),
    (call) => call.from,
  );

  let exact = 0;
  let prefix = 0;
  const mismatches: FlowMismatch[] = [];
  for (const flow of gt.flows) {
    const matching = routes.filter((r) => r.entry === flow.entry);
    const visited = new Set<string>();
    const visit = (id: string) => {
      if (visited.has(id)) return;
      visited.add(id);
      for (const call of byCaller.get(id) ?? []) visit(call.to);
    };
    for (const route of matching) [...route.middleware, ...route.handlers].forEach(visit);

    const actual = [...visited];
    const isPrefix = actual.length > 0 && actual.every((id, i) => id === flow.path[i]);
    if (isPrefix) prefix++;
    if (isPrefix && actual.length === flow.path.length) exact++;
    else mismatches.push({ entry: flow.entry, expected: flow.path, actual });
  }
  return {
    exact: ratio(exact, gt.flows.length),
    prefix: ratio(prefix, gt.flows.length),
    mismatches,
  };
}

const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** Files, symbol ranges and call lines, checked only where the prediction matches the ground truth. */
function scoreSourceRefs(
  gt: GroundTruth,
  prediction: Prediction,
  matches: { call: Call; expected: GroundTruth['calls'][number] }[],
): Score['sourceRefs'] {
  const ranges = new Map(gt.symbols.map((s) => [s.id, s.range]));
  const errors: string[] = [];
  let checked = matches.length;
  for (const { id, kind, location } of prediction.nodes) {
    const range = ranges.get(id);
    if (kind !== 'symbol' || !range || !location) continue;
    checked++;
    const reported = `${location.file}:${location.startLine}-${location.endLine}`;
    if (reported !== `${fileOf(id)}:${range.join('-')}`) {
      errors.push(`${id} is at ${range.join('-')}, reported ${reported}`);
    }
  }
  for (const { call, expected } of matches) {
    if (call.line !== expected.callSiteLine || call.file !== fileOf(call.from)) {
      errors.push(`${showCall(call, expected.callSiteLine)}, reported ${call.file}:${call.line}`);
    }
  }
  return { accuracy: ratio(checked - errors.length, checked), errors };
}

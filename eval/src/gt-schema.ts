import { Ajv2020 } from 'ajv/dist/2020.js';
import schema from '../gt.schema.json' with { type: 'json' };

// strictRequired flags `required` inside if/then/else subschemas whose properties live on the parent.
const ajv = new Ajv2020({ allErrors: true, strict: true, strictRequired: false });
const validate = ajv.compile(schema);

export interface GroundTruth {
  repo: { name: string };
  scope: 'complete' | 'partial';
  symbols: { id: string; range: [number, number] }[];
  imports: { from: string; to: string }[];
  calls: {
    from: string;
    to?: string;
    callSiteLine: number;
    expect: 'confirmed' | 'inferred' | 'unknown';
  }[];
  entrypoints: { method: string; path: string; handler: string; middleware: string[] }[];
  flows: { entry: string; path: string[] }[];
}

/** Returns human-readable errors as `<instancePath> <message>`; empty means the ground truth is valid. */
export function gtErrors(data: unknown): string[] {
  if (!validate(data)) {
    return (validate.errors ?? []).map((e) => `${e.instancePath || '/'} ${e.message ?? 'invalid'}`);
  }
  return consistencyErrors(data as unknown as GroundTruth);
}

/** Checks JSON Schema cannot express: line order, duplicate symbols and dangling references. */
function consistencyErrors(gt: GroundTruth): string[] {
  const errors: string[] = [];
  const ids = new Set<string>();
  const checkRef = (path: string, id: string) => {
    if (!ids.has(id)) errors.push(`${path} is not listed in symbols: ${id}`);
  };

  gt.symbols.forEach(({ id, range: [start, end] }, i) => {
    if (start > end) errors.push(`/symbols/${i}/range start ${start} is after end ${end}`);
    if (ids.has(id)) errors.push(`/symbols/${i}/id is a duplicate: ${id}`);
    ids.add(id);
  });
  gt.calls.forEach(({ from, to }, i) => {
    if (!from.endsWith('#<module>')) checkRef(`/calls/${i}/from`, from);
    if (to !== undefined) checkRef(`/calls/${i}/to`, to);
  });
  gt.entrypoints.forEach(({ handler, middleware }, i) => {
    checkRef(`/entrypoints/${i}/handler`, handler);
    middleware.forEach((id, j) => checkRef(`/entrypoints/${i}/middleware/${j}`, id));
  });
  const entries = gt.entrypoints.map(({ method, path }) => `${method} ${path}`);
  gt.flows.forEach(({ entry, path }, i) => {
    const matching = entries.filter((e) => e === entry).length;
    if (matching !== 1) errors.push(`/flows/${i}/entry matches ${matching} entrypoints: ${entry}`);
    path.forEach((id, j) => checkRef(`/flows/${i}/path/${j}`, id));
  });
  return errors;
}

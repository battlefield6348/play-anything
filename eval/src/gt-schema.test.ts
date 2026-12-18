import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { gtErrors } from './gt-schema.ts';

const dir = new URL('../schema-examples/', import.meta.url);
const load = (kind: string, file: string): unknown =>
  JSON.parse(readFileSync(new URL(`${kind}/${file}`, dir), 'utf8'));
const files = (kind: string) => readdirSync(new URL(kind, dir)).filter((f) => f.endsWith('.json'));

// Each invalid example differs from valid/complete.json by one defect; the error must point at it,
// so an unrelated change to the valid example cannot make these pass for the wrong reason.
const defects: Record<string, string> = {
  'bad-expect.json': '/calls/0/expect ',
  'confirmed-call-without-target.json': '/calls/0 ',
  'missing-calls.json': "/ must have required property 'calls'",
  'missing-commit.json': "/repo must have required property 'commit'",
  'path-escapes-repo.json': '/imports/0/to ',
  'unknown-call-with-target.json': '/calls/1',
  'range-reversed.json': '/symbols/0/range ',
  'path-not-normalized.json': '/imports/0/from ',
  'symbol-path-escapes-repo.json': '/symbols/0/id ',
  'call-to-missing-symbol.json': '/calls/0/to ',
  'flow-without-entrypoint.json': '/flows/0/entry ',
  'duplicate-symbol.json': '/symbols/4/id ',
  'sampled-internal-call-without-target.json': '/sample/0 ',
  'sampled-call-missing-from-calls.json': '/sample/0 is not listed in calls',
};

describe('ground-truth schema', () => {
  test.each(files('valid'))('accepts valid/%s', (file) => {
    expect(gtErrors(load('valid', file))).toEqual([]);
  });

  test.each(files('invalid'))('rejects invalid/%s for its intended defect', (file) => {
    const errors = gtErrors(load('invalid', file));
    expect(defects[file], `no expected defect listed for ${file}`).toBeDefined();
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.every((e) => e.startsWith(defects[file]!))).toBe(true);
  });

  test.each([
    '/calls/0/from',
    '/entrypoints/0/handler',
    '/entrypoints/0/middleware/0',
    '/flows/0/path/0',
  ])('rejects a dangling reference at %s', (path) => {
    const gt = load('valid', 'complete.json') as Record<string, unknown>;
    const keys = path.slice(1).split('/');
    const last = keys.pop()!;
    const parent = keys.reduce((node, key) => node[key] as Record<string, unknown>, gt);
    parent[last] = 'sym:src/missing.ts#gone';
    const errors = gtErrors(gt);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatch(new RegExp(`^${path} is not listed`));
  });

  test('rejects a flow whose route is registered twice', () => {
    const gt = load('valid', 'complete.json') as { entrypoints: unknown[] };
    gt.entrypoints.push(gt.entrypoints[0]);
    expect(gtErrors(gt)).toEqual(['/flows/0/entry matches 2 entrypoints: POST /api/orders']);
  });

  test('has at least 5 invalid examples', () => {
    expect(files('invalid').length).toBeGreaterThanOrEqual(5);
  });
});

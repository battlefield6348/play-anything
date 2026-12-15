import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { gtErrors } from './gt-schema.ts';

const dir = new URL('../schema-examples/', import.meta.url);
const load = (kind: string, file: string): unknown =>
  JSON.parse(readFileSync(new URL(`${kind}/${file}`, dir), 'utf8'));
const files = (kind: string) => readdirSync(new URL(kind, dir)).filter((f) => f.endsWith('.json'));

describe('ground-truth schema', () => {
  test.each(files('valid'))('accepts valid/%s', (file) => {
    expect(gtErrors(load('valid', file))).toEqual([]);
  });

  test.each(files('invalid'))('rejects invalid/%s', (file) => {
    expect(gtErrors(load('invalid', file)).length).toBeGreaterThan(0);
  });

  test('has at least 5 invalid examples', () => {
    expect(files('invalid').length).toBeGreaterThanOrEqual(5);
  });
});

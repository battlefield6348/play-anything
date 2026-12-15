import { expect, test } from 'vitest';
import { check, checkOutput } from '../tools/check-licenses.mjs';

const pkg = (name: string) => ({ name, versions: ['1.0.0'] });

test('allowed licenses pass', () => {
  expect(check({ MIT: [pkg('a')], 'Apache-2.0': [pkg('b')], 'CC0-1.0': [pkg('c')] })).toEqual([]);
});

test('GPL, AGPL and unknown licenses fail', () => {
  const report = { 'GPL-3.0-only': [pkg('g')], 'AGPL-3.0': [pkg('h')], Unknown: [pkg('u')] };
  expect(check(report)).toHaveLength(3);
});

test('conditional licenses need an explicit package entry', () => {
  expect(check({ 'EPL-2.0': [pkg('elkjs')] })).toEqual([]);
  expect(check({ 'EPL-2.0': [pkg('other')] })).toHaveLength(1);
  expect(check({ 'MPL-2.0': [pkg('anything')] })).toHaveLength(1);
});

test('SPDX expressions fail closed', () => {
  expect(check({ '(MIT OR Apache-2.0)': [pkg('dual')] })).toHaveLength(1);
});

test('raw output: an empty dependency list passes', () => {
  expect(checkOutput('{}\n')).toEqual([]);
});

test('raw output: anything that is not a license report throws', () => {
  expect(() => checkOutput('')).toThrow();
  expect(() => checkOutput('{"error":{"code":"ERR_PNPM_LICENSES_NO_LOCKFILE"}}')).toThrow();
  expect(() => checkOutput('[]')).toThrow();
  expect(() => checkOutput('{"MIT":"not-a-list"}')).toThrow();
  expect(() => checkOutput('not json')).toThrow();
});

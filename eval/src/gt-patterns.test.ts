import { expect, test } from 'vitest';
import { ALL, missingPatterns, patternCounts } from './gt-patterns.ts';

const tag = (...names: string[]) => ({ patterns: names.map((pattern) => ({ pattern })) });

test('counts patterns and reports the required ones that are missing', () => {
  const gt = tag('app-create', 'route-register', 'route-register', 'handler-form');
  expect(patternCounts(gt)).toEqual({ 'app-create': 1, 'route-register': 2, 'handler-form': 1 });
  expect(missingPatterns(gt)).toEqual(['router-create', 'router-mount', 'global-middleware']);
});

test('treats ground truth without patterns as covering nothing', () => {
  expect(missingPatterns({})).toHaveLength(5);
  expect(missingPatterns({}, ALL)).toHaveLength(7);
});

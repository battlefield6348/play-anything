import { expect, test } from 'vitest';
import { packageName, run } from './index.js';

test('package entry point loads', () => {
  expect(packageName).toBe('play-anything');
  expect(typeof run).toBe('function');
});

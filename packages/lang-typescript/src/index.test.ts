import { expect, test } from 'vitest';
import { packageName } from './index.js';

test('package entry point loads', () => {
  expect(packageName).toBe('@play-anything/lang-typescript');
});

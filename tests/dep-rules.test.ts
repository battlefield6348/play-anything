import { cruise } from 'dependency-cruiser';
import config from '../.dependency-cruiser.cjs';
import { expect, test } from 'vitest';

const result = await cruise(['tests/dep-fixtures'], {
  ...config.options,
  ruleSet: config,
  validate: true,
});
if (typeof result.output === 'string') throw new Error('unexpected string output');
const violations = result.output.summary.violations.map(
  (v) => `${v.rule.name}: ${v.from} -> ${v.to}`,
);

const expected: Array<[string, string]> = [
  ['model-no-internal-deps', 'model/src/rule1.ts'],
  ['viewer-only-model', 'viewer/src/rule2.ts'],
  ['viewer-only-model', 'viewer/src/rule2-by-name.ts'],
  ['lang-no-cross-deps', 'lang-typescript/src/rule3.ts'],
  ['nothing-depends-on-cli', 'layout/src/rule4.ts'],
  ['fs-only-in-safe-fs', 'layout/src/rule5.ts'],
  ['fs-only-in-safe-fs', 'layout/src/rule5-npm.ts'],
  ['network-only-in-ai', 'model/src/rule6.ts'],
  ['network-only-in-ai', 'layout/src/rule6-npm.ts'],
  ['cli-no-outbound-network', 'cli/src/rule6-cli.ts'],
  ['cli-http-only-in-serve', 'cli/src/rule6-http.ts'],
  ['no-unresolvable', 'model/src/rule-unresolvable.ts'],
];

test.each(expected)('%s is reported for %s', (rule, file) => {
  expect(violations.some((v) => v.startsWith(`${rule}: tests/dep-fixtures/packages/${file}`))).toBe(
    true,
  );
});

// Allowed fixtures (ai network, cli/src/serve http, lang self-import, SafeFs) must add nothing.
test('allowed fixtures and only the deliberate violations are reported', () => {
  expect(violations).toHaveLength(expected.length);
});

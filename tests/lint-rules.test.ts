import { ESLint } from 'eslint';
import { describe, expect, test } from 'vitest';

// ignore: false — fixtures are excluded from `pnpm lint` but must be linted here.
const eslint = new ESLint({ ignore: false });

async function messages(file: string) {
  const [result] = await eslint.lintFiles([file]);
  return result!.messages;
}

describe('security lint rules flag deliberate violations', () => {
  test('direct fs access, static and dynamic', async () => {
    const m = await messages('tests/lint-fixtures/fs-violation.ts');
    expect(m.filter((x) => x.message.includes('SafeFs'))).toHaveLength(3);
  });

  test('child_process, static and dynamic', async () => {
    const m = await messages('tests/lint-fixtures/child-process-violation.ts');
    expect(m.filter((x) => x.message.includes('git.ts'))).toHaveLength(2);
  });

  test('viewer HTML rendering', async () => {
    const m = await messages('tests/lint-fixtures/viewer/inner-html-violation.tsx');
    expect(m.filter((x) => x.message.includes('security rule 5'))).toHaveLength(3);
  });
});

describe('exceptions apply only to their own file', () => {
  const restricted = async (file: string) =>
    JSON.stringify((await eslint.calculateConfigForFile(file)).rules?.['no-restricted-imports']);

  test('SafeFs may import fs but not child_process', async () => {
    const r = await restricted('packages/analyzer-core/src/safe-fs.ts');
    expect(r).not.toContain('"node:fs"');
    expect(r).toContain('"node:child_process"');
  });

  test('git.ts may import child_process but not fs', async () => {
    const r = await restricted('packages/cli/src/git.ts');
    expect(r).toContain('"node:fs"');
    expect(r).not.toContain('"node:child_process"');
  });

  test('other files may import neither', async () => {
    const r = await restricted('packages/cli/src/index.ts');
    expect(r).toContain('"node:fs"');
    expect(r).toContain('"node:child_process"');
  });
});

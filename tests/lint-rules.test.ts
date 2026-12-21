import { ESLint } from 'eslint';
import { describe, expect, test } from 'vitest';

// ignore: false — fixtures are excluded from `pnpm lint` but must be linted here.
const eslint = new ESLint({ ignore: false });

async function count(file: string, text: string) {
  const [result] = await eslint.lintFiles([file]);
  return result!.messages.filter((m) => m.message.includes(text)).length;
}

describe('security lint rules flag deliberate violations', () => {
  test('direct fs access: static, dynamic, vitest loaders and getBuiltinModule', async () => {
    expect(await count('tests/lint-fixtures/fs-violation.ts', 'SafeFs')).toBe(5);
  });

  test('module loaders that bypass import rules', async () => {
    // template-literal import() and vi.importActual(), node:module (createRequire), getBuiltinModule
    expect(await count('tests/lint-fixtures/fs-violation.ts', 'static import')).toBe(4);
    expect(await count('tests/lint-fixtures/child-process-violation.ts', 'static import')).toBe(1);
  });

  test('child_process, static and dynamic', async () => {
    expect(await count('tests/lint-fixtures/child-process-violation.ts', 'git.ts')).toBe(2);
  });

  test('network requests outside ai: every form on its own line', async () => {
    const [result] = await eslint.lintFiles(['tests/lint-fixtures/network-violation.ts']);
    const lines = result!.messages
      .filter((m) => m.message.includes('security rule 6'))
      .map((m) => m.line);
    // fetch, WebSocket, EventSource, XMLHttpRequest, globalThis., navigator.sendBeacon, window., self.
    expect(lines).toEqual([2, 3, 4, 5, 6, 7, 8, 9]);
  });

  test('viewer HTML rendering', async () => {
    const file = 'tests/lint-fixtures/viewer/inner-html-violation.tsx';
    expect(await count(file, 'security rule 5')).toBe(6);
  });
});

describe('exceptions apply only to their own file', () => {
  const rules = async (file: string) => {
    const r = (await eslint.calculateConfigForFile(file))?.rules ?? {};
    return {
      imports: JSON.stringify(r['no-restricted-imports']),
      syntax: JSON.stringify(r['no-restricted-syntax']),
      globals: JSON.stringify(r['no-restricted-globals']),
      properties: JSON.stringify(r['no-restricted-properties']),
    };
  };
  const FS_SYNTAX = 'node:fs';
  const CHILD_SYNTAX = 'child_process';

  const FS_VITEST = 'importMock)$/][arguments.0.value=/^(fs|';
  test('test files may load fs through vitest only', async () => {
    const r = await rules('packages/analyzer-core/src/safe-fs.test.ts');
    expect(r.imports).toContain('"node:fs"');
    expect(r.syntax).toContain(FS_SYNTAX);
    expect(r.syntax).not.toContain(FS_VITEST);
    expect((await rules('packages/analyzer-core/src/safe-fs.ts')).syntax).not.toContain(FS_VITEST);
    expect((await rules('packages/analyzer-core/src/index.ts')).syntax).toContain(FS_VITEST);
  });

  test('SafeFs may load fs but not child_process; loader bans stay', async () => {
    const r = await rules('packages/analyzer-core/src/safe-fs.ts');
    expect(r.imports).not.toContain('"node:fs"');
    expect(r.syntax).not.toContain(FS_SYNTAX);
    expect(r.imports).toContain('"node:child_process"');
    expect(r.syntax).toContain(CHILD_SYNTAX);
    expect(r.syntax).toContain('getBuiltinModule');
  });

  test('git.ts may load child_process but not fs; loader bans stay', async () => {
    const r = await rules('packages/cli/src/git.ts');
    expect(r.imports).toContain('"node:fs"');
    expect(r.syntax).toContain(FS_SYNTAX);
    expect(r.imports).not.toContain('"node:child_process"');
    expect(r.syntax).not.toContain(CHILD_SYNTAX);
    expect(r.syntax).toContain('getBuiltinModule');
  });

  test('only eval GT validation may read files; other bans stay (CR-003)', async () => {
    const r = await rules('eval/src/gt-validate.ts');
    expect(r.imports).not.toContain('"node:fs"');
    expect(r.imports).toContain('"node:child_process"');
    expect(r.syntax).toContain('getBuiltinModule');
    expect(JSON.parse(r.globals)[0]).toBe(2);
    expect(JSON.parse(r.properties)[0]).toBe(2);
    expect((await rules('eval/src/sample-calls.ts')).imports).toContain('"node:fs"');
  });

  test('other files may load neither', async () => {
    const r = await rules('packages/cli/src/index.ts');
    expect(r.imports).toContain('"node:fs"');
    expect(r.imports).toContain('"node:child_process"');
    expect(r.syntax).toContain(FS_SYNTAX);
    expect(r.syntax).toContain(CHILD_SYNTAX);
  });

  test('network rules are off only in ai and viewer', async () => {
    for (const file of ['packages/ai/src/index.ts', 'packages/viewer/src/index.ts']) {
      const r = await rules(file);
      // ESLint keeps the options when a rule is turned off; severity 0 is what matters.
      expect(JSON.parse(r.globals)[0]).toBe(0);
      expect(JSON.parse(r.properties)[0]).toBe(0);
    }
    const r = await rules('packages/layout/src/index.ts');
    expect(JSON.parse(r.globals)[0]).toBe(2);
    expect(JSON.parse(r.properties)[0]).toBe(2);
    expect(r.globals).toContain('"fetch"');
    expect(r.properties).toContain('"sendBeacon"');
  });
});

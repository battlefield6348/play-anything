import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';
import { createSafeFs, discover, SafeFsError, type SafeFs } from '@play-anything/analyzer-core';
import { createRepoProgram } from './program.js';

const fixture = (name: string) =>
  createSafeFs(fileURLToPath(new URL(`../../../fixtures/${name}`, import.meta.url)));

// Records every path TypeScript asks SafeFs for.
function spy(fs: SafeFs) {
  const asked: string[] = [];
  const wrapped: SafeFs = {
    root: fs.root,
    readText: (p) => (asked.push(p), fs.readText(p)),
    readDir: (p) => (asked.push(p), fs.readDir(p)),
    kindOf: (p) => (asked.push(p), fs.kindOf(p)),
  };
  return { fs: wrapped, asked };
}

function build(name: string) {
  const { fs, asked } = spy(fixture(name));
  const result = createRepoProgram(fs, discover(fs).files);
  // Any file that is not TypeScript's own lib keeps its full name if it is outside the repository.
  const files = result.program
    .getSourceFiles()
    .filter((f) => !result.program.isSourceFileDefaultLibrary(f))
    .map((f) => result.relative(f.fileName) ?? f.fileName);
  return { ...result, asked, files };
}

const leaks = (text: string) => text.includes('CANARY-OUTSIDE-REPO');

test('tsconfig extends outside the repository: nothing outside is read', () => {
  const { files, asked, diagnostics, program } = build('malicious/tsconfig-extends');
  expect(files).toEqual(['src/index.ts']);
  expect(asked.filter((p) => p.startsWith('..') || p.startsWith('/'))).toEqual([]);
  // One diagnostic per rejected extends entry.
  expect(diagnostics.filter((d) => d.code === 'tsconfig-error')).toHaveLength(3);
  expect(program.getCompilerOptions().paths).toBeUndefined();
  for (const f of program.getSourceFiles())
    expect(leaks(f.text) && !f.fileName.includes('/lib.')).toBe(false);
});

test('tsconfig paths and include outside the repository: nothing outside is read', () => {
  const { files, asked, diagnostics } = build('malicious/tsconfig-paths');
  expect(files).toEqual(['src/index.ts']);
  // One for the `paths` target, one for the `include` entry.
  expect(diagnostics.filter((d) => d.code === 'tsconfig-outside')).toHaveLength(2);
  expect(asked.some((p) => p.startsWith('..') || p.startsWith('/') || p.includes('_outside'))).toBe(
    false,
  );
});

test('plugins and type packages are switched off', () => {
  const { program } = build('malicious/lifecycle-scripts');
  const options = program.getCompilerOptions();
  expect(options.plugins).toEqual([]);
  expect(options.types).toEqual([]);
  expect(options.noEmit).toBe(true);
  expect(options.strict).toBe(true);
});

test('a repository without tsconfig is analyzed with defaults and a diagnostic', () => {
  const { files, diagnostics, program } = build('discover');
  expect(files).toContain('src/index.ts');
  expect(diagnostics.map((d) => d.code)).toEqual(['tsconfig-missing']);
  expect(program.getTypeChecker()).toBeDefined();
});

test('type checking works on a normal fixture, with lib types', () => {
  const { program, diagnostics } = build('express-basic');
  expect(diagnostics).toEqual([]);
  const file = program.getSourceFiles().find((f) => f.fileName.endsWith('src/data/store.ts'))!;
  expect(file).toBeDefined();
  // Array methods resolve, so lib.*.d.ts was loaded.
  expect(program.getSourceFiles().some((f) => f.fileName.includes('/lib.es'))).toBe(true);
});

test('an import by absolute path does not reach the real file system', () => {
  const canary = fileURLToPath(
    new URL('../../../fixtures/malicious/_outside/canary.ts', import.meta.url),
  );
  const files: Record<string, string> = {
    'a.ts': `import { outsideCanary } from '${canary}';\nexport const b = outsideCanary;\n`,
    'tsconfig.json': JSON.stringify({ compilerOptions: { paths: { '*': [`${canary}`] } } }),
  };
  const memory: SafeFs = {
    root: '/memory',
    readText: (p) => {
      const text = files[p];
      if (text === undefined) throw new SafeFsError('not-found', p);
      return text;
    },
    readDir: () => [],
    kindOf: (p) => (p in files ? 'file' : undefined),
  };
  const result = createRepoProgram(memory, ['a.ts']);
  const names = result.program
    .getSourceFiles()
    .filter((f) => !result.program.isSourceFileDefaultLibrary(f))
    .map((f) => f.fileName);
  expect(names).toEqual(['/__repo__/a.ts']);
});

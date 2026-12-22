import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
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

// Every file must come through SafeFs, including TypeScript's lib: ts.sys is never used.
const SYS = [
  'readFile',
  'fileExists',
  'directoryExists',
  'realpath',
  'getDirectories',
  'readDirectory',
] as const;
let spies: [string, ReturnType<typeof vi.fn>][] = [];
beforeEach(() => {
  spies = SYS.filter((m) => m in ts.sys).map((m) => [
    m,
    vi.spyOn(ts.sys, m) as ReturnType<typeof vi.fn>,
  ]);
});
afterEach(() => {
  for (const [method, spy] of spies) expect(spy, method).not.toHaveBeenCalled();
  vi.restoreAllMocks();
});

const leaks = (text: string) => text.includes('CANARY-OUTSIDE-REPO');

test('tsconfig extends outside the repository: nothing outside is read', () => {
  const { files, asked, diagnostics, program } = build('malicious/tsconfig-extends');
  expect(files).toEqual(['src/index.ts']);
  expect(asked.filter((p) => p.startsWith('..') || p.startsWith('/'))).toEqual([]);
  // One diagnostic per rejected extends entry, and no confusing follow-up error from TypeScript.
  expect(diagnostics.map((d) => d.code)).toEqual([
    'tsconfig-outside',
    'tsconfig-outside',
    'tsconfig-outside',
  ]);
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
  expect(options.typeRoots).toEqual([]);
  expect(options.allowJs).toBe(true);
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
  const memoryFs: SafeFs = {
    root: '/memory',
    readText: (p) => {
      const text = files[p];
      if (text === undefined) throw new SafeFsError('not-found', p);
      return text;
    },
    readDir: () => [],
    kindOf: (p) => (p in files ? 'file' : undefined),
  };
  const result = createRepoProgram(memoryFs, ['a.ts']);
  const names = result.program
    .getSourceFiles()
    .filter((f) => !result.program.isSourceFileDefaultLibrary(f))
    .map((f) => f.fileName);
  expect(names).toEqual(['/__repo__/a.ts']);
});

function memory(files: Record<string, string>, limit = 1000): SafeFs {
  return {
    root: '/memory',
    readText: (p) => {
      const text = files[p];
      if (text === undefined) throw new SafeFsError('not-found', p);
      if (text.length > limit) throw new SafeFsError('too-large', p);
      return text;
    },
    readDir: () => [],
    kindOf: (p) =>
      p in files
        ? 'file'
        : Object.keys(files).some((f) => f.startsWith(`${p}/`))
          ? 'directory'
          : undefined,
  };
}

const programFiles = (result: ReturnType<typeof createRepoProgram>) =>
  result.program
    .getSourceFiles()
    .filter((f) => !result.program.isSourceFileDefaultLibrary(f))
    .map((f) => result.relative(f.fileName) ?? f.fileName);

test('only lib.*.d.ts is read from the TypeScript package', () => {
  const libDir = ts.getDefaultLibFilePath({}).replace(/\/[^/]*$/, '');
  const result = createRepoProgram(
    memory({
      // _tsserver.js is small enough for the lib size limit, so only the lib.*.d.ts name rule stops it.
      'a.ts': `/// <reference path="${libDir}/typescript.js" />\n/// <reference path="${libDir}/_tsserver.js" />\nexport const a = 1;\n`,
    }),
    ['a.ts'],
  );
  expect(programFiles(result)).toEqual(['a.ts']);
  expect(() => result.program.getSemanticDiagnostics()).not.toThrow();
});

test('imports cannot pull in files Discover left out; refused files get a diagnostic', () => {
  const result = createRepoProgram(
    memory({
      'a.ts': "import { b } from './dist/b';\nexport const a = b;\n",
      'dist/b.ts': 'export const b = 1;\n',
      'big.ts': `export const big = '${'x'.repeat(2000)}';\n`,
    }),
    ['a.ts', 'big.ts'],
  );
  expect(programFiles(result)).toEqual(['a.ts']);
  expect(result.diagnostics.map((d) => [d.code, d.location?.file])).toEqual([
    ['tsconfig-missing', undefined],
    ['file-too-large', 'big.ts'],
  ]);
});

test('output and trace paths are dropped from the options', () => {
  const result = createRepoProgram(
    memory({
      'a.ts': 'export {};\n',
      'tsconfig.json': JSON.stringify({
        compilerOptions: {
          outDir: '/tmp/x',
          rootDirs: ['/etc'],
          generateTrace: '/tmp/t',
          baseUrl: '/etc',
        },
      }),
    }),
    ['a.ts'],
  );
  const options = result.program.getCompilerOptions();
  expect(options.rootDirs).toEqual([]);
  for (const key of ['outDir', 'generateTrace', 'rootDir', 'tsBuildInfoFile'])
    expect(options[key], key).toBeUndefined();
  // baseUrl and the rootDirs entry are reported as outside.
  expect(result.diagnostics.filter((d) => d.code === 'tsconfig-outside')).toHaveLength(2);
});

test('extends a package config inside the repository', () => {
  const result = createRepoProgram(
    memory({
      'a.ts': 'export {};\n',
      'tsconfig.json': JSON.stringify({ extends: 'base/tsconfig.json' }),
      'node_modules/base/tsconfig.json': JSON.stringify({ compilerOptions: { strict: true } }),
    }),
    ['a.ts'],
  );
  expect(result.program.getCompilerOptions().strict).toBe(true);
  expect(result.diagnostics).toEqual([]);
});

test('the largest lib file loads, so DOM types resolve', () => {
  const result = createRepoProgram(
    memory({
      'a.ts': 'export const t: string = document.title;\n',
      'tsconfig.json': JSON.stringify({ compilerOptions: { lib: ['dom', 'es2023'] } }),
    }),
    ['a.ts'],
  );
  expect(result.diagnostics).toEqual([]);
  expect(result.program.getSemanticDiagnostics()).toEqual([]);
});

test('a deep but realistic file is kept; past the limit it is left out with a diagnostic', () => {
  const chain = (n: number) => `export const x = 1${'\n+ 1'.repeat(n)};\n`;
  const files: Record<string, string> = { 'ok.ts': chain(400), 'deep.ts': chain(600) };
  const fs: SafeFs = {
    root: '/',
    readText: (p) => files[p]!,
    readDir: () => [],
    kindOf: (p) => (p in files ? 'file' : undefined),
  };
  const { program, relative, diagnostics } = createRepoProgram(fs, Object.keys(files));
  const names = program.getSourceFiles().map((f) => relative(f.fileName));
  expect(names).toContain('ok.ts');
  expect(names).not.toContain('deep.ts');
  expect(
    diagnostics.filter((d) => d.code === 'file-too-deep').map((d) => d.location?.file),
  ).toEqual(['deep.ts']);
});

import { expect, test } from 'vitest';
import ts from 'typescript';
import { deepNesting, generatedFiles, hugeLine } from './malicious-inputs.ts';

const syntaxErrors = (code: string) =>
  ts.transpileModule(code, { reportDiagnostics: true }).diagnostics ?? [];

test('the huge file is one line of at least 10 MB', () => {
  const line = hugeLine();
  expect(line.length).toBeGreaterThanOrEqual(10 * 1024 * 1024);
  expect(line).not.toContain('\n');
});

test('the nested expression is 10,000 levels deep', () => {
  expect(deepNesting().match(/\(/g)).toHaveLength(10_000);
  expect(deepNesting().match(/\)/g)).toHaveLength(10_000);
});

test('small versions of both are valid TypeScript, so only size makes them hostile', () => {
  expect(syntaxErrors(hugeLine(100))).toEqual([]);
  expect(syntaxErrors(deepNesting(10))).toEqual([]);
});

test('one generated file has HTML with script in its name', () => {
  expect(generatedFiles.filter((f) => f.path.includes('onerror='))).toHaveLength(1);
});

import { expect, test } from 'vitest';
import { callSites, drawSample, readCorpus } from './sample.ts';

test('reads only analyzed files of the pinned commit', () => {
  const line = (path: string, n: number, text: string) => `c1:${path}\0${n}\0${text}\n`;
  const stream =
    line('src/a.ts', 1, 'f(') +
    line('src/a.ts', 2, ');') +
    line('src/a.test.ts', 1, 'g();') +
    line('src/ui/b.ts', 1, 'g();') +
    line('src/readme.md', 1, 'g()');
  const corpus = { commit: 'c1', scope: 'src', exclude: ['src/ui'] };
  expect([...readCorpus(stream, corpus)]).toEqual([['src/a.ts', 'f(\n);']]);
  expect(() => readCorpus(stream, { ...corpus, commit: 'c2' })).toThrow('Not from commit c2');
});

test('finds every call at its called name, but no literal imports', () => {
  const text = [
    "const x = require('x');",
    "import('y');",
    'require(name);',
    'a.b\n  .c(new D());',
    'o[key]();',
    '(p as any).q!();',
  ].join('\n');
  expect(callSites('a.ts', text)).toEqual([
    { file: 'a.ts', line: 3, col: 1, callee: 'require' },
    { file: 'a.ts', line: 5, col: 4, callee: 'c' },
    { file: 'a.ts', line: 5, col: 10, callee: 'D' },
    { file: 'a.ts', line: 6, col: 3, callee: 'key' },
    { file: 'a.ts', line: 7, col: 12, callee: 'q' },
  ]);
});

test('the sample depends on the seed, not on input order', () => {
  const sites = callSites('a.ts', 'f();\n'.repeat(50));
  const sample = drawSample(sites, 's', 10);
  expect(new Set(sample.map((s) => s.line)).size).toBe(10);
  expect(drawSample(sites.toReversed(), 's', 10)).toEqual(sample);
  expect(drawSample(sites, 't', 10)).not.toEqual(sample);
});

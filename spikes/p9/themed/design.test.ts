import { expect, it } from 'vitest';
import { designErrors, forbidden, themedPage, withSnippets, type Design } from './design.ts';

const source = 'a\nconst balance = actual - quantity;\nc';
const read = (file: string) => (file === 'stock.ts' ? source : undefined);
const design = (quote = 'actual - quantity', file = 'stock.ts'): Design => ({
  title: '倉庫</title><script>',
  domain: 'd',
  request: null,
  pitch: '</script><script>alert(1)</script>',
  genre: 'g',
  alternatives: [
    { title: 'a', pitch: 'b' },
    { title: 'c', pitch: 'd' },
  ],
  mechanics: ['1', '2', '3', '4'].map((name) => ({
    name,
    rule: 'r',
    because: 'b',
    code: [{ file, line: 2, quote }],
  })),
});

it('accepts a design whose quotes are in the source', () => {
  expect(designErrors(design(), read)).toEqual([]);
  expect(withSnippets(design(), read).mechanics[0]!.code[0]!.lines).toEqual(source.split('\n'));
});

it('rejects invented code, unknown files and incomplete designs', () => {
  expect(designErrors(design('checkStock()'), read)).toHaveLength(4);
  expect(designErrors(design('a', '../../etc/passwd'), read)).toHaveLength(4);
  expect(designErrors({ ...design(), mechanics: [], alternatives: [] }, read)).toHaveLength(2);
  expect(designErrors([null], read).length).toBeGreaterThan(0);
});

it('keeps repository text inside its script and finds calls that reach out', () => {
  const html = themedPage(withSnippets(design(), read), '</style>', 'let s = "</script>";');
  expect(html.match(/<\/script>/g)).toHaveLength(2);
  expect(html.match(/<\/style>/g)).toHaveLength(1);
  expect(html.match(/<\/title>/g)).toHaveLength(1);
  expect(forbidden('el.innerHTML = 1; fetch("x"); el.textContent = 2')).toEqual([
    'innerHTML',
    'fetch',
  ]);
});

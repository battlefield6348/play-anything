import { expect, test } from 'vitest';
import type { Edge, Graph, Node } from '@play-anything/model';
import { indexGraph, label, toElements } from './graphIndex.js';

const loc = { file: 'a.ts', startLine: 1, startCol: 1, endLine: 1, endCol: 2 };
const evidence = [{ type: 'syntax' as const, location: loc, analyzer: 'ts' }];
const file = (id: string, name: string): Node => ({
  id,
  name,
  kind: 'file',
  confidence: 'confirmed',
  evidence,
});
const sym = (
  id: string,
  name: string,
  symbolKind: 'function' | 'class' | 'method' = 'function',
): Node => ({
  id,
  name,
  kind: 'symbol',
  symbolKind,
  confidence: 'confirmed',
  evidence,
});
const edge = (
  kind: Edge['kind'],
  from: string,
  to: string,
  confidence: Edge['confidence'] = 'confirmed',
): Edge => ({
  id: `${kind}:${from}>${to}`,
  kind,
  from,
  to,
  confidence,
  evidence,
});
const graph = (nodes: Node[], edges: Edge[]) => ({ nodes, edges }) as unknown as Graph;

test('nests by contains, sorts files first then by name, and splits other edges by direction', () => {
  const g = graph(
    [
      sym('s:b', 'b'),
      file('f:z', 'z.ts'),
      sym('s:C', 'C', 'class'),
      sym('s:m', 'm', 'method'),
      file('f:a', 'a.ts'),
    ],
    [
      edge('contains', 'f:a', 's:C'),
      edge('contains', 's:C', 's:m'),
      edge('contains', 'f:a', 's:b'),
      edge('calls', 's:m', 's:b'),
      edge('imports', 'f:z', 'f:a', 'inferred'),
    ],
  );
  const index = indexGraph(g);
  expect(index.roots).toEqual(['f:a', 'f:z']);
  expect(index.children.get('f:a')).toEqual(['s:b', 's:C']);
  expect(index.parent.get('s:m')).toBe('s:C');
  expect(index.out.get('s:m')?.map((e) => e.to)).toEqual(['s:b']);
  expect(index.in.get('s:b')?.map((e) => e.from)).toEqual(['s:m']);
  expect(toElements(g, index)).toContainEqual({
    group: 'edges',
    data: { id: 'imports:f:z>f:a', source: 'f:z', target: 'f:a' },
    classes: 'imports inferred',
  });
  expect(toElements(g, index).filter((e) => e.group === 'edges')).toHaveLength(2); // no contains
  expect(label(index.byId.get('f:a')!)).toBe('a.ts'); // ids here have no file: prefix
  expect(label({ ...file('file:src/x/index.ts', 'index.ts') })).toBe('src/x/index.ts');
});

test('ignores a second parent, a contains loop and edges to unknown nodes', () => {
  const g = graph(
    [file('f:a', 'a'), file('f:b', 'b'), sym('s:x', 'x')],
    [
      edge('contains', 'f:a', 's:x'),
      edge('contains', 'f:b', 's:x'),
      edge('contains', 'f:a', 'f:b'),
      edge('contains', 'f:b', 'f:a'),
      edge('contains', 's:x', 's:x'),
      edge('calls', 's:x', 'missing'),
    ],
  );
  const index = indexGraph(g);
  expect(index.parent).toEqual(
    new Map([
      ['s:x', 'f:a'],
      ['f:b', 'f:a'],
    ]),
  );
  expect(index.roots).toEqual(['f:a']);
  expect(index.out.size).toBe(0);
});

test('a repeated id is drawn and listed once (Cytoscape throws on a duplicate)', () => {
  const g = graph(
    [file('f:a', 'first'), file('f:a', 'second'), sym('s:x', 'x')],
    [
      edge('calls', 's:x', 'f:a'),
      { ...edge('calls', 's:x', 'f:a') },
      { ...edge('imports', 's:x', 'f:a'), id: 's:x' },
    ],
  );
  const index = indexGraph(g);
  expect(index.roots).toEqual(['f:a', 's:x']);
  expect(index.byId.get('f:a')?.name).toBe('first');
  const ids = toElements(g, index).map((e) => e.data.id);
  expect(ids).toEqual([...new Set(ids)]);
  expect(ids).toHaveLength(3);
});

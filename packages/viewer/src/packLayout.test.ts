import { expect, test } from 'vitest';
import type { Graph } from '@play-anything/model';
import { indexGraph } from './graphIndex.js';
import { packLayout } from './packLayout.js';

test('places every node without children, the same way each time, with no two on top of each other', () => {
  const nodes = [{ id: 'empty', name: 'empty.ts', kind: 'file' }];
  const edges = [];
  for (let f = 0; f < 30; f++) {
    nodes.push({ id: `f${f}`, name: `src/${f}.ts`, kind: 'file' });
    for (let s = 0; s < (f % 7) + 1; s++) {
      const id = `f${f}s${s}`;
      nodes.push({ id, name: 'x'.repeat((f * s) % 40), kind: 'symbol' });
      edges.push({ id: `c${id}`, kind: 'contains', from: `f${f}`, to: id });
    }
  }
  const index = indexGraph({ nodes, edges } as unknown as Graph);
  const at = packLayout(index);
  expect([...at.keys()].sort()).toEqual(
    nodes
      .map((n) => n.id)
      .filter((id) => !index.children.has(id))
      .sort(),
  );
  expect(packLayout(index)).toEqual(at);
  const all = [...at.values()];
  for (const [i, a] of all.entries())
    for (const b of all.slice(i + 1))
      expect(Math.abs(a.x - b.x) >= 40 || Math.abs(a.y - b.y) >= 48).toBe(true);
});

test('leaves room for Chinese labels, and a name that is not text does not break the map', () => {
  const name = '使用者帳號管理服務模組訂單處理功能';
  const nodes: object[] = [
    { id: 'f', name: 'f.ts', kind: 'file' },
    { id: 'bad', name: 5, kind: 'symbol' },
  ];
  const edges = [{ id: 'c', kind: 'contains', from: 'f', to: 'bad' }];
  for (let i = 0; i < 12; i++) nodes.push({ id: `n${i}`, name, kind: 'symbol' });
  const at = packLayout(indexGraph({ nodes, edges } as unknown as Graph));
  expect([...at.values()].every((p) => Number.isFinite(p.x) && Number.isFinite(p.y))).toBe(true);
  const all = [...at].filter(([id]) => id !== 'bad').map(([, p]) => p);
  for (const [i, a] of all.entries())
    for (const b of all.slice(i + 1))
      // 10 px font: a Chinese character is 10 px wide
      expect(Math.abs(a.x - b.x) >= name.length * 10 || Math.abs(a.y - b.y) >= 48).toBe(true);
});

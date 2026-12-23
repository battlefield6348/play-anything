import type { Edge, Graph, Node } from '@play-anything/model';
import { expect, it } from 'vitest';
import { page } from './page.ts';
import { buildWorld, findPath, routeTitle, solidTiles, tileOf } from './world.ts';

const at = (file: string, startLine: number, startCol = 1) => ({
  file,
  startLine,
  startCol,
  endLine: startLine,
  endCol: 99,
});
const symbol = (file: string, name: string, line: number, col = 1): Node => ({
  id: `sym:${file}#${name}`,
  kind: 'symbol',
  symbolKind: 'function',
  name,
  location: at(file, line, col),
  confidence: 'confirmed',
  evidence: [{ type: 'syntax', location: at(file, line, col), analyzer: 't' }],
});
const call = (from: string, to: string, line: number): Edge => ({
  id: `edge:${from}>${to}`,
  kind: 'calls',
  from: `sym:${from}`,
  to: `sym:${to}`,
  confidence: 'confirmed',
  evidence: [{ type: 'semantic', location: at(from.split('#')[0]!, line), analyzer: 't' }],
});
const ROUTE = `router.post('/users', auth, async (req, res) => {`;
const graph: Graph = {
  schemaVersion: '0.1.0',
  repository: { name: 'demo', dirty: false, root: '.' },
  analysis: {
    tool: 'play-anything',
    toolVersion: '0',
    startedAt: '2026-01-01T00:00:00Z',
    analyzers: [{ id: 't', version: '0' }],
    config: { include: [], exclude: [] },
  },
  nodes: [
    symbol('src/a.ts', '<anonymous>@1', 1, ROUTE.indexOf('async') + 1),
    symbol('src/b.ts', 'create', 1),
    symbol('src/b.ts', 'check', 20),
    symbol('src/lib/c.ts', 'token', 1),
    symbol('src/lib/c.ts', 'fail', 9),
    symbol('src/a.test.ts', 'helper', 1),
    ...Array.from({ length: 30 }, (_, i) => symbol(`src/many/f${i % 4}.ts`, `f${i}`, i + 1)),
  ],
  edges: [
    call('src/b.ts#create', 'src/lib/c.ts#token', 9),
    call('src/b.ts#create', 'src/b.ts#check', 5),
    call('src/b.ts#check', 'src/lib/c.ts#fail', 21),
    call('src/a.ts#<anonymous>@1', 'src/b.ts#create', 2),
    call('src/a.test.ts#helper', 'src/a.ts#<anonymous>@1', 3),
  ],
  flows: [],
  diagnostics: [],
};
const world = buildWorld(graph, { 'src/a.ts': ROUTE });

it('follows calls depth first in call-site order and ignores tests', () => {
  expect(world.quests).toHaveLength(1);
  expect(world.quests[0]!.title).toBe('POST /users');
  expect(world.quests[0]!.steps.map((s) => [s.npc.split('#')[1], s.line])).toEqual([
    ['<anonymous>@1', undefined],
    ['create', 2],
    ['check', 5],
    ['fail', 21],
    ['token', 9],
  ]);
  expect(world.rooms.some((r) => r.file.includes('test'))).toBe(false);
});

it('lets the player walk to every character', () => {
  const solid = solidTiles(world);
  const start = tileOf(world, world.w / 2, 2);
  for (const n of world.npcs)
    expect(findPath(world, solid, start, tileOf(world, n.x, n.y)), n.id).not.toEqual([]);
});

it('keeps long quests when there are too many', () => {
  const names = Array.from({ length: 50 }, (_, i) => `r${i}`);
  const many = buildWorld(
    {
      ...graph,
      nodes: [...graph.nodes, ...names.map((n, i) => symbol('src/r.ts', n, i + 1))],
      edges: [...graph.edges, ...names.map((n) => call(`src/r.ts#${n}`, 'src/lib/c.ts#fail', 1))],
    },
    {},
  );
  expect(many.quests).toHaveLength(20);
  expect(many.quests.at(-1)!.steps).toHaveLength(5);
});

it('reads a route only from the call the handler is in', () => {
  const title = (before: string) => {
    const lines = `${before}() => {`.split('\n');
    return routeTitle(lines.join('\n'), lines.length, lines.at(-1)!.indexOf('() => {') + 1);
  };
  expect(title(`app.get('/a', b);\nconst f = `)).toBeUndefined();
  expect(title(`app.get('/a', b)\nlist.forEach(`)).toBeUndefined();
  expect(title(`cache.get('user', `)).toBeUndefined();
  expect(title(`app.get(\n  '/a',\n  can('read'),\n  wrap(`)).toBe('GET /a');
});

it('knows every function a line calls, also when an earlier line called it first', () => {
  const twice = call('src/b.ts#create', 'src/b.ts#check', 5);
  twice.evidence.push({ type: 'semantic', location: at('src/b.ts', 9), analyzer: 't' });
  const { npcs } = buildWorld(
    { ...graph, edges: [twice, call('src/b.ts#create', 'src/lib/c.ts#token', 9)] },
    {},
  );
  const calls = npcs.find((n) => n.label === 'create')!.calls;
  expect(calls.filter((c) => c.lines.includes(9)).map((c) => c.to.split('#')[1])).toEqual([
    'check',
    'token',
  ]);
});

it('keeps repository text inside its script element', () => {
  const html = page({ text: '</script><script>alert(1)</script><!--' }, 'run()');
  expect(html.match(/<script/g)).toHaveLength(2);
  expect(html).not.toContain('<!--');
});

import { afterEach, expect, test, vi } from 'vitest';
import { SCHEMA_VERSION } from '@play-anything/model';
import { checkGraph, loadGraph } from './load.js';

const graph = (schemaVersion: unknown = SCHEMA_VERSION) => ({
  schemaVersion,
  repository: { name: 'r', dirty: false, root: '.' },
  analysis: { startedAt: '2026-12-21T00:00:00Z' },
  nodes: [],
  edges: [],
  flows: [],
  diagnostics: [],
});
const [major = '0', minor = '0'] = SCHEMA_VERSION.split('.');

afterEach(() => vi.unstubAllGlobals());

test('accepts the same major version, newer minors included', () => {
  expect(checkGraph(graph()).kind).toBe('ok');
  expect(checkGraph(graph(`${major}.${Number(minor) + 1}.0`)).kind).toBe('ok');
  expect(checkGraph(graph(`${major}.${minor}.1-rc.1+build.5`)).kind).toBe('ok');
});

test('refuses another major version and says which', () => {
  expect(checkGraph(graph(`${Number(major) + 1}.0.0`))).toEqual({
    kind: 'incompatible',
    found: `${Number(major) + 1}.0.0`,
    expected: SCHEMA_VERSION,
  });
  expect(checkGraph(graph(`${Number(major) + 1}.0.0-rc.1`)).kind).toBe('incompatible');
});

test('reports a file that is not a graph', () => {
  for (const value of [
    null,
    [],
    'x',
    graph(1),
    graph('v1'),
    { ...graph(), nodes: {} },
    { ...graph(), repository: undefined },
    { ...graph(), repository: null },
    { ...graph(), repository: { name: { x: 1 } } },
    { ...graph(), repository: { name: 'r', commit: 1 } },
    { ...graph(), analysis: null },
    { ...graph(), diagnostics: [null] },
  ])
    expect(checkGraph(value).kind, JSON.stringify(value)).toBe('error');
});

test('loadGraph turns network, HTTP and JSON failures into messages', async () => {
  vi.stubGlobal('fetch', () => Promise.reject(new TypeError('offline')));
  expect(await loadGraph()).toEqual({ kind: 'error', message: 'Could not load graph.json' });
  vi.stubGlobal('fetch', () => Promise.resolve(new Response('nope', { status: 404 })));
  expect(await loadGraph()).toEqual({
    kind: 'error',
    message: 'Could not load graph.json (HTTP 404)',
  });
  vi.stubGlobal('fetch', () => Promise.resolve(new Response('{')));
  expect(await loadGraph()).toEqual({ kind: 'error', message: 'graph.json is not valid JSON' });
  vi.stubGlobal('fetch', () => Promise.resolve(new Response(JSON.stringify(graph()))));
  expect((await loadGraph()).kind).toBe('ok');
});

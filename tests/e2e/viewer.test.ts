// T-P5-02 E2E: the built Viewer (packages/viewer/dist/app; run `pnpm build` first) opens the graph
// `play-anything analyze` writes for each fixture, and refuses another schema major. Files are
// served by Playwright's page.route, so no server runs. It tests whatever `pnpm build` last made, and
// the CLI it imports loads the other packages from their built dist.
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Browser, type Page } from 'playwright';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { run } from '../../packages/cli/src/run.ts';
import type { Graph } from '../../packages/model/src/graph.ts';

const root = fileURLToPath(new URL('../../', import.meta.url));
const app = join(root, 'packages/viewer/dist/app');
const FIXTURES = ['express-basic', 'express-layered', 'express-hard'];

interface RealFs {
  mkdtempSync(prefix: string): string;
  readFileSync(path: string, encoding: 'utf8'): string;
  existsSync(path: string): boolean;
  rmSync(path: string, options: { recursive: boolean; force: boolean }): void;
}
let real: RealFs;
let dir: string;
let browser: Browser;
const graphs = new Map<string, string>();

beforeAll(async () => {
  real = await vi.importActual<RealFs>('node:fs');
  if (!real.existsSync(join(app, 'index.html')))
    throw new Error('Build the Viewer first: pnpm build');
  dir = real.mkdtempSync(join(tmpdir(), 'viewer-e2e-'));
  const quiet = {
    stdout: () => {},
    stderr: () => {},
    env: { XDG_CONFIG_HOME: join(dir, 'config') },
    cwd: dir,
  };
  for (const name of FIXTURES) {
    const out = join(dir, `${name}.json`);
    expect(await run(['analyze', join(root, 'fixtures', name), '--out', out], quiet)).toBe(0);
    graphs.set(name, real.readFileSync(out, 'utf8'));
  }
  browser = await chromium.launch();
}, 120_000);
afterAll(async () => {
  await browser?.close();
  if (dir) real.rmSync(dir, { recursive: true, force: true });
});

async function open(graphJson: string): Promise<{ page: Page; errors: string[] }> {
  const page = await browser.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  // Same origin only (security rule 6): any other request is aborted and fails the test.
  page.on('request', (r) => {
    if (!r.url().startsWith('http://viewer.test/')) errors.push(`request to ${r.url()}`);
  });
  await page.route('**', (route) => route.abort());
  await page.route('http://viewer.test/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/graph.json')
      return route.fulfill({ body: graphJson, contentType: 'application/json' });
    const file = path === '/' ? 'index.html' : path.slice(1);
    if (!/^(index\.html|assets\/[\w.-]+)$/.test(file)) return route.fulfill({ status: 404 });
    return route.fulfill({ path: join(app, file) });
  });
  await page.goto('http://viewer.test/');
  return { page, errors };
}

test.each(FIXTURES)('opens the graph of %s without errors', async (name) => {
  const graph = JSON.parse(graphs.get(name)!) as { nodes: unknown[]; edges: unknown[] };
  const { page, errors } = await open(graphs.get(name)!);
  await expect.poll(() => page.getByTestId('nodes').textContent()).toBe(String(graph.nodes.length));
  expect(await page.getByTestId('edges').textContent()).toBe(String(graph.edges.length));
  expect(await page.getByRole('heading', { level: 1 }).textContent()).toBe(name);
  expect(errors).toEqual([]);
  await page.close();
});

test('a graph from another schema major shows the re-analyze message', async () => {
  const graph = JSON.parse(graphs.get('express-basic')!) as { schemaVersion: string };
  const major = Number(graph.schemaVersion.split('.')[0]) + 1;
  const { page } = await open(JSON.stringify({ ...graph, schemaVersion: `${major}.0.0` }));
  const alert = page.getByRole('alert');
  await expect.poll(() => alert.textContent()).toContain('different version');
  expect(await alert.textContent()).toContain('play-anything analyze');
  expect(await page.getByTestId('nodes').count()).toBe(0);
  await page.close();
});

test('a damaged graph.json shows an error instead of a blank page', async () => {
  const { page } = await open('{');
  await expect.poll(() => page.getByRole('alert').textContent()).toContain('not valid JSON');
  await page.close();
});

test('a graph over the cose limit is laid out as a grid without errors', async () => {
  // 2 × 1100 generated nodes (files, each containing one function) on top of a fixture graph.
  const graph = JSON.parse(graphs.get('express-basic')!) as Graph;
  const evidence = graph.nodes[0]!.evidence;
  for (let i = 0; i < 1100; i++) {
    const file = `file:gen/f${i}.ts`;
    const fn = `sym:gen/f${i}.ts#f`;
    graph.nodes.push(
      { id: file, name: `f${i}.ts`, kind: 'file', confidence: 'confirmed', evidence },
      {
        id: fn,
        name: 'f',
        kind: 'symbol',
        symbolKind: 'function',
        confidence: 'confirmed',
        evidence,
      },
    );
    graph.edges.push({
      id: `contains:${file}>${fn}`,
      kind: 'contains',
      from: file,
      to: fn,
      confidence: 'confirmed',
      evidence,
    });
  }
  const { page, errors } = await open(JSON.stringify(graph));
  await expect
    .poll(() => page.getByTestId('nodes').textContent(), { timeout: 30_000 })
    .toBe(String(graph.nodes.length));
  await page.getByTestId('graph').locator('canvas').first().waitFor();
  expect(await page.locator('.outline button').count()).toBe(graph.nodes.length);
  expect(errors).toEqual([]);
  await page.close();
}, 60_000);

test('a graph malformed below the top level shows an error instead of a blank page', async () => {
  const graph = JSON.parse(graphs.get('express-basic')!) as {
    nodes: { kind: string; name: unknown }[];
  };
  graph.nodes.find((n) => n.kind === 'symbol')!.name = { not: 'a string' };
  const { page } = await open(JSON.stringify(graph));
  await expect
    .poll(() => page.getByRole('alert').textContent())
    .toContain('Cannot show this graph');
  await page.close();
});

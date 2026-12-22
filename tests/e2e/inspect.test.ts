// T-P5-05 / T-P5-13 E2E through `serve` (run `pnpm build` first): select 20 sampled nodes and
// check the Inspect panel against the IR: name, every evidence location, and the source lines.
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Browser, type Page } from 'playwright';
import { afterAll, afterEach, beforeAll, expect, test, vi } from 'vitest';
import type { Graph } from '../../packages/model/src/graph.ts';
import { run } from '../../packages/cli/src/run.ts';
import type { Server } from '../../packages/cli/src/serve/server.ts';

const root = fileURLToPath(new URL('../../', import.meta.url));

interface RealFs {
  mkdtempSync(prefix: string): string;
  readFileSync(path: string, encoding: 'utf8'): string;
  cpSync(from: string, to: string, options: { recursive: boolean }): void;
  rmSync(path: string, options: { recursive: boolean; force: boolean }): void;
}
let real: RealFs;
let dir: string;
let repo: string;
let browser: Browser;
let server: Server | undefined;
let page: Page;
let graph: Graph;
const errors: string[] = [];

// Cytoscape keeps its instance on the container (`_cyreg`, private: cytoscape is pinned to 3.35.1).
interface CyLike {
  nodes(): { length: number };
  edges(): { length: number };
  animated(): boolean;
  $(selector: string): { length: number };
  zoom(level: number): void;
  center(eles: unknown): void;
  getElementById(id: string): {
    renderedBoundingBox(o: object): { x1: number; x2: number; y1: number; y2: number };
  };
}
const cyState = () =>
  page.getByTestId('graph').evaluate((el) => {
    const c = (el as unknown as { _cyreg: { cy: CyLike } })._cyreg.cy;
    return {
      nodes: c.nodes().length,
      edges: c.edges().length,
      settled: !c.animated() && c.$(':selected').length === 1,
    };
  });

beforeAll(async () => {
  real = await vi.importActual<RealFs>('node:fs');
  dir = real.mkdtempSync(join(tmpdir(), 'inspect-e2e-'));
  repo = join(dir, 'express-layered');
  real.cpSync(join(root, 'fixtures/express-layered'), repo, { recursive: true });
  const io = {
    stdout: () => {},
    stderr: () => {},
    env: { XDG_CONFIG_HOME: join(dir, 'config') },
    cwd: repo,
    onServer: (s: Server) => (server = s),
  };
  expect(await run(['analyze'], io)).toBe(0);
  expect(await run(['serve'], io)).toBe(0);
  graph = JSON.parse(real.readFileSync(join(repo, '.play-anything/graph.json'), 'utf8')) as Graph;
  browser = await chromium.launch();
  page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(server!.url);
  await page.getByTestId('graph').locator('canvas').first().waitFor();
}, 120_000);
// CSP violations and other page errors fail the test they happen in.
afterEach(() => {
  expect(errors.splice(0)).toEqual([]);
});
afterAll(async () => {
  await browser?.close();
  await server?.close();
  if (dir) real.rmSync(dir, { recursive: true, force: true });
});

// mulberry32: the same 20 nodes on every run.
function sample<T>(items: T[], n: number, seed = 20261221): T[] {
  const pool = [...items];
  const out: T[] = [];
  while (out.length < n && pool.length > 0) {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    out.push(pool.splice(Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * pool.length), 1)[0]!);
  }
  return out;
}

test('the map draws every node and every edge other than contains', async () => {
  const { nodes, edges } = await cyState();
  expect(nodes).toBe(graph.nodes.length);
  expect(edges).toBe(graph.edges.filter((e) => e.kind !== 'contains').length);
});

test('no two files overlap on the map', async () => {
  const files = graph.nodes.filter((n) => n.kind === 'file').map((n) => n.id);
  expect(files.length).toBeGreaterThan(10);
  const overlaps = await page.getByTestId('graph').evaluate((el, ids) => {
    const c = (el as unknown as { _cyreg: { cy: CyLike } })._cyreg.cy;
    const boxes = ids.map((id) => c.getElementById(id).renderedBoundingBox({}));
    return ids.flatMap((id, i) =>
      ids
        .slice(i + 1)
        .filter((_, k) => {
          const a = boxes[i]!;
          const b = boxes[i + 1 + k]!;
          return a.x1 < b.x2 && b.x1 < a.x2 && a.y1 < b.y2 && b.y1 < a.y2;
        })
        .map((other) => `${id} / ${other}`),
    );
  }, files);
  expect(overlaps).toEqual([]);
});

test('the panel shows each sampled node exactly as the IR says, source lines included', async () => {
  const where = (l: { file: string; startLine: number; endLine: number }) =>
    `${l.file}:${l.startLine}–${l.endLine}`;
  const nodes = sample(graph.nodes, 20);
  expect(nodes).toHaveLength(20);
  for (const node of nodes) {
    await page.locator(`.outline button[data-id="${node.id.replace(/"/g, '\\"')}"]`).click();
    await expect.poll(() => page.getByTestId('inspect-name').textContent()).toBe(node.name);
    const shown = await page.getByTestId('evidence').locator('.location').allTextContents();
    expect(shown, node.id).toEqual(node.evidence.map((e) => where(e.location)));
    const location = node.location ?? node.evidence[0]!.location;
    expect(await page.getByTestId('inspect-location').textContent(), node.id).toBe(where(location));
    const text = real.readFileSync(join(repo, location.file), 'utf8').split('\n');
    const lines = page.getByTestId('source').locator('code');
    await expect
      .poll(() => lines.count(), { message: node.id })
      .toBe(location.endLine - location.startLine + 1);
    expect(await lines.allTextContents(), node.id).toEqual(
      text.slice(location.startLine - 1, location.endLine).map((l) => `${l}\n`),
    );
  }
});

test('callers and callees match the call edges, and clicking one moves the panel', async () => {
  const call = graph.edges.find((e) => e.kind === 'calls')!;
  const from = graph.nodes.find((n) => n.id === call.from)!;
  const to = graph.nodes.find((n) => n.id === call.to)!;
  await page.locator(`.outline button[data-id="${from.id}"]`).click();
  const callees = page.getByTestId('Calls and uses').getByRole('button');
  const expected = graph.edges
    .filter((e) => e.from === from.id && e.kind !== 'contains')
    .map((e) => graph.nodes.find((n) => n.id === e.to)!.name);
  expect((await callees.allTextContents()).sort()).toEqual(expected.sort());
  await callees.filter({ hasText: to.name }).first().click();
  await expect.poll(() => page.getByTestId('inspect-name').textContent()).toBe(to.name);
  expect(
    await page.getByTestId('Called and used by').getByRole('button').allTextContents(),
  ).toContain(from.name);
});

test('clicking a node on the map selects that node, not the file around it', async () => {
  const target = graph.nodes.find(
    (n) =>
      n.kind === 'symbol' && !graph.edges.some((e) => e.kind === 'contains' && e.from === n.id),
  )!;
  const other = page.locator('.outline button').first();
  expect(await other.getAttribute('data-id')).not.toBe(target.id);
  await other.click();
  await expect.poll(() => page.getByTestId('inspect-name').textContent()).not.toBe(target.name);
  // Once the camera has settled on that selection, bring the target into view at full size (moving
  // the camera only), and click the middle of it as drawn.
  await expect.poll(async () => (await cyState()).settled, { timeout: 10_000 }).toBe(true);
  const at = await page.getByTestId('graph').evaluate((el, id) => {
    const c = (el as unknown as { _cyreg: { cy: CyLike } })._cyreg.cy;
    c.zoom(1.5);
    c.center(c.getElementById(id));
    const b = c.getElementById(id).renderedBoundingBox({ includeLabels: false });
    return { x: (b.x1 + b.x2) / 2, y: (b.y1 + b.y2) / 2 };
  }, target.id);
  const box = (await page.getByTestId('graph').boundingBox())!;
  await page.mouse.click(box.x + at.x, box.y + at.y);
  await expect.poll(() => page.getByTestId('inspect-name').textContent()).toBe(target.name);
});

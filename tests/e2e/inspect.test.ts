// T-P5-05 / T-P5-13 E2E through `serve` (run `pnpm build` first): select 20 sampled nodes and
// check the Inspect panel against the IR: name, every evidence location, and the source lines.
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Browser, type Page } from 'playwright';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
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
  expect(errors).toEqual([]);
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

test('tapping a node on the map selects that node, not the file around it', async () => {
  const target = graph.nodes.find(
    (n) =>
      n.kind === 'symbol' && !graph.edges.some((e) => e.kind === 'contains' && e.from === n.id),
  )!;
  const other = page.locator('.outline button').first();
  expect(await other.getAttribute('data-id')).not.toBe(target.id);
  await other.click();
  await expect.poll(() => page.getByTestId('inspect-name').textContent()).not.toBe(target.name);
  // Cytoscape keeps its instance on the container. The tap is emitted on the node, as Cytoscape does
  // after its own hit test, which is not ours to test (and races with the camera animation).
  await page.getByTestId('graph').evaluate((el, id) => {
    interface Cy {
      getElementById(id: string): { emit(event: string): void };
    }
    (el as unknown as { _cyreg: { cy: Cy } })._cyreg.cy.getElementById(id).emit('tap');
  }, target.id);
  await expect.poll(() => page.getByTestId('inspect-name').textContent()).toBe(target.name);
});

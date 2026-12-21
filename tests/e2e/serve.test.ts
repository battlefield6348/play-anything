// T-P5-08 E2E: `play-anything analyze` then `play-anything serve`, opened in Chromium through the
// real server (run `pnpm build` first): the token in the start URL reaches graph.json, the CSP
// holds (no violations), and a page without the token cannot read the graph.
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Browser } from 'playwright';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { run } from '../../packages/cli/src/run.ts';
import type { Server } from '../../packages/cli/src/serve/server.ts';

const root = fileURLToPath(new URL('../../', import.meta.url));

interface RealFs {
  mkdtempSync(prefix: string): string;
  cpSync(from: string, to: string, options: { recursive: boolean }): void;
  rmSync(path: string, options: { recursive: boolean; force: boolean }): void;
}
let real: RealFs;
let dir: string;
let browser: Browser;
let server: Server | undefined;
const out: string[] = [];

beforeAll(async () => {
  real = await vi.importActual<RealFs>('node:fs');
  dir = real.mkdtempSync(join(tmpdir(), 'serve-e2e-'));
  const repo = join(dir, 'express-layered');
  real.cpSync(join(root, 'fixtures/express-layered'), repo, { recursive: true });
  const io = {
    stdout: (line: string) => out.push(line),
    stderr: () => {},
    env: { XDG_CONFIG_HOME: join(dir, 'config') },
    cwd: repo,
    onServer: (s: Server) => (server = s),
  };
  expect(await run(['analyze'], io)).toBe(0);
  expect(await run(['serve'], io)).toBe(0);
  browser = await chromium.launch();
}, 120_000);
afterAll(async () => {
  await browser?.close();
  await server?.close();
  if (dir) real.rmSync(dir, { recursive: true, force: true });
});

test('the printed URL opens the graph, with no CSP violation or other error', async () => {
  expect(out).toEqual([server!.url]);
  const page = await browser.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(server!.url);
  await expect
    .poll(() => page.getByRole('heading', { level: 1 }).textContent())
    .toBe('express-layered');
  expect(Number(await page.getByTestId('nodes').textContent())).toBeGreaterThan(0);
  expect(errors).toEqual([]);
  await page.close();
});

test('without the token the Viewer loads but cannot read the graph', async () => {
  const page = await browser.newPage();
  await page.goto(server!.url.replace(/\?token=.*/, ''));
  await expect.poll(() => page.getByRole('alert').textContent()).toContain('HTTP 403');
  await page.close();
});

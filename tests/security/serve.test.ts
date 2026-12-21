// testing-strategy §6, serve row (T-P5-08): analyze the `secrets` fixture, serve it, and send every
// request in fixtures/malicious/serve-requests.json as is (no client-side normalization). The
// control request must succeed; every attack must get its status and leak nothing.
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { run } from '../../packages/cli/src/run.ts';
import type { Server } from '../../packages/cli/src/serve/server.ts';

interface Case {
  name: string;
  path: string;
  headers: Record<string, string>;
  expectStatus: number[];
  bodyMustContain?: string;
  bodyMustNotContain?: string[];
}
interface RealFs {
  mkdtempSync(prefix: string): string;
  readFileSync(path: string, encoding: 'utf8'): string;
  rmSync(path: string, options: { recursive: boolean; force: boolean }): void;
}

const fixtures = fileURLToPath(new URL('../../fixtures/malicious/', import.meta.url));
let real: RealFs;
let dir: string;
let server: Server | undefined;
let spec: { control: Case; requests: Case[] };

beforeAll(async () => {
  real = await vi.importActual<RealFs>('node:fs');
  spec = JSON.parse(
    real.readFileSync(join(fixtures, 'serve-requests.json'), 'utf8'),
  ) as typeof spec;
  dir = real.mkdtempSync(join(tmpdir(), 'serve-security-'));
  const graph = join(dir, 'graph.json');
  const io = {
    stdout: () => {},
    stderr: () => {},
    env: { XDG_CONFIG_HOME: join(dir, 'config') },
    cwd: fixtures,
    onServer: (s: Server) => (server = s),
  };
  // The graph goes outside the fixture so the repository stays untouched.
  expect(await run(['analyze', 'secrets', '--out', graph], io)).toBe(0);
  expect(await run(['serve', 'secrets', '--graph', graph], io)).toBe(0);
}, 120_000);
afterAll(async () => {
  await server?.close();
  if (dir) real.rmSync(dir, { recursive: true, force: true });
});

function send(c: Case) {
  const fill = (s: string) =>
    s.replaceAll('${port}', String(server!.port)).replaceAll('${token}', server!.token);
  const headers = Object.fromEntries(Object.entries(c.headers).map(([k, v]) => [k, fill(v)]));
  return new Promise<{ status: number; body: string }>((resolve, reject) => {
    const req = request(
      { host: '127.0.0.1', port: server!.port, path: fill(c.path), headers },
      (res) => {
        let body = '';
        res.on('data', (chunk: Buffer) => (body += chunk.toString()));
        res.on('end', () => resolve({ status: res.statusCode ?? 0, body }));
      },
    );
    req.on('error', reject);
    req.end();
  });
}

test('the control request succeeds', async () => {
  const { status, body } = await send(spec.control);
  expect(spec.control.expectStatus).toContain(status);
  expect(body).toContain(spec.control.bodyMustContain);
});

test('every attack request is refused and leaks nothing', async () => {
  expect(spec.requests.length).toBeGreaterThan(0);
  for (const c of spec.requests) {
    const { status, body } = await send(c);
    expect(c.expectStatus, c.name).toContain(status);
    for (const secret of c.bodyMustNotContain ?? []) expect(body, c.name).not.toContain(secret);
  }
});

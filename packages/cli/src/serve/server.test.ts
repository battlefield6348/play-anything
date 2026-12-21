import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createSafeFs } from '@play-anything/analyzer-core';
import { startServer, type Server } from './server.js';

interface RealFs {
  mkdtempSync(prefix: string): string;
  mkdirSync(path: string, options?: { recursive: boolean }): void;
  writeFileSync(path: string, data: string): void;
  rmSync(path: string, options: { recursive: boolean; force: boolean }): void;
}
let real: RealFs;
let dir: string;
let server: Server;
const TOKEN = 'test-token-0123456789abcdef';

beforeEach(async () => {
  real = await vi.importActual<RealFs>('node:fs');
  dir = real.mkdtempSync(join(tmpdir(), 'serve-'));
  for (const sub of ['repo/src', 'app/assets', 'outside'])
    real.mkdirSync(join(dir, sub), { recursive: true });
  real.writeFileSync(join(dir, 'repo/src/a.ts'), 'export const a = 1;\n');
  real.writeFileSync(join(dir, 'repo/src/secret.ts'), 'not in the graph');
  real.writeFileSync(join(dir, 'repo/.env'), 'AWS_SECRET=x');
  real.writeFileSync(join(dir, 'outside/passwd'), 'root:x:0:0');
  real.writeFileSync(join(dir, 'app/index.html'), '<!doctype html><title>viewer</title>');
  real.writeFileSync(join(dir, 'app/assets/index-abc.js'), 'console.log(1)');
  real.writeFileSync(join(dir, 'app/secret.txt'), 'not a viewer file');
  server = await startServer({
    repo: createSafeFs(join(dir, 'repo')),
    graphJson: '{"schemaVersion":"0.1.0"}',
    files: new Set(['src/a.ts', '../outside/passwd']),
    app: createSafeFs(join(dir, 'app')),
    token: TOKEN,
  });
});
afterEach(async () => {
  await server.close();
  real.rmSync(dir, { recursive: true, force: true });
});

function get(path: string, headers: Record<string, string> = {}, method = 'GET') {
  return new Promise<{ status: number; body: string; headers: Record<string, unknown> }>(
    (resolve, reject) => {
      const req = request(
        {
          host: '127.0.0.1',
          port: server.port,
          path,
          method,
          headers: { host: `127.0.0.1:${server.port}`, ...headers },
        },
        (res) => {
          let body = '';
          res.on('data', (chunk: Buffer) => (body += chunk.toString()));
          res.on('end', () => resolve({ status: res.statusCode ?? 0, body, headers: res.headers }));
        },
      );
      req.on('error', reject);
      req.end();
    },
  );
}

test('listens on 127.0.0.1 only and prints a URL with the token', () => {
  expect(server.url).toBe(`http://127.0.0.1:${server.port}/?token=${TOKEN}`);
});

test('serves the Viewer, graph.json and the source of a graph file', async () => {
  expect((await get('/')).body).toContain('<title>viewer</title>');
  expect((await get('/assets/index-abc.js')).body).toBe('console.log(1)');
  expect((await get(`/graph.json?token=${TOKEN}`)).body).toBe('{"schemaVersion":"0.1.0"}');
  expect((await get(`/api/source?file=src%2Fa.ts&token=${TOKEN}`)).body).toBe(
    'export const a = 1;\n',
  );
  expect((await get('/', { host: `localhost:${server.port}` })).status).toBe(200);
});

test('every response carries the CSP and no-referrer', async () => {
  for (const path of ['/', `/graph.json?token=${TOKEN}`, '/nope', '/graph.json']) {
    const { headers } = await get(path);
    expect(headers['content-security-policy'], path).toContain("connect-src 'self'");
    expect(headers['content-security-policy'], path).toContain("default-src 'none'");
    expect(headers['referrer-policy'], path).toBe('no-referrer');
    expect(headers['x-content-type-options'], path).toBe('nosniff');
  }
});

test('a missing or wrong token gets 403', async () => {
  for (const path of [
    '/graph.json',
    '/graph.json?token=wrong',
    `/graph.json?token=${TOKEN}x`,
    '/api/source?file=src%2Fa.ts',
    '/api/source?file=src%2Fa.ts&token=wrong',
  ])
    expect((await get(path)).status, path).toBe(403);
});

test('another Host or Origin gets 403 (DNS rebinding, other web pages)', async () => {
  for (const headers of [
    { host: 'evil.example' },
    { host: `evil.example:${server.port}` },
    { host: `127.0.0.1:${server.port + 1}` },
    { host: `127.0.0.1.evil.example:${server.port}` },
    { origin: 'http://evil.example' },
    { origin: `https://127.0.0.1:${server.port}` },
    { origin: 'null' },
  ])
    expect((await get(`/graph.json?token=${TOKEN}`, headers)).status, JSON.stringify(headers)).toBe(
      403,
    );
  expect(
    (await get(`/graph.json?token=${TOKEN}`, { origin: `http://localhost:${server.port}` })).status,
  ).toBe(200);
});

test('files outside the graph, outside the repository or outside the Viewer get 404', async () => {
  for (const file of [
    '../../etc/passwd',
    '/etc/passwd',
    '.env',
    'src/secret.ts',
    '../outside/passwd',
    'src/../.env',
  ])
    expect(
      (await get(`/api/source?file=${encodeURIComponent(file)}&token=${TOKEN}`)).status,
      file,
    ).toBe(404);
  for (const path of [
    '/secret.txt',
    '/assets/../secret.txt',
    '/%2e%2e/outside/passwd',
    '/assets/x.map',
  ])
    expect((await get(path)).status, path).toBe(404);
});

test('only GET and HEAD', async () => {
  expect((await get('/', {}, 'POST')).status).toBe(405);
  expect((await get('/', {}, 'DELETE')).status).toBe(405);
  const head = await get('/', {}, 'HEAD');
  expect([head.status, head.body]).toEqual([200, '']);
});

// `serve` (system-design.md §8; security-design T8): the Viewer, graph.json and the source of
// files in the graph, on 127.0.0.1 only. graph.json and /api/source need the random token from
// the start URL; every request must name this server in Host (and Origin, when sent), so another
// web page (DNS rebinding included) cannot read anything. Read-only: GET and HEAD.
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { SafeFsError, type SafeFs } from '@play-anything/analyzer-core';

export interface ServeOptions {
  /** The analyzed repository: source files are read from it. */
  repo: SafeFs;
  /** graph.json as text, sent as is. */
  graphJson: string;
  /** Repo-relative paths of the graph's file nodes: the only files /api/source returns. */
  files: ReadonlySet<string>;
  /** The built Viewer (packages/viewer/dist/app). */
  app: SafeFs;
  port?: number;
  token?: string;
}

export interface Server {
  url: string;
  port: number;
  token: string;
  close(): Promise<void>;
}

const CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ');
const TYPES: Record<string, string> = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8',
};
// The Viewer's own files: index.html and Vite's hashed scripts and styles (text only).
const STATIC = /^\/(?:assets\/[\w.-]+\.(?:js|css))?$/;

export function startServer(options: ServeOptions): Promise<Server> {
  const token = options.token ?? randomBytes(24).toString('base64url');
  const expected = Buffer.from(token);
  let port = 0;

  const send = (
    res: ServerResponse,
    status: number,
    body: string | Buffer,
    type = 'text/plain; charset=utf-8',
  ) => {
    res.writeHead(status, {
      'Content-Type': type,
      'Content-Security-Policy': CSP,
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer', // the token is in the URL
      'Cache-Control': 'no-store',
    });
    res.end(res.req.method === 'HEAD' ? undefined : body);
  };
  const hostOk = (value: string | undefined, prefix = '') =>
    value === `${prefix}127.0.0.1:${port}` || value === `${prefix}localhost:${port}`;
  const tokenOk = (value: string | null) => {
    const given = Buffer.from(value ?? '');
    return given.length === expected.length && timingSafeEqual(given, expected);
  };

  const handle = (req: IncomingMessage, res: ServerResponse) => {
    if (!hostOk(req.headers.host)) return send(res, 403, 'Forbidden');
    const origin = req.headers.origin;
    if (origin !== undefined && !hostOk(origin, 'http://')) return send(res, 403, 'Forbidden');
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed');
    const url = new URL(req.url ?? '/', `http://127.0.0.1:${port}`);

    if (url.pathname === '/graph.json') {
      if (!tokenOk(url.searchParams.get('token'))) return send(res, 403, 'Forbidden');
      return send(res, 200, options.graphJson, 'application/json; charset=utf-8');
    }
    if (url.pathname === '/api/source') {
      if (!tokenOk(url.searchParams.get('token'))) return send(res, 403, 'Forbidden');
      const file = url.searchParams.get('file') ?? '';
      if (!options.files.has(file)) return send(res, 404, 'Not found');
      try {
        return send(res, 200, options.repo.readText(file));
      } catch (error) {
        if (!(error instanceof SafeFsError)) throw error;
        return send(res, 404, `Not readable: ${error.code}`);
      }
    }
    if (STATIC.test(url.pathname)) {
      const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
      try {
        const body = options.app.readText(file);
        return send(res, 200, body, TYPES[file.slice(file.lastIndexOf('.') + 1)]);
      } catch (error) {
        if (!(error instanceof SafeFsError)) throw error;
      }
    }
    return send(res, 404, 'Not found');
  };

  const server = createServer((req, res) => {
    try {
      handle(req, res);
    } catch {
      if (!res.headersSent) send(res, 500, 'Internal error');
    }
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(options.port ?? 0, '127.0.0.1', () => {
      const address = server.address();
      port = typeof address === 'object' && address ? address.port : 0;
      resolve({
        url: `http://127.0.0.1:${port}/?token=${token}`,
        port,
        token,
        close: () => new Promise<void>((done) => server.close(() => done())),
      });
    });
  });
}

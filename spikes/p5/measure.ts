// Measure each renderer RUNS times in headless Chromium (a browser per renderer, a fresh context
// per run): time from navigation start to an interactive first frame, and fps over BENCH_MS of pan/zoom.
// Pages come from this directory and scripts from dist/, served by page.route (no server).
// An extra, uncounted run per renderer saves a Playwright trace (dist/trace-<mode>-<name>.zip).
// Prints a Markdown table, then the raw numbers as JSON.
import { chromium } from 'playwright';

const RUNS = Number(process.env.RUNS ?? 5);
const BENCH_MS = 3000;
const VARIANTS = [
  { name: 'cytoscape-canvas', url: 'cy.html' },
  { name: 'cytoscape-webgl', url: 'cy.html?webgl=1' },
  { name: 'sigma', url: 'sigma.html' },
];
const here = new URL('.', import.meta.url).pathname;
const FILES: Record<string, string> = {
  'cy.html': `${here}cy.html`,
  'sigma.html': `${here}sigma.html`,
  'cy.js': `${here}dist/cy.js`,
  'sigma.js': `${here}dist/sigma.js`,
  'graph.js': `${here}dist/graph.js`,
};

// GPU=d3d12: WSL2's GPU through Mesa's D3D12 driver; otherwise Chromium's software WebGL.
const mode = process.env.GPU === 'd3d12' ? 'gpu' : 'sw';
const launch = () =>
  chromium.launch(
    mode === 'gpu'
      ? {
          args: ['--use-angle=gl', '--ignore-gpu-blocklist'],
          env: { ...process.env, GALLIUM_DRIVER: 'd3d12', LD_LIBRARY_PATH: '/usr/lib/wsl/lib' },
        }
      : {},
  );
const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;
const results: Record<string, { ready: number[]; fps: number[]; p95: number[] }> = {};
let gpu = '';
let size = '';
let version = '';
for (const variant of VARIANTS) {
  // A browser per renderer, so one renderer's GPU-process state cannot slow the next.
  const browser = await launch();
  version = browser.version();
  const r = (results[variant.name] = {
    ready: [] as number[],
    fps: [] as number[],
    p95: [] as number[],
  });
  // Run RUNS is an extra, traced run, left out of the numbers.
  for (let run = 0; run <= RUNS; run++) {
    const traced = run === RUNS;
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    if (traced) await context.tracing.start({ screenshots: false, snapshots: false });
    const page = await context.newPage();
    page.on('pageerror', (e) => console.error(variant.name, e.message));
    await page.route('http://spike.test/**', (route) => {
      const path = FILES[new URL(route.request().url()).pathname.slice(1)];
      return path ? route.fulfill({ path }) : route.fulfill({ status: 404 });
    });
    await page.goto(`http://spike.test/${variant.url}`);
    // polling: interval, because rAF-driven polling stalls while a renderer holds the main thread.
    await page
      .waitForFunction(() => window.__ready !== undefined || window.__error !== undefined, null, {
        timeout: 120_000,
        polling: 250,
      })
      .catch((e: unknown) => {
        throw new Error(`${variant.name}: not ready (${String(e).split('\n')[0]})`);
      });
    const error = await page.evaluate(() => window.__error);
    if (error) throw new Error(`${variant.name}: ${error}`);
    const ready = await page.evaluate(() => window.__ready!);
    const bench = await page.evaluate((ms) => window.__bench!(ms), BENCH_MS);
    if (!traced) {
      r.ready.push(ready);
      r.fps.push(bench.fps);
      r.p95.push(bench.p95);
    }
    gpu ||= await page.evaluate(() => {
      const gl = document.createElement('canvas').getContext('webgl');
      const info = gl?.getExtension('WEBGL_debug_renderer_info');
      return gl
        ? String(gl.getParameter(info?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER))
        : 'no WebGL';
    });
    size ||= await page.evaluate(() => {
      const g = JSON.parse(window.__graphJson!) as { nodes: unknown[]; edges: unknown[] };
      return `${g.nodes.length} nodes, ${g.edges.length} edges`;
    });
    if (traced)
      await context.tracing.stop({ path: `${here}dist/trace-${mode}-${variant.name}.zip` });
    await context.close();
  }
  await browser.close();
}

const round = (x: number) => Math.round(x * 10) / 10;
console.log(
  [
    `mode: ${mode}; graph: ${size}; ${RUNS} runs each; Chromium ${version}; WebGL: ${gpu}`,
    '',
    '| renderer | ready ms (median) | ready ms (all) | fps (median) | fps (all) | p95 frame ms (median) |',
    '|---|---|---|---|---|---|',
    ...Object.entries(results).map(
      ([name, r]) =>
        `| ${name} | ${Math.round(median(r.ready))} | ${r.ready.map(Math.round).join(', ')} | ${round(median(r.fps))} | ${r.fps.map(round).join(', ')} | ${round(median(r.p95))} |`,
    ),
    '',
    JSON.stringify({ mode, gpu, runs: RUNS, results }),
  ].join('\n'),
);

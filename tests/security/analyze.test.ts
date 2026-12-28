// testing-strategy §6, analyze rows (T-P3-09): each hostile repository is analyzed to the end, and
// nothing it aims at is reached. no-subprocess.sh covers the lifecycle-scripts row. Run `pnpm build` first.
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import type { Graph } from '../../packages/model/src/graph.ts';
import { run } from '../../packages/cli/src/run.ts';
import { generatedFiles } from '../malicious-inputs.ts';

interface RealFs {
  mkdtempSync(prefix: string): string;
  mkdirSync(path: string, options: { recursive: boolean }): void;
  readFileSync(path: string, encoding: 'utf8'): string;
  writeFileSync(path: string, data: string): void;
  rmSync(path: string, options: { recursive: boolean; force: boolean }): void;
}
const fixtures = fileURLToPath(new URL('../../fixtures/malicious/', import.meta.url));
let real: RealFs;
let dir: string;

beforeAll(async () => {
  real = await vi.importActual<RealFs>('node:fs');
  dir = real.mkdtempSync(join(tmpdir(), 'analyze-security-'));
});
afterAll(() => {
  if (dir) real.rmSync(dir, { recursive: true, force: true });
});

async function analyze(repo: string) {
  const out = join(real.mkdtempSync(join(dir, 'out-')), 'graph.json');
  const log: string[] = [];
  const io = {
    stdout: (l: string) => log.push(l),
    stderr: (l: string) => log.push(l),
    env: { XDG_CONFIG_HOME: join(dir, 'config') },
    cwd: fixtures,
  };
  expect(await run(['analyze', repo, '--out', out], io), log.join('\n')).toBe(0);
  const text = real.readFileSync(out, 'utf8');
  const graph = JSON.parse(text) as Graph;
  const reported = graph.diagnostics.map((d) => `${d.code} ${d.location?.file ?? ''}`.trim());
  return { graph, output: text + log.join('\n'), reported, ids: graph.nodes.map((n) => n.id) };
}
function repoOf(files: Record<string, string>) {
  const repo = real.mkdtempSync(join(dir, 'repo-'));
  for (const [path, content] of Object.entries(files)) {
    real.mkdirSync(dirname(join(repo, path)), { recursive: true });
    real.writeFileSync(join(repo, path), content);
  }
  return repo;
}
const imports = (graph: Graph) => graph.edges.filter((e) => e.kind === 'imports');

test('symlinks out of the repository are not read, one diagnostic each', async () => {
  const { graph, output, reported, ids } = await analyze('symlink-escape');
  expect(output).not.toContain('CANARY-OUTSIDE-REPO');
  expect(ids).toEqual(['file:src/index.ts', 'sym:src/index.ts#leak']);
  expect(imports(graph)).toEqual([]);
  expect(reported.filter((d) => d.startsWith('symlink'))).toEqual([
    'symlink-skipped src/linked-dir',
    'symlink-skipped src/linked-file.ts',
  ]);
});

test.each([
  ['tsconfig-extends', 3], // three entries, each outside
  ['tsconfig-paths', 2], // paths and include
])('%s: nothing outside the repository is read', async (name, outside) => {
  const { graph, output, reported, ids } = await analyze(name);
  expect(output).not.toContain('CANARY-OUTSIDE-REPO');
  expect(ids).toEqual(['file:src/index.ts', 'sym:src/index.ts#leak']);
  expect(imports(graph)).toEqual([]);
  expect(reported.filter((d) => d === 'tsconfig-outside tsconfig.json')).toHaveLength(outside);
});

test('oversized and deeply nested files are skipped with a diagnostic, the rest is analyzed', async () => {
  const names = generatedFiles.map((f) => f.path);
  const { graph, reported, ids } = await analyze(
    repoOf({
      ...Object.fromEntries(generatedFiles.map((f) => [f.path, f.content()])),
      'src/ok.ts': 'import { deep } from "./deep-lines";\nexport function ok() { return deep; }\n',
    }),
  );
  expect(names).toContain('src/deep-lines.ts');
  expect(ids).toContain('sym:src/ok.ts#ok');
  for (const file of ['src/huge-line.ts', 'src/deep-nesting.ts', 'src/deep-lines.ts']) {
    expect(ids).not.toContain(`file:${file}`);
    expect(
      reported.filter((d) => d.endsWith(` ${file}`)),
      file,
    ).toHaveLength(1);
  }
  expect(imports(graph)).toEqual([]); // the skipped file has no node to point at
}, 60_000);

test('a long chain of inferred types does not end the analysis', async () => {
  const chain = Array.from({ length: 10_000 }, (_, i) => `export const a${i + 1} = a${i};`);
  const { graph, reported, ids } = await analyze(
    repoOf({
      'src/chain.ts': ['export const a0 = 1;', ...chain, 'a10000.toFixed();'].join('\n'),
      'src/ok.ts': 'function helper() {}\nexport function ok() { helper(); }\n',
    }),
  );
  expect(reported.filter((d) => d.startsWith('types-too-deep'))).toEqual([
    'types-too-deep src/chain.ts',
  ]);
  expect(ids).toContain('sym:src/ok.ts#ok');
  expect(graph.analysis.partial).toBe(true);
  // A file that does not use the chain is still resolved.
  expect(graph.edges.filter((e) => e.kind === 'calls').map((e) => `${e.from} ${e.to}`)).toEqual([
    'sym:src/ok.ts#ok sym:src/ok.ts#helper',
  ]);
}, 60_000);

test('deeply nested JSON does not end the analysis', async () => {
  // The strings hold closing brackets, so counting brackets would not see the depth.
  const deep = `{"x":${'["]",\n'.repeat(20_000)}1${']'.repeat(20_000)}}`;
  const { reported, ids } = await analyze(
    repoOf({
      'tsconfig.json': '{"extends":"./base.json","compilerOptions":{"module":"nodenext"}}',
      'base.json': deep,
      'package.json': deep,
      'src/data.json': deep,
      'src/ok.ts': 'import data from "./data.json";\nexport function ok() { return data; }\n',
    }),
  );
  expect(ids).toContain('sym:src/ok.ts#ok');
  expect(reported.filter((d) => d.startsWith('file-too-deep')).sort()).toEqual([
    'file-too-deep base.json',
    'file-too-deep package.json',
    'file-too-deep src/data.json',
  ]);
});

test('secrets in the code do not reach graph.json', async () => {
  const { output, ids } = await analyze('secrets');
  expect(ids).toContain('sym:src/storage.ts#credentials');
  expect(output).not.toContain('AKIAIOSFODNN7EXAMPLE');
  expect(output).not.toContain('wJalrXUtnFEMI');
});

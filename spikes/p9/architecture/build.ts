// node architecture/build.ts <clone of BK_HospitalApi> > dist/architecture.html
// The page holds lines of that repository's source: do not commit or publish it.
import { createSafeFs } from '@play-anything/analyzer-core';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { page } from '../one-command/page.ts';
import { CASES, SAMPLE, type Case, type Ref } from './cases.ts';
import { CSS } from './style.ts';

const repo = process.argv[2];
if (!repo) throw new Error('Usage: node architecture/build.ts <clone> > dist/architecture.html');
const fs = createSafeFs(repo);
const code: Record<string, { from: number; lines: string[] }> = {};
for (const ref of [SAMPLE, ...Object.values(CASES).flatMap((c: Case) => c.code)] as Ref[]) {
  const lines = fs.readText(ref.file).split(/\r?\n/);
  if (!lines[ref.line - 1]?.includes(ref.has))
    throw new Error(`${ref.file}:${ref.line} does not contain "${ref.has}"`);
  const from = Math.max(1, ref.line - 3);
  code[`${ref.file}:${ref.line}`] = { from, lines: lines.slice(from - 1, ref.line + 3) };
}
const bundle = await build({
  entryPoints: [fileURLToPath(new URL('game.ts', import.meta.url))],
  bundle: true,
  minify: true,
  write: false,
  format: 'iife',
});
process.stdout.write(page(code, bundle.outputFiles[0]!.text, CSS));
process.stderr.write(`${Object.keys(code).length} references checked\n`);

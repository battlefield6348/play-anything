// node build.ts <repo> < graph.json > game.html
// One self-contained page. It embeds the source of the repository: do not share it for private code.
import { createSafeFs, SafeFsError } from '@play-anything/analyzer-core';
import type { Graph } from '@play-anything/model';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { page } from './page.ts';
import { buildWorld, isTest } from './world.ts';

const repo = process.argv[2];
if (!repo) throw new Error('Usage: node build.ts <repo> < graph.json > game.html');
let json = '';
for await (const chunk of process.stdin.setEncoding('utf8')) json += chunk as string;
const graph = JSON.parse(json) as Graph;

const fs = createSafeFs(repo);
const sources: Record<string, string> = {};
for (const node of graph.nodes) {
  const file = node.kind === 'symbol' ? node.location?.file : undefined;
  if (!file || file in sources || isTest(file)) continue;
  try {
    sources[file] = fs.readText(file);
  } catch (error) {
    if (!(error instanceof SafeFsError)) throw error;
    process.stderr.write(`Skipped ${error.message}\n`);
  }
}
// A stop whose code cannot be shown cannot be solved, so it does not enter the world.
graph.nodes = graph.nodes.filter((n) => !n.location || n.location.file in sources);
const world = buildWorld(graph, sources);
const bundle = await build({
  entryPoints: [fileURLToPath(new URL('game.ts', import.meta.url))],
  bundle: true,
  minify: true,
  write: false,
  format: 'iife',
});
process.stdout.write(page({ world, sources }, bundle.outputFiles[0]!.text));
process.stderr.write(
  `${world.rooms.length} rooms, ${world.npcs.length} characters, ${world.quests.length} quests\n`,
);

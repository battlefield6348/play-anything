// node themed/build.ts <repo> <graph.json> <folder with design.json, game.js, game.css> [screenshots]
// Use - as the graph for a language the analyzer does not read yet: quotes are then checked against
// the source files only.
// Checks the design against the source, writes <folder>/game.html, then plays it in a browser.
// The page embeds parts of the repository's source: do not share it for private code.
import { createSafeFs, SafeFsError, writeFileAtomic } from '@play-anything/analyzer-core';
import type { Graph } from '@play-anything/model';
import assert from 'node:assert/strict';
import { basename, dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { designErrors, forbidden, themedPage, withSnippets, type Design } from './design.ts';

const [repo, graphFile, folder, shots] = process.argv.slice(2);
if (!repo || !graphFile || !folder)
  throw new Error('Usage: node themed/build.ts <repo> <graph.json> <folder> [screenshots]');

const SOURCE = /\.(ts|tsx|js|mjs|go|py|java|kt|cs|rb|php|rs|sql)$/;
function graphFiles(path: string) {
  const graph = JSON.parse(createSafeFs(dirname(resolve(path))).readText(basename(path))) as Graph;
  return new Set(graph.nodes.filter((n) => n.kind === 'file').map((n) => n.id.slice(5)));
}
const files = graphFile === '-' ? undefined : graphFiles(graphFile);
const fs = createSafeFs(repo);
const read = (file: string) => {
  if (!(files ? files.has(file) : SOURCE.test(file))) return undefined;
  try {
    return fs.readText(file);
  } catch (error) {
    if (error instanceof SafeFsError) return undefined;
    throw error;
  }
};
const own = createSafeFs(folder);
const mine = (name: string) => own.readText(name);
const design = JSON.parse(mine('design.json')) as Design;
const script = mine('game.js');
const errors = [
  ...designErrors(design, read),
  ...forbidden(script).map((w) => `game.js: ${w} is not allowed`),
];
if (errors.length > 0) {
  process.stderr.write(`${errors.join('\n')}\n`);
  process.exit(1);
}
const html = resolve(folder, 'game.html');
writeFileAtomic(html, themedPage(withSnippets(design, read), mine('game.css'), script));

interface State {
  phase: 'menu' | 'playing' | 'won' | 'lost';
  score: number;
  seen: string[];
}
declare const game: { state(): State; autoplay(skill: 'good' | 'bad' | 'idle'): void };

const MINUTES = 15;
const browser = await chromium.launch();
const seen = new Set<string>();
const problems: string[] = [];
const played: Record<string, State> = {};
for (const skill of ['good', 'bad', 'idle'] as const) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('request', (r) => r.url() === pathToFileURL(html).href || problems.push(r.url()));
  await page.clock.install();
  // Same dice every run, so a check cannot pass or fail by luck.
  await page.addInitScript(() => {
    let seed = 1;
    Math.random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  });
  await page.goto(pathToFileURL(html).href);
  const state = () => page.evaluate(() => game.state());
  const shot = async (name: string) => {
    if (shots) await page.screenshot({ path: join(shots, `${skill}-${name}.png`) });
  };
  assert.equal((await state()).phase, 'menu', 'the game opens on its menu');
  await shot('menu');
  await page.evaluate((s) => game.autoplay(s), skill);
  let now = await state();
  for (let second = 0; second < MINUTES * 60 && now.phase === 'playing'; second++) {
    await page.clock.runFor(1000);
    const before = now.seen.length;
    now = await state();
    if (second === 20 || second === 60) await shot(`${second}s`);
    if (now.seen.length > before) await shot(`rule-${now.seen.length}`);
  }
  await page.clock.runFor(3000);
  await shot('end');
  played[skill] = now;
  now.seen.forEach((name) => seen.add(name));
  await page.close();
}
await browser.close();
process.stdout.write(`${JSON.stringify(played, null, 1)}\n`);
assert.deepEqual(problems, [], 'no console problems and no requests');
assert.equal(played.good!.phase, 'won', 'good play wins');
assert.equal(played.bad!.phase, 'lost', 'bad play loses');
assert.notEqual(played.idle!.phase, 'won', 'doing nothing does not win');
const unseen = design.mechanics.filter((m) => !seen.has(m.name)).map((m) => m.name);
assert.deepEqual(unseen, [], 'every mechanic shows up in play');
process.stdout.write(`PASS ${html}\n`);

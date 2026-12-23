// node playtest.ts <game.html> [screenshot folder]
// Plays the longest quest with the keyboard only: first hands the request to a wrong character
// (must cost a heart), then finishes. Fails on console errors and on any network request.
import assert from 'node:assert/strict';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { findPath, solidTiles, tileOf, type Npc, type World } from './world.ts';

const [html, shots] = process.argv.slice(2);
if (!html) throw new Error('Usage: node playtest.ts <game.html> [screenshot folder]');
interface Game {
  world: World;
  player: { x: number; y: number };
  quest: () => { at: number; hearts: number } | undefined;
}
declare const game: Game;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const problems: string[] = [];
page.on('console', (m) => ['error', 'warning'].includes(m.type()) && problems.push(m.text()));
page.on('pageerror', (e) => problems.push(e.message));
page.on('request', (r) => r.url().startsWith('file:') || problems.push(`request: ${r.url()}`));
const shot = async (name: string) => {
  if (shots) await page.screenshot({ path: join(shots, `${name}.png`) });
};

await page.goto(pathToFileURL(resolve(html)).href);
const world = await page.evaluate(() => game.world);
const solid = solidTiles(world);
const npc = (id: string) => world.npcs.find((n) => n.id === id)!;
const player = () => page.evaluate(() => ({ x: game.player.x, y: game.player.y }));

async function walkTo(target: Npc) {
  const at = await player();
  const path = findPath(world, solid, tileOf(world, at.x, at.y), tileOf(world, target.x, target.y));
  assert(path.length > 0, `no way to ${target.id}`);
  // Only corners and the end matter: between them the walk is a straight line.
  const corners = path.filter((t, i) => t - path[i - 1]! !== path[i + 1]! - t);
  for (const tile of corners) {
    const goal = { x: (tile % world.w) + 0.5, y: Math.floor(tile / world.w) + 0.5 };
    for (const [axis, less, more] of [
      ['x', 'KeyA', 'KeyD'],
      ['y', 'KeyW', 'KeyS'],
    ] as const) {
      // Run the long stretches; running can overshoot, so walk back until the tile is reached.
      for (;;) {
        const from = (await player())[axis];
        if (Math.abs(goal[axis] - from) < 0.25) break;
        const forward = goal[axis] > from;
        const key = forward ? more : less;
        const run = Math.abs(goal[axis] - from) > 5;
        if (run) await page.keyboard.down('ShiftLeft');
        await page.keyboard.down(key);
        await page.waitForFunction(
          ([axis, goal, forward]) => {
            const p = game.player[axis];
            return forward ? p >= goal - 0.15 : p <= goal + 0.15;
          },
          [axis, goal[axis], forward] as const,
          { timeout: 15_000 },
        );
        await page.keyboard.up(key);
        if (run) await page.keyboard.up('ShiftLeft');
      }
    }
  }
}

const index = world.quests.reduce(
  (best, q, i, all) => (q.steps.length > all[best]!.steps.length ? i : best),
  0,
);
const quest = world.quests[index]!;
await shot('1-menu');
for (let i = 0; i < index; i++) await page.keyboard.press('Tab');
await page.keyboard.press('Enter');
await page.waitForFunction(() => game.quest()?.at === 0);
await page.waitForTimeout(300);
await shot('2-start');

const first = npc(quest.steps[0]!.npc);
const others = world.npcs.filter(
  (n) => !quest.steps.some((s) => s.npc === n.id) && !first.calls.some((c) => c.to === n.id),
);
const wrong = others.find((n) => n.file === first.file) ?? others[0];
assert(wrong, 'no wrong character to try');
await page.keyboard.press('Escape');
await walkTo(wrong);
await page.keyboard.press('KeyF');
assert.equal(await page.evaluate(() => game.quest()?.hearts), 2, 'a wrong delivery costs a heart');
await shot('3-wrong');

for (const [i, step] of quest.steps.entries()) {
  if (i === 0) continue;
  if (i === 1) {
    await page.keyboard.press('KeyH');
    await page.waitForTimeout(300);
    await shot('4-hint');
  }
  await page.keyboard.press('Escape');
  await walkTo(npc(step.npc));
  await page.keyboard.press('KeyF');
  if (i < quest.steps.length - 1) {
    assert.equal(await page.evaluate(() => game.quest()?.at), i, `step ${i} accepted`);
    await page.waitForTimeout(300);
    await shot(`5-step-${i}`);
  }
}
assert.equal(await page.evaluate(() => game.quest()), undefined, 'the quest is complete');
await page.waitForSelector('#toast:has-text("200 OK")');
await shot('6-done');
await browser.close();
assert.deepEqual(problems, []);
process.stdout.write(`PASS: ${quest.title}, ${quest.steps.length - 1} stops, keyboard only\n`);

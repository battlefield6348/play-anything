// node architecture/playtest.ts <html> [screenshots]: plays all three nights with the keyboard,
// once knowing every rule, and once standing still, which must lose.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { expert, type Game } from './sim.ts';

const [html, shots] = process.argv.slice(2);
if (!html) throw new Error('Usage: node architecture/playtest.ts <html> [screenshots]');
const url = `${pathToFileURL(html).href}#speed=4`;
const browser = await chromium.launch();
const problems: string[] = [];

async function open() {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('request', (r) => r.url() === url.split('#')[0] || problems.push(r.url()));
  await page.goto(url);
  await page.keyboard.press('Enter');
  return page;
}
async function play(knows: boolean) {
  const page = await open();
  let shot = 0;
  const snap = async () =>
    shots &&
    knows &&
    (await page.screenshot({
      path: join(shots, `${String(shot++).padStart(2, '0')}.png`),
      fullPage: true,
    }));
  let bridge = false;
  const lines: string[] = [];
  for (let i = 0, crowded = 0; i < 6000; i++) {
    const now = await page.evaluate(() => ({
      panel: document.querySelector('.panel h2')?.textContent,
      repair: !!document.querySelector('.tool'),
      h1: document.querySelector('h1')?.textContent,
      game: (window as unknown as { game: Game }).game,
    }));
    if (now.h1 === '下班了！') {
      await snap();
      const wide = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
      assert.equal(wide, false, 'the page does not scroll sideways');
      await page.close();
      return lines;
    }
    if (now.repair) {
      // Wrong rooms first: the complaint must stay open.
      for (const [room, title] of [
        [2, '還不行'],
        [5, '還不行'],
        [4, '客訴解決了！'],
        [3, '客訴解決了！'],
      ] as const) {
        await page.keyboard.press(String(room));
        await page.waitForTimeout(400);
        await page.keyboard.press('Enter');
        await page.locator('.panel h2').waitFor();
        assert.equal(await page.locator('.panel h2').textContent(), title);
        await snap();
        if (room !== 3) await page.getByText('拆掉，換一間').press('Enter');
      }
      await page.keyboard.press('Enter');
    } else if (now.panel) {
      lines.push(now.panel);
      await snap();
      if (now.panel.startsWith('漏掉太多')) {
        await page.close();
        return lines;
      }
      await page.keyboard.press('Enter');
    } else {
      if (knows) await page.keyboard.press(String(expert(now.game)));
      if (knows && now.game.day === 2 && !bridge) {
        const x = now.game.requests.find((r) => r.kase === 'offLogin')?.x ?? 0;
        if (x > 1.9) {
          bridge = true;
          await snap();
        }
      }
      if (now.game.requests.length > 3 && now.game.day >= crowded) {
        crowded = now.game.day + 1;
        await snap();
      }
      await page.waitForTimeout(15);
    }
  }
  throw new Error('The game does not end');
}
const [good, idle] = await Promise.all([play(true), play(false)]);
await browser.close();
process.stdout.write(`${good.join('\n')}\n--- standing still\n${idle.join('\n')}\n`);
assert.equal(good.filter((l) => l.startsWith('守住了')).length, 3);
assert.match(idle.at(-1)!, /漏掉太多/);
assert.deepEqual(problems, [], 'no console problems or requests');
process.stdout.write('PASS\n');

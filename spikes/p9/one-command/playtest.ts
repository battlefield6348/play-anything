// node one-command/playtest.ts <game.html> [screenshots]
// Solves every question twice, once with real clicks and once with Tab and Enter only.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import type { PageData } from './page.ts';
import { solve, startOf } from './rules.ts';

const [html, shots] = process.argv.slice(2);
if (!html) throw new Error('Usage: node one-command/playtest.ts <game.html> [screenshots]');
const url = pathToFileURL(html).href;
const browser = await chromium.launch();
const problems: string[] = [];

async function play(how: 'mouse' | 'keyboard') {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('dialog', (d) => void (problems.push(`dialog: ${d.message()}`), d.dismiss()));
  page.on('request', (r) => r.url() === url || problems.push(r.url()));
  await page.goto(url);
  const data = JSON.parse((await page.locator('#data').textContent())!) as PageData;
  const press = async (id: string) => {
    if (how === 'mouse') return page.locator(`[data-id=${JSON.stringify(id)}]`).click();
    for (let i = 0; i < 40; i++) {
      const at = await page.evaluate(() => (document.activeElement as HTMLElement)?.dataset.id);
      if (at === id) return page.keyboard.press('Enter');
      await page.keyboard.press('Tab');
    }
    throw new Error(`Tab does not reach ${id}`);
  };
  const shot = async (name: string) => {
    if (shots && how === 'mouse')
      await page.screenshot({ path: join(shots, `${name}.png`), fullPage: true });
  };
  await shot('0-menu');
  await press('start');
  for (const [i, q] of data.questions.entries()) {
    assert.equal(await page.locator('h2').textContent(), q.ask);
    await shot(`${i + 1}-a`);
    for (const step of solve(q, startOf(q))!) {
      await press(`item:${step.item}`);
      await shot(`${i + 1}-b`);
      await press(`action:${step.id}`);
    }
    assert.match((await page.locator('#say').textContent())!, /^解決了/);
    if (how === 'mouse') await page.locator('summary').click();
    await shot(`${i + 1}-c`);
    await press('next');
  }
  await shot('9-end');
  assert.equal(await page.locator('h1').textContent(), '全部解完了');
  const wide = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  assert.equal(wide, false, 'the page does not scroll sideways');
  await page.close();
  return data.questions.length;
}
const [mouse, keyboard] = await Promise.all([play('mouse'), play('keyboard')]);
await browser.close();
assert.deepEqual(problems, [], 'no console problems, dialogs or requests');
process.stdout.write(`PASS ${mouse} questions with the mouse, ${keyboard} with the keyboard\n`);

import { expect, test, vi } from 'vitest';
import { runPipeline, type Stage } from './pipeline.js';

const add = (name: string, value: number): Stage<number[]> => ({
  name,
  run: (state) => [...state, value],
});

// Waits until the signal aborts, like a long stage that checks it between files.
const slow = (name: string): Stage<number[]> => ({
  name,
  run: (state, ctx) =>
    new Promise((resolve, reject) => {
      ctx.signal.addEventListener('abort', () => reject(ctx.signal.reason as Error), {
        once: true,
      });
      void state;
    }),
});

test('runs the stages in order', async () => {
  const result = await runPipeline([], [add('a', 1), add('b', 2)]);
  expect(result).toEqual({ state: [1, 2], diagnostics: [], partial: false });
});

test('the time limit gives the last complete state, partial, with a diagnostic', async () => {
  const result = await runPipeline([], [add('a', 1), slow('extract'), add('c', 3)], {
    limits: { timeMs: 20 },
  });
  expect(result.state).toEqual([1]);
  expect(result.partial).toBe(true);
  expect(result.diagnostics.map((d) => d.code)).toEqual(['time-limit']);
  expect(result.diagnostics[0]!.message).toContain('extract');
});

test('a stage that stops early on a limit marks the result partial', async () => {
  const stage: Stage<number[]> = {
    name: 'discover',
    run: (state, ctx) => {
      ctx.partial = true;
      return [...state, 1];
    },
  };
  expect((await runPipeline([], [stage])).partial).toBe(true);
});

test('cancel rejects, so the caller writes nothing', async () => {
  const controller = new AbortController();
  const write = vi.fn();
  const run = runPipeline([], [add('a', 1), slow('extract'), add('c', 3)], {
    signal: controller.signal,
  }).then(write);
  setTimeout(() => controller.abort(), 10);
  await expect(run).rejects.toThrow();
  expect(write).not.toHaveBeenCalled();
});

test('cancel before a stage starts stops it from running', async () => {
  const controller = new AbortController();
  controller.abort();
  const later = vi.fn((s: number[]) => s);
  await expect(
    runPipeline([], [{ name: 'x', run: later }], { signal: controller.signal }),
  ).rejects.toThrow();
  expect(later).not.toHaveBeenCalled();
});

test('a stage error that is not a limit is rethrown', async () => {
  const broken: Stage<number[]> = {
    name: 'broken',
    run: () => {
      throw new Error('bug');
    },
  };
  await expect(runPipeline([], [broken])).rejects.toThrow('bug');
});

test('cancel during the last stage still rejects, even if the stage ignores the signal', async () => {
  const controller = new AbortController();
  const stubborn: Stage<number[]> = {
    name: 'write-prep',
    run: async (state) => {
      controller.abort();
      await Promise.resolve();
      return [...state, 1];
    },
  };
  await expect(runPipeline([], [stubborn], { signal: controller.signal })).rejects.toThrow();
});

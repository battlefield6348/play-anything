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

// Synchronous busy work, like Discover or extraction, calling checkpoint() every "file".
const busy = (name: string, ms: number): Stage<number[]> => ({
  name,
  run: (state, ctx) => {
    const end = performance.now() + ms;
    while (performance.now() < end) ctx.checkpoint();
    return [...state, state.length];
  },
});

test('the time limit fires during synchronous stages', async () => {
  const result = await runPipeline([], [busy('a', 5), busy('b', 100), busy('c', 100)], {
    limits: { timeMs: 30 },
  });
  expect(result.state).toEqual([0]);
  expect(result.partial).toBe(true);
  expect(result.diagnostics.map((d) => d.message)).toEqual([
    expect.stringContaining('during b') as string,
  ]);
});

test('a stage that ignores the limit finishes, but the next stage does not start', async () => {
  const ignoring: Stage<number[]> = {
    name: 'ignoring',
    run: (state) => {
      const end = performance.now() + 40;
      while (performance.now() < end);
      return [...state, 1];
    },
  };
  const next = vi.fn((s: number[]) => s);
  const result = await runPipeline([], [ignoring, { name: 'next', run: next }], {
    limits: { timeMs: 10 },
  });
  expect(result).toMatchObject({ state: [1], partial: true });
  expect(next).not.toHaveBeenCalled();
});

test('cancel wins over a stage error, so the caller sees the cancel reason', async () => {
  const controller = new AbortController();
  const reason = new Error('cancelled');
  const failing: Stage<number[]> = {
    name: 'failing',
    run: () => {
      controller.abort(reason);
      throw new Error('stage error');
    },
  };
  await expect(runPipeline([], [failing], { signal: controller.signal })).rejects.toBe(reason);
});

test('a bug after the time limit is still reported as a bug', async () => {
  const buggy: Stage<number[]> = {
    name: 'buggy',
    // Waits past the limit (the timer fires), then fails for its own reason.
    run: async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
      throw new Error('bug');
    },
  };
  await expect(runPipeline([], [buggy], { limits: { timeMs: 5 } })).rejects.toThrow('bug');
});

test('the time limit must be positive; Infinity means none', async () => {
  for (const timeMs of [0, -1, NaN])
    await expect(runPipeline([], [], { limits: { timeMs } })).rejects.toThrow(RangeError);
  expect((await runPipeline([], [add('a', 1)], { limits: { timeMs: Infinity } })).partial).toBe(
    false,
  );
});

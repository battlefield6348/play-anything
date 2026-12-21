import type { Diagnostic } from '@play-anything/model';
import { DEFAULT_MAX_FILES } from './discover.js';
import { DEFAULT_MAX_FILE_SIZE } from './safe-fs.js';

export interface Limits {
  maxFileSize: number;
  maxFiles: number;
  /** Total analysis time in ms (system-design.md §11); `Infinity` for no limit. */
  timeMs: number;
}

export const DEFAULT_LIMITS: Limits = {
  maxFileSize: DEFAULT_MAX_FILE_SIZE,
  maxFiles: DEFAULT_MAX_FILES,
  timeMs: 15 * 60 * 1000,
};

export interface StageContext {
  /**
   * Call every N files. Throws on cancel or once the time limit has passed. Stages are mostly
   * synchronous, so a timer could never fire while they run: the limit is read from the clock.
   */
  checkpoint(): void;
  /** Aborted once checkpoint() has seen cancel or the time limit, for async work. */
  signal: AbortSignal;
  limits: Limits;
  diagnostics: Diagnostic[];
  /** A stage that stops early on a limit sets this; the result is then marked partial. */
  partial: boolean;
}

export interface Stage<S> {
  name: string;
  run(state: S, ctx: StageContext): S | Promise<S>;
}

export interface PipelineResult<S> {
  state: S;
  diagnostics: Diagnostic[];
  partial: boolean;
}

export interface PipelineOptions {
  /** Cancel (Ctrl-C): the pipeline rejects with the signal's reason, so nothing is written. */
  signal?: AbortSignal;
  limits?: Partial<Limits>;
}

/**
 * Runs the stages in order (system-design.md §6). On cancel it rejects with the signal's reason.
 * When the time limit is reached it stops, writes a diagnostic and returns the last complete
 * state with `partial: true`, so the caller still writes a (partial) graph.
 */
export async function runPipeline<S>(
  initial: S,
  stages: readonly Stage<S>[],
  options: PipelineOptions = {},
): Promise<PipelineResult<S>> {
  const limits = { ...DEFAULT_LIMITS, ...options.limits };
  if (!(limits.timeMs > 0)) throw new RangeError(`timeMs must be positive, got ${limits.timeMs}`);
  const cancel = options.signal ?? new AbortController().signal;
  const deadline = new AbortController();
  const deadlineAt = performance.now() + limits.timeMs;
  const expire = () => {
    if (!deadline.signal.aborted)
      deadline.abort(new DOMException('Time limit reached', 'TimeoutError'));
  };
  const overdue = () => {
    if (performance.now() >= deadlineAt) expire();
    return deadline.signal.aborted;
  };
  const ctx: StageContext = {
    checkpoint() {
      cancel.throwIfAborted();
      if (overdue()) throw deadline.signal.reason;
    },
    signal: AbortSignal.any([cancel, deadline.signal]),
    limits,
    diagnostics: [],
    partial: false,
  };
  // Also a timer, for stages that await I/O instead of calling checkpoint(); unref'd, cleared at the end.
  const timer =
    limits.timeMs <= 2 ** 31 - 1 ? setTimeout(expire, limits.timeMs).unref() : undefined;
  let state = initial;
  const timedOut = (stage: string) => {
    ctx.diagnostics.push({
      code: 'time-limit',
      severity: 'warning',
      message: `Time limit of ${limits.timeMs} ms reached during ${stage}; analysis is partial`,
    });
    return { state, diagnostics: ctx.diagnostics, partial: true };
  };

  try {
    return await run();
  } finally {
    clearTimeout(timer);
  }

  async function run(): Promise<PipelineResult<S>> {
    for (const stage of stages) {
      cancel.throwIfAborted();
      if (overdue()) return timedOut(stage.name);
      try {
        state = await stage.run(state, ctx);
      } catch (error) {
        cancel.throwIfAborted();
        // Only the deadline's own reason is a timeout: a real bug after the deadline still surfaces.
        if (deadline.signal.aborted && error === deadline.signal.reason)
          return timedOut(stage.name);
        throw error;
      }
    }
    cancel.throwIfAborted();
    return { state, diagnostics: ctx.diagnostics, partial: ctx.partial };
  }
}

import type { Diagnostic } from '@play-anything/model';
import { DEFAULT_MAX_FILES } from './discover.js';
import { DEFAULT_MAX_FILE_SIZE } from './safe-fs.js';

export interface Limits {
  maxFileSize: number;
  maxFiles: number;
  /** Total analysis time (system-design.md §11). */
  timeMs: number;
}

export const DEFAULT_LIMITS: Limits = {
  maxFileSize: DEFAULT_MAX_FILE_SIZE,
  maxFiles: DEFAULT_MAX_FILES,
  timeMs: 15 * 60 * 1000,
};

export interface StageContext {
  /** Aborts on cancel or when the time limit is reached; long stages check it every N files. */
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
  /** Cancel (Ctrl-C): the pipeline rejects, so nothing is written. */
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
  const cancel = options.signal ?? new AbortController().signal;
  const deadline = AbortSignal.timeout(limits.timeMs);
  const ctx: StageContext = {
    signal: AbortSignal.any([cancel, deadline]),
    limits,
    diagnostics: [],
    partial: false,
  };
  const timedOut = (stage: string) => {
    ctx.diagnostics.push({
      code: 'time-limit',
      severity: 'warning',
      message: `Time limit of ${limits.timeMs} ms reached during ${stage}; analysis is partial`,
    });
    return { state, diagnostics: ctx.diagnostics, partial: true };
  };

  let state = initial;
  for (const stage of stages) {
    cancel.throwIfAborted();
    if (deadline.aborted) return timedOut(stage.name);
    try {
      state = await stage.run(state, ctx);
    } catch (error) {
      cancel.throwIfAborted();
      // A stage that gave up on the deadline loses its own work; earlier stages' state is kept.
      if (deadline.aborted) return timedOut(stage.name);
      throw error;
    }
  }
  cancel.throwIfAborted();
  return { state, diagnostics: ctx.diagnostics, partial: ctx.partial };
}

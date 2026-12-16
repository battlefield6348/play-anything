import type { Job, JobInput } from '../domain/types';
import { bus } from '../events';
import { withRetry } from '../lib/retry';
import type { Notifier } from './notifier';
import type { JobQueue } from './queue';

export class JobRunner {
  constructor(
    private readonly queue: JobQueue,
    private readonly notifier: Notifier,
  ) {}

  run(input: JobInput): Job {
    const job = withRetry(3, () => this.queue.push(input));
    this.notifier.notify(`queued ${job.id}`);
    bus.emit('job.queued', job);
    return job;
  }
}

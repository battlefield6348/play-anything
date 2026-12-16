import type { Job, JobInput, JobState } from '../domain/types';
import { bus } from '../events';

export class JobQueue {
  private readonly jobs = new Map<string, Job>();

  push(input: JobInput): Job {
    const job: Job = { ...input, id: String(this.jobs.size + 1), state: 'queued' };
    this.jobs.set(job.id, job);
    return job;
  }

  find(id: string): Job {
    const job = this.jobs.get(id);
    if (!job) throw new Error(`no job ${id}`);
    return job;
  }

  setState(id: string, state: JobState): Job {
    const job = this.find(id);
    job.state = state;
    bus.emit('job.state', job);
    return job;
  }

  eachState(visit: (state: JobState) => void): void {
    for (const job of this.jobs.values()) visit(job.state);
  }
}

export const queue = new JobQueue();

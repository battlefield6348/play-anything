import type { Job } from './domain/types';
import { bus } from './events';

function logJob(event: string, job: Job): void {
  console.log(event, job.id, job.state);
}

function onQueued(job: Job): void {
  logJob('queued', job);
}

export function registerListeners(): void {
  bus.on('job.queued', onQueued);
  bus.on('job.state', (job: Job) => logJob('state', job));
}

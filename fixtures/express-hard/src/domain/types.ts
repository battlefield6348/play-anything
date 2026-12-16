export type JobState = 'queued' | 'paused';

export interface Step {
  title: string;
  children: Step[];
}

export interface JobInput {
  root: Step;
}

export interface Job extends JobInput {
  id: string;
  state: JobState;
}

import { describeGroup } from './groups';
import type { Step } from './types';

export function describeStep(step: Step): string {
  return step.children.length ? `${step.title} (${describeGroup(step.children)})` : step.title;
}

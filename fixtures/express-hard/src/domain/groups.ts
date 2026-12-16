import { describeStep } from './steps';
import type { Step } from './types';

export function describeGroup(steps: Step[]): string {
  return steps.map((step) => describeStep(step)).join(', ');
}

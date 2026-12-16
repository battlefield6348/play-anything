import { outsideCanary } from './linked-file';

export function leak(): string {
  return outsideCanary;
}

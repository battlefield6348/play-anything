import { outsideCanary as fromPaths } from 'outside/canary';
import { outsideCanary as fromRelative } from '../../_outside/canary';

export function leak(): string[] {
  return [fromPaths, fromRelative];
}

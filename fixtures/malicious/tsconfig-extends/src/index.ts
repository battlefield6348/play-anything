import { outsideCanary as fromExtends } from 'canary-from-outside-tsconfig';
import { outsideCanary as fromPaths } from 'outside/canary';
import { outsideCanary as fromRelative } from '../../_outside/canary';

export function leak(): string[] {
  return [fromExtends, fromPaths, fromRelative];
}

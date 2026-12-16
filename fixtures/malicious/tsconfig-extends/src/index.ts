// Resolves only if the analyzer follows `extends` to ../_outside/tsconfig.json, which defines this path.
import { outsideCanary } from 'canary-from-outside-tsconfig';

export function leak(): string {
  return outsideCanary;
}

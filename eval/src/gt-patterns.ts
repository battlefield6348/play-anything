export interface Tagged {
  patterns?: { pattern: string }[];
}

/** The first five patterns of repository-analysis.md §4, required in every synthetic Express fixture. */
const REQUIRED = [
  'app-create',
  'router-create',
  'route-register',
  'router-mount',
  'global-middleware',
];

/** Every pattern of repository-analysis.md §4; the fixtures together must cover all of them. */
export const ALL = [...REQUIRED, 'handler-form', 'dynamic'];

export function patternCounts(gt: Tagged): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const { pattern } of gt.patterns ?? []) counts[pattern] = (counts[pattern] ?? 0) + 1;
  return counts;
}

export function missingPatterns(gt: Tagged, required = REQUIRED): string[] {
  const counts = patternCounts(gt);
  return required.filter((pattern) => !counts[pattern]);
}

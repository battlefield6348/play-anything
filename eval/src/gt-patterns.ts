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

export function patternCounts(gt: Tagged): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const { pattern } of gt.patterns ?? []) counts[pattern] = (counts[pattern] ?? 0) + 1;
  return counts;
}

export function missingPatterns(gt: Tagged): string[] {
  const counts = patternCounts(gt);
  return REQUIRED.filter((pattern) => !counts[pattern]);
}

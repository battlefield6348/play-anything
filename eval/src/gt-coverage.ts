// Counts Express patterns per synthetic fixture; fails when a fixture misses a required one.
// Reads only this repository's own ground-truth files (CR-003).
import { globSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ALL, missingPatterns, patternCounts, type Tagged } from './gt-patterns.ts';

const root = fileURLToPath(new URL('../..', import.meta.url));
const files = globSync('fixtures/express-*/ground-truth.json', { cwd: root }).sort();

let failed = files.length === 0;
if (failed) console.error('No fixtures/express-*/ground-truth.json found.');
const all: Tagged = { patterns: [] };
for (const file of files) {
  const gt = JSON.parse(readFileSync(join(root, file), 'utf8')) as Tagged;
  all.patterns?.push(...(gt.patterns ?? []));
  const missing = missingPatterns(gt);
  const counts = Object.entries(patternCounts(gt)).map(([pattern, n]) => `${pattern}=${n}`);
  console.log(`${missing.length ? '✗' : '✓'} ${file}: ${counts.join(' ')}`);
  if (missing.length) {
    failed = true;
    console.error(`    missing: ${missing.join(', ')}`);
  }
}
const uncovered = missingPatterns(all, ALL);
if (uncovered.length) {
  failed = true;
  console.error(`✗ no fixture covers: ${uncovered.join(', ')}`);
}
if (failed) process.exit(1);

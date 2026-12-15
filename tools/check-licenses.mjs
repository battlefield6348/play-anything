// License allowlist for production dependencies (docs/engineering/development-standards.md §2).
// Usage: pnpm licenses list --prod --json -r | node tools/check-licenses.mjs
import { pathToFileURL } from 'node:url';

const ALLOWED = new Set([
  'MIT',
  'ISC',
  'BSD-2-Clause',
  'BSD-3-Clause',
  'Apache-2.0',
  '0BSD',
  'Unlicense',
  'CC0-1.0',
  'Python-2.0',
  'BlueOak-1.0.0',
]);
// Conditional licenses (§2): allowed only for packages listed here after review.
// shortcut: SPDX expressions such as "(MIT OR Apache-2.0)" are not parsed and fail closed; add parsing when a real dependency needs it.
const CONDITIONAL = { 'EPL-2.0': new Set(['elkjs']), 'MPL-2.0': new Set() };

/** Returns one message per disallowed package; empty means pass. */
export function check(report) {
  const problems = [];
  for (const [license, packages] of Object.entries(report)) {
    for (const pkg of packages) {
      if (ALLOWED.has(license) || CONDITIONAL[license]?.has(pkg.name)) continue;
      problems.push(`${pkg.name}@${pkg.versions.join(',')}: ${license}`);
    }
  }
  return problems;
}

/**
 * Validates the raw `pnpm licenses list --json` output, then checks it. Throws when the input is
 * not a license report, so a failed listing (the npm script has no pipefail) can never pass.
 */
export function checkOutput(input) {
  // pnpm prints {} when there are no dependencies, so empty input means the listing failed.
  if (!input.trim())
    throw new Error('No license report on stdin (did `pnpm licenses list` fail?).');
  const report = JSON.parse(input);
  if (report === null || typeof report !== 'object' || Array.isArray(report) || 'error' in report) {
    throw new Error(`Not a license report: ${input.slice(0, 200)}`);
  }
  for (const [license, packages] of Object.entries(report)) {
    if (!Array.isArray(packages)) throw new Error(`Malformed entry for license ${license}`);
  }
  return check(report);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let input = '';
  for await (const chunk of process.stdin) input += chunk;
  let problems;
  try {
    problems = checkOutput(input);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
  if (problems.length) {
    console.error(`Disallowed licenses in production dependencies:\n  ${problems.join('\n  ')}`);
    process.exit(1);
  }
  console.log('All production dependency licenses are allowed.');
}

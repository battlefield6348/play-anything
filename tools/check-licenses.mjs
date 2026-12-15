// License allowlist for production dependencies (docs/engineering/development-standards.md §2).
// Usage: pnpm licenses list --prod --json -r | node tools/check-licenses.mjs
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
  'MPL-2.0',
]);
// Conditional licenses: allowed only for the named packages.
const CONDITIONAL = { 'EPL-2.0': new Set(['elkjs']) };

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

if (import.meta.url === `file://${process.argv[1]}`) {
  let input = '';
  for await (const chunk of process.stdin) input += chunk;
  // pnpm prints {} when there are no dependencies, so empty input means the listing failed.
  if (!input.trim()) {
    console.error('No license report on stdin (did `pnpm licenses list` fail?).');
    process.exit(1);
  }
  const problems = check(JSON.parse(input));
  if (problems.length) {
    console.error(`Disallowed licenses in production dependencies:\n  ${problems.join('\n  ')}`);
    process.exit(1);
  }
  console.log('All production dependency licenses are allowed.');
}

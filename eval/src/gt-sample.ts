// Draws the random call sites to annotate in a real repository (stdin) and prints them (stdout):
//   git -C <clone> grep -I -z -n -e '' <commit> -- <scope> | pnpm gt:sample <name> [--check]
// --check compares them with the sample recorded in eval/gt/<name>.json instead.
// Third-party source arrives only on stdin; files read are this repository's own (CR-003).
import { readFileSync } from 'node:fs';
import { text } from 'node:stream/consumers';
import { isDeepStrictEqual } from 'node:util';
import repos from '../repos.json' with { type: 'json' };
import type { GroundTruth } from './gt-schema.ts';
import { callSites, drawSample, readCorpus } from './sample.ts';

const SEED = 'gt-v1';
const SIZE = 100;

const args = process.argv.slice(2);
const repo = repos.repos.find((r) => r.name === args[0]);
if (!repo) {
  console.error('Usage: pnpm gt:sample <name in eval/repos.json> [--check] < git-grep-output');
  process.exit(1);
}
const corpus = readCorpus(await text(process.stdin), repo);
const all = [...corpus].flatMap(([file, source]) => callSites(file, source));
const sample = drawSample(all, SEED, SIZE);

if (args.includes('--check')) {
  const file = new URL(`../gt/${repo.name}.json`, import.meta.url);
  const recorded = (JSON.parse(readFileSync(file, 'utf8')) as GroundTruth).sample ?? [];
  const sites = recorded.map(({ file, line, col, callee }) => ({ file, line, col, callee }));
  if (!isDeepStrictEqual(sites, sample)) {
    console.error(`✗ eval/gt/${repo.name}.json does not hold the sample drawn from this input.`);
    process.exit(1);
  }
  console.log(`✓ ${repo.name}: same ${sample.length} of ${all.length} call sites`);
} else {
  console.log(JSON.stringify(sample, null, 2));
}

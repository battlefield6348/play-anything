// Scores analyzer output (stdin) against one ground truth and prints a report (stdout):
//   pnpm eval express-basic [--json] < prediction.json
// Reads only this repository's own ground-truth files (CR-003); everything else is stdin/stdout.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { text } from 'node:stream/consumers';
import { fileURLToPath } from 'node:url';
import { gtErrors, type GroundTruth } from './gt-schema.ts';
import { predictionErrors, type Prediction } from './prediction.ts';
import { toMarkdown } from './report.ts';
import { score } from './score.ts';

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

function parse(label: string, json: string, check: (data: unknown) => string[]): unknown {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch (error) {
    fail(`${label} is not JSON: ${(error as Error).message}`);
  }
  const errors = check(data);
  if (errors.length) fail(`${label} is invalid:\n  ${errors.join('\n  ')}`);
  return data;
}

const args = process.argv.slice(2);
const [name, ...extra] = args.filter((a) => a !== '--json');
if (!name || extra.length || !/^[\w-]+$/.test(name)) {
  fail('Usage: pnpm eval <ground-truth name> [--json] < prediction.json');
}
const root = fileURLToPath(new URL('../..', import.meta.url));
const file = [`fixtures/${name}/ground-truth.json`, `eval/gt/${name}.json`]
  .map((path) => join(root, path))
  .find((path) => existsSync(path));
if (!file) fail(`No ground truth named ${name}.`);

const gt = parse('Ground truth', readFileSync(file, 'utf8'), gtErrors) as GroundTruth;
const prediction = parse('Prediction', await text(process.stdin), predictionErrors) as Prediction;
const result = score(gt, prediction);
console.log(args.includes('--json') ? JSON.stringify(result, null, 2) : toMarkdown(result));

// Validates every ground-truth file in the repository against eval/gt.schema.json.
// Dev tooling: reads only this repository's own files (fs allowed in eval/src/gt-*.ts, CR-003).
import { globSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gtErrors } from './gt-schema.ts';

const root = fileURLToPath(new URL('../..', import.meta.url));
const files = globSync(['fixtures/*/ground-truth.json', 'eval/gt/*.json'], { cwd: root }).sort();

let failed = 0;
for (const file of files) {
  let errors: string[];
  try {
    errors = gtErrors(JSON.parse(readFileSync(join(root, file), 'utf8')));
  } catch (error) {
    errors = [error instanceof Error ? error.message : String(error)];
  }
  if (errors.length) {
    failed++;
    console.error(`✗ ${file}\n    ${errors.join('\n    ')}`);
  } else {
    console.log(`✓ ${file}`);
  }
}
console.log(`${files.length - failed}/${files.length} ground-truth files valid.`);
if (failed || files.length === 0) process.exit(1);

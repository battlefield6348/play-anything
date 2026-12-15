import { Ajv2020 } from 'ajv/dist/2020.js';
import schema from '../gt.schema.json' with { type: 'json' };

// strictRequired flags `required` inside if/then/else subschemas whose properties live on the parent.
const ajv = new Ajv2020({ allErrors: true, strict: true, strictRequired: false });
const validate = ajv.compile(schema);

interface WithSymbols {
  symbols: { range: [number, number] }[];
}

/** Returns human-readable errors as `<instancePath> <message>`; empty means the ground truth is valid. */
export function gtErrors(data: unknown): string[] {
  if (!validate(data)) {
    return (validate.errors ?? []).map((e) => `${e.instancePath || '/'} ${e.message ?? 'invalid'}`);
  }
  // Checks JSON Schema cannot express.
  return (data as unknown as WithSymbols).symbols.flatMap(({ range: [start, end] }, i) =>
    start > end ? [`/symbols/${i}/range start ${start} is after end ${end}`] : [],
  );
}

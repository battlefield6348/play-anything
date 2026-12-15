import { Ajv2020 } from 'ajv/dist/2020.js';
import schema from '../gt.schema.json' with { type: 'json' };

const ajv = new Ajv2020({ allErrors: true, strict: true, strictRequired: false });
const validate = ajv.compile(schema);

/** Returns human-readable schema errors; empty means the ground truth is valid. */
export function gtErrors(data: unknown): string[] {
  if (validate(data)) return [];
  return (validate.errors ?? []).map((e) => `${e.instancePath || '/'} ${e.message ?? 'invalid'}`);
}

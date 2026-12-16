import { Ajv2020 } from 'ajv/dist/2020.js';
import schema from '../prediction.schema.json' with { type: 'json' };

const ajv = new Ajv2020({
  allErrors: true,
  strict: true,
  strictRequired: false,
  strictTypes: false,
});
const validate = ajv.compile(schema);

export type Confidence = 'confirmed' | 'inferred';

/** The part of the IR the harness reads; see prediction.schema.json. */
export interface Prediction {
  nodes: {
    id: string;
    kind: string;
    location?: { file: string; startLine: number; endLine: number };
    method?: string;
    path?: string;
  }[];
  edges: {
    kind: string;
    from: string;
    to: string;
    confidence: string;
    order?: number;
    evidence?: { location: { file: string; startLine: number; startCol: number } }[];
  }[];
}

export function predictionErrors(data: unknown): string[] {
  if (validate(data)) return [];
  return (validate.errors ?? []).map((e) => `${e.instancePath || '/'} ${e.message ?? 'invalid'}`);
}

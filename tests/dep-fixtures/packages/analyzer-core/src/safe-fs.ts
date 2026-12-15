// Allowed: SafeFs is the only fs importer.
import { readFileSync } from 'node:fs';
export const r = readFileSync;

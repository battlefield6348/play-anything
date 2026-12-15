// Deliberate violation: direct fs access outside SafeFs.
import { readFileSync } from 'node:fs';
import * as fs from 'fs';

export const a = readFileSync;
export const b = fs;
export const c = import('node:fs/promises');
export const d = import(`node:fs`);
export { createRequire } from 'node:module';
export const e = process.getBuiltinModule('node:fs');

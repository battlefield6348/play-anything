// Deliberate violation: subprocess outside cli/src/git.ts.
import { execSync } from 'node:child_process';

export const run = execSync;
export const later = import('child_process');
export const viaBuiltin = process.getBuiltinModule('node:child_process');

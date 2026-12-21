import { defineConfig } from 'vitest/config';

// Tests load other workspace packages from src, like typecheck (tsconfig customConditions), so no build is needed.
const conditions = ['source', 'module', 'node', 'development|production'];
export default defineConfig({ resolve: { conditions }, ssr: { resolve: { conditions } } });

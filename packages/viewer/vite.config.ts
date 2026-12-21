import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// The app goes to dist/app (dist/ itself holds tsc's output); `source` reads model from src.
export default defineConfig({
  plugins: [react()],
  base: './',
  resolve: { conditions: ['source'] },
  build: { outDir: 'dist/app', emptyOutDir: true },
});

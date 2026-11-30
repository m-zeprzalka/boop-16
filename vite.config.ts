import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import { findPages } from './vite.pages';

const root = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  base: '/kiroween-2026/',
  build: {
    rollupOptions: { input: findPages(root) },
  },
  test: {
    include: ['tests/**/*.test.ts'],
  },
});

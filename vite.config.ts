import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import { pwaPlugin } from './skeleton/pwa/vite-plugin';
import { findPages } from './vite.pages';

const root = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  base: '/kiroween-2026/',
  plugins: [pwaPlugin()],
  build: {
    rollupOptions: { input: findPages(root) },
  },
  test: {
    include: ['tests/**/*.test.ts'],
  },
});

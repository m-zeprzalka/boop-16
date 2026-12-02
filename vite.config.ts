import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import { facePlugin } from './skeleton/face/vite-plugin';
import { fontPlugin } from './skeleton/font/vite-plugin';
import { pwaPlugin } from './skeleton/pwa/vite-plugin';
import { findPages } from './vite.pages';

const root = dirname(fileURLToPath(import.meta.url));

/**
 * The path the site is served under: the domain root (`/`), as on Vercel
 * (https://boop-16.vercel.app). `BASE_PATH` sets another one for a host that
 * serves the site from a sub-folder (for example `/boop-16/` on GitHub Pages);
 * vercel.json sets `/` explicitly. The manifest, the service worker scope and
 * every page's asset URLs follow it.
 */
function basePath(): string {
  const explicit = process.env.BASE_PATH?.trim();
  if (explicit !== undefined && explicit !== '') {
    const withLead = explicit.startsWith('/') ? explicit : `/${explicit}`;
    return withLead.endsWith('/') ? withLead : `${withLead}/`;
  }
  return '/';
}

export default defineConfig({
  base: basePath(),
  plugins: [fontPlugin(), facePlugin(), pwaPlugin()],
  build: {
    rollupOptions: { input: findPages(root) },
  },
  test: {
    include: ['tests/**/*.test.ts'],
    // A few property and invariant runs play whole games; on a busy CI machine they need more than 5 s.
    testTimeout: 30_000,
  },
});

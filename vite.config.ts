import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import { facePlugin } from './skeleton/face/vite-plugin';
import { fontPlugin } from './skeleton/font/vite-plugin';
import { pwaPlugin } from './skeleton/pwa/vite-plugin';
import { findPages } from './vite.pages';

const root = dirname(fileURLToPath(import.meta.url));

/**
 * The path the site is served under. GitHub Pages serves the repo at
 * `/kiroween-2026/`; Vercel (and any host that serves the site at the domain
 * root) needs `/`. `BASE_PATH` sets it explicitly (vercel.json does that);
 * otherwise a Vercel build (`VERCEL` is set) uses `/`, everything else the
 * GitHub Pages path. The manifest, the service worker scope and every page's
 * asset URLs follow it.
 */
function basePath(): string {
  const explicit = process.env.BASE_PATH?.trim();
  if (explicit !== undefined && explicit !== '') {
    const withLead = explicit.startsWith('/') ? explicit : `/${explicit}`;
    return withLead.endsWith('/') ? withLead : `${withLead}/`;
  }
  return process.env.VERCEL ? '/' : '/kiroween-2026/';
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

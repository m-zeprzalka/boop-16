import { existsSync, readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { findPages } from '../../vite.pages';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

describe('vite page discovery', () => {
  const pages = findPages(root);
  const values = Object.values(pages);

  it('includes the root page and debug.html', () => {
    expect(values).toContain(resolve(root, 'index.html'));
    expect(values).toContain(resolve(root, 'debug.html'));
  });

  it('includes every apps/*/index.html present', () => {
    const appsDir = resolve(root, 'apps');
    const expected = readdirSync(appsDir, { withFileTypes: true })
      .filter((e) => e.isDirectory() && existsSync(resolve(appsDir, e.name, 'index.html')))
      .map((e) => resolve(appsDir, e.name, 'index.html'));
    for (const html of expected) {
      expect(values).toContain(html);
    }
  });
});

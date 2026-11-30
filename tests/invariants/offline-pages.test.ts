import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { precacheList } from '../../skeleton/pwa/service-worker';
import { findPages } from '../../vite.pages';

/**
 * Offline invariants (pwa-offline Requirements 3 and 5). Every page Vite builds
 * (the console, debug.html and every apps/<id>/index.html, found the same way
 * as the build finds them) registers the service worker from its entry script
 * through the public API, and is in the precache list. A new cartridge folder
 * is covered with no test change.
 */

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const PAGES = Object.values(findPages(ROOT));
const MODULE_SCRIPT = /<script\s+type="module"\s+src="([^"]+)"/g;

/** Strips block and line comments so prose mentions do not count. */
function code(file: string): string {
  return readFileSync(file, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');
}

/** The entry scripts of a page: `/x.ts` from the project root, `./x.ts` next to the page. */
function entryScripts(page: string): string[] {
  const html = readFileSync(page, 'utf8');
  return [...html.matchAll(MODULE_SCRIPT)].map((m) => {
    const src = m[1] as string;
    return src.startsWith('/') ? resolve(ROOT, `.${src}`) : resolve(dirname(page), src);
  });
}

describe('offline pages', () => {
  it('finds the console, debug.html and at least four game pages', () => {
    const names = PAGES.map((p) => relative(ROOT, p).split('\\').join('/'));
    expect(names).toContain('index.html');
    expect(names).toContain('debug.html');
    expect(names.filter((n) => /^apps\/[^/]+\/index\.html$/.test(n)).length).toBeGreaterThanOrEqual(4);
  });

  for (const page of PAGES) {
    const name = relative(ROOT, page).split('\\').join('/');
    it(`${name} registers the service worker from its entry script, through the public API`, () => {
      const scripts = entryScripts(page);
      expect(scripts.length, name).toBeGreaterThan(0);
      const registering = scripts.filter((file) => {
        expect(existsSync(file), file).toBe(true);
        const src = code(file);
        return (
          /\bregisterServiceWorker\(\s*\)/.test(src) &&
          /import\s*\{[^}]*\bregisterServiceWorker\b[^}]*\}\s*from\s*['"][./]*(\.\.\/)*skeleton\/src\/index['"]/.test(src)
        );
      });
      expect(registering.length, name).toBeGreaterThan(0);
    });
  }

  it('every page is in the precache list, as the build names it', () => {
    const built = PAGES.map((p) => relative(ROOT, p).split('\\').join('/'));
    const list = precacheList(built);
    for (const page of built) expect(list).toContain(page);
  });
});

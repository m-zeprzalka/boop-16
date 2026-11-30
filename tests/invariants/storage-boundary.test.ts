import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Storage boundary (Requirements 7.8, 7.9, 7.10, 14.1, 14.5, 14.13).
 *
 * Only the settings store may persist anything, and it receives its storage
 * object from the caller. The global `localStorage` is named only in boot.ts.
 */

const SRC = 'skeleton/src';

function listTs(path: string): string[] {
  if (statSync(path).isFile()) return path.endsWith('.ts') ? [path] : [];
  return readdirSync(path).flatMap((n) => listTs(join(path, n)));
}

/** Strips block and line comments so prose mentions do not count. */
function code(file: string): string {
  return readFileSync(file, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');
}

const STORAGE = /\b(localStorage|sessionStorage)\b|document\.cookie/;
const PHASER_IMPORT = /(import|export)[^;]*from\s*['"]phaser['"]|import\s*\(\s*['"]phaser['"]\s*\)/;
/**
 * DOM globals checked in pure modules. `globalThis.x` is not matched on purpose,
 * and adapters are excluded from this check: they are thin wrappers that
 * resolve browser APIs lazily (e.g. `navigator.mediaDevices` inside start()).
 */
const DOM_GLOBAL = /(^|[^.\w$])(document|window|navigator)\./;

const PURE_FILES = [
  ...listTs(`${SRC}/engine`),
  ...listTs(`${SRC}/settings`),
  ...listTs(`${SRC}/session`),
  ...listTs(`${SRC}/i18n`),
  ...['scanner', 'shell-flow', 'discovery', 'manifest-validator', 'panel-reducer',
    'signal-gate', 'calibration-wizard', 'signal-dispatch', 'console-controller']
    .map((n) => `${SRC}/console/${n}.ts`)
    .filter((f) => { try { return statSync(f).isFile(); } catch { return false; } }),
];

describe('storage boundary', () => {
  it('engine, adapters and debug.ts never touch localStorage, sessionStorage or cookies', () => {
    const files = [...listTs(`${SRC}/engine`), ...listTs(`${SRC}/adapters`), 'debug.ts'];
    expect(files.length).toBeGreaterThan(3);
    for (const f of files) expect(code(f), f).not.toMatch(STORAGE);
  });

  it('settings store does not reference global storage (storage is passed in)', () => {
    expect(code(`${SRC}/settings/settings-store.ts`)).not.toMatch(STORAGE);
  });

  it('no module under skeleton/src except boot.ts mentions window.localStorage', () => {
    for (const f of listTs(SRC)) {
      if (f.endsWith('console/boot.ts')) continue;
      expect(code(f), f).not.toMatch(/window\.localStorage/);
    }
  });

  it('pure modules import no Phaser and use no DOM globals', () => {
    expect(PURE_FILES.length).toBeGreaterThan(10);
    for (const f of PURE_FILES) {
      const src = code(f);
      expect(src, f).not.toMatch(PHASER_IMPORT);
      expect(src, f).not.toMatch(DOM_GLOBAL);
    }
  });
});

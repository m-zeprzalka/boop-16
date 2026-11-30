import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { findPages } from '../../vite.pages';

// Structure and privacy scan (Requirements 2.3, 13.4, 13.5, 14.5, 14.8, 15.2-15.5).
// Storage names (localStorage, cookies) are covered by tests/invariants/storage-boundary.test.ts.

const SRC = 'skeleton/src';

function listTs(path: string): string[] {
  if (statSync(path).isFile()) return path.endsWith('.ts') ? [path] : [];
  return readdirSync(path).flatMap((n) => listTs(join(path, n)));
}

function code(file: string): string {
  return readFileSync(file, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');
}

const ENGINE = listTs(`${SRC}/engine`);
const ADAPTERS = listTs(`${SRC}/adapters`);

describe('engine structure', () => {
  it('imports no Phaser', () => {
    expect(ENGINE.length).toBeGreaterThan(0);
    for (const f of ENGINE) {
      expect(code(f), f).not.toMatch(/from\s*['"]phaser['"]|import\s*\(\s*['"]phaser['"]\s*\)/);
    }
  });

  it('uses no DOM globals', () => {
    for (const f of ENGINE) {
      expect(code(f), f).not.toMatch(
        /(^|[^.\w$])(document|window|navigator|performance|localStorage|requestAnimationFrame|setTimeout|setInterval)\b/,
      );
    }
  });
});

describe('type safety', () => {
  it('uses no `any` in engine and adapters', () => {
    for (const f of [...ENGINE, ...ADAPTERS]) {
      expect(code(f), f).not.toMatch(/:\s*any\b|\bas\s+any\b|<any>|Array<any>|any\[\]/);
    }
  });
});

describe('privacy', () => {
  it('has no network calls in engine, adapters and debug.ts', () => {
    for (const f of [...ENGINE, ...ADAPTERS, 'debug.ts']) {
      expect(code(f), f).not.toMatch(
        /\b(fetch|XMLHttpRequest|WebSocket|sendBeacon|MediaRecorder|EventSource)\b/,
      );
    }
  });
});

describe('findPages', () => {
  it('includes debug.html and every apps/*/index.html', () => {
    const root = resolve('.');
    const pages = findPages(root);
    expect(Object.values(pages)).toContain(resolve(root, 'debug.html'));
    const apps = readdirSync(resolve(root, 'apps'), { withFileTypes: true })
      .filter((e) => e.isDirectory())
      .map((e) => resolve(root, 'apps', e.name, 'index.html'))
      .filter((p) => {
        try { return statSync(p).isFile(); } catch { return false; }
      });
    for (const html of apps) expect(Object.values(pages)).toContain(html);
  });
});

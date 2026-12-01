import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findPages } from '../../vite.pages';

/**
 * Screenshot harness boundary (Requirements 16.1, 16.3; ghost-hop Requirement 20.8).
 *
 * Static checks only, no browser is started: scripts/screenshots.mjs takes the
 * Chromium and playwright-core paths from the environment, commits no
 * machine-specific path, installs nothing, and stays out of package.json, the
 * Vite pages and the type-checked build. .gitignore hides .screenshots/ and
 * never hides .kiro. The GHOST HOP scenario drives time with the Playwright
 * clock and reaches its states only through the settings link and signals,
 * with no debug URL parameter.
 */

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const read = (path: string): string => readFileSync(resolve(ROOT, path), 'utf8');

const SCRIPT_PATH = 'scripts/screenshots.mjs';
const script = read(SCRIPT_PATH);

interface PackageJson {
  scripts?: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
}

/** Non-empty, non-comment .gitignore patterns (negations dropped: they un-ignore). */
function gitignorePatterns(): string[] {
  return read('.gitignore')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== '' && !line.startsWith('#') && !line.startsWith('!'));
}

/** True when a simple gitignore glob (`*`, `?`, leading or trailing `/`) matches the name. */
function globMatches(pattern: string, name: string): boolean {
  const body = pattern.replace(/^\//, '').replace(/\/$/, '');
  const source = body
    .split('')
    .map((c) => (c === '*' ? '[^/]*' : c === '?' ? '[^/]' : c.replace(/[.+^${}()|[\]\\]/g, '\\$&')))
    .join('');
  return new RegExp(`^${source}$`).test(name);
}

/** The string items of the array literal assigned to `const <name> = [...]` in the script. */
function arrayLiteral(name: string): string[] {
  const match = new RegExp(`const ${name} = \\[([^\\]]*)\\]`).exec(script);
  expect(match, name).not.toBeNull();
  return [...(match?.[1] ?? '').matchAll(/'([^']*)'/g)].map((m) => m[1] ?? '');
}

describe('screenshot harness', () => {
  it('reads the Chromium and playwright-core paths from the environment', () => {
    expect(script).toMatch(/process\.env\.SK_CHROMIUM_PATH\b/);
    expect(script).toMatch(/process\.env\.SK_PLAYWRIGHT_CORE\b/);
    expect(script).toMatch(/process\.env\.PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD\s*=\s*['"]1['"]/);
    expect(script).toMatch(/executablePath\s*:\s*chromiumPath\b/);
  });

  it('contains no machine-specific absolute path (comments included)', () => {
    const forbidden = [
      /\/home\//,
      /\/Users\//,
      /\/root\//,
      /\b[A-Za-z]:[\\/]/,
      /~\/\./,
      /ms-playwright/,
    ];
    for (const pattern of forbidden) expect(script, String(pattern)).not.toMatch(pattern);
  });

  it('installs nothing and spawns no process', () => {
    const forbidden = [
      /\b(npm|pnpm|yarn|bun)\s+(i|install|add)\b/,
      /\bnpx\b/,
      /playwright\s+install/,
      /\b(apt|apt-get|brew|pip|pip3)\s+install\b/,
      /child_process/,
    ];
    for (const pattern of forbidden) expect(script, String(pattern)).not.toMatch(pattern);
  });

  it('package.json has no playwright dependency and no script running the harness', () => {
    const pkg = JSON.parse(read('package.json')) as PackageJson;
    const groups = [pkg.dependencies, pkg.devDependencies, pkg.optionalDependencies, pkg.peerDependencies];
    const names = groups.flatMap((g) => Object.keys(g ?? {}));
    expect(names.length).toBeGreaterThan(0);
    for (const name of names) expect(name).not.toMatch(/playwright/);
    for (const [name, command] of Object.entries(pkg.scripts ?? {})) {
      expect(command, name).not.toMatch(/screenshots|scripts\//);
    }
  });

  it('package-lock.json installs no playwright package', () => {
    const lock = JSON.parse(read('package-lock.json')) as { packages?: Record<string, unknown> };
    const installed = Object.keys(lock.packages ?? {});
    expect(installed.length).toBeGreaterThan(0);
    for (const key of installed) expect(key).not.toMatch(/(^|\/)node_modules\/playwright(-core)?$/);
  });

  it('is not a Vite page and not part of the build or the type-check', () => {
    const pages = Object.values(findPages(ROOT));
    expect(pages.length).toBeGreaterThan(0);
    for (const page of pages) {
      expect(relative(ROOT, page).split(sep)[0], page).not.toBe('scripts');
    }
    expect(read('vite.config.ts')).not.toMatch(/scripts|screenshots/);
    expect(read('vite.pages.ts')).not.toMatch(/scripts|screenshots/);
    const tsconfig = JSON.parse(read('tsconfig.json')) as { include?: string[] };
    for (const entry of tsconfig.include ?? []) expect(entry).not.toMatch(/^(\.\/)?scripts\b/);
  });

  it('.gitignore ignores .screenshots/ and never .kiro', () => {
    const patterns = gitignorePatterns();
    expect(patterns.some((p) => p === '.screenshots/' || p === '/.screenshots/')).toBe(true);
    for (const p of patterns) {
      expect(p, p).not.toMatch(/\.kiro/);
      expect(globMatches(p, '.kiro'), p).toBe(false);
    }
  });

  it('lists the GHOST HOP scenario screens, selectable like the rest, for ghost-hop only', () => {
    const ghScreens = ['gh-start', 'gh-hop', 'gh-wave', 'gh-scroll', 'gh-celebration', 'gh-completion', 'gh-reveal'];
    expect(arrayLiteral('GH_SCREENS')).toEqual(ghScreens);
    expect(script).toMatch(/const ALL_SCREENS = \[[^\]]*\.\.\.GH_SCREENS[,\]]/);
    expect(arrayLiteral('GH_REVEALS')).toEqual(['numbers', 'letters', 'animals']);
    expect(script).toMatch(/const GH_GAME = 'ghost-hop'/);
    for (const screen of ghScreens) expect(script, screen).toContain(screen);
  });

  it('lists the CANDLE KEEPER scenario screens, selectable like the rest, for candle-keeper only (candle-keeper 20.9)', () => {
    const ckScreens = [
      'ck-start',
      'ck-holding',
      'ck-full',
      'ck-float',
      'ck-rest',
      'ck-scroll',
      'ck-celebration',
      'ck-completion',
      'ck-summary',
      'ck-reveal',
    ];
    expect(arrayLiteral('CK_SCREENS')).toEqual(ckScreens);
    expect(script).toMatch(/const ALL_SCREENS = \[[^\]]*\.\.\.CK_SCREENS[,\]]/);
    expect(arrayLiteral('CK_REVEALS')).toEqual(['numbers', 'letters', 'animals']);
    expect(script).toMatch(/const CK_GAME = 'candle-keeper'/);
    for (const screen of ckScreens) expect(script, screen).toContain(screen);
    // Holds are made by holding Space across the virtual clock.
    expect(script).toMatch(/keyboard\.down\('Space'\)/);
    expect(script).toMatch(/keyboard\.up\('Space'\)/);
  });

  it('lists the MUSIC BOX scenario screens, selectable like the rest, for music-box only (music-box 9.3)', () => {
    const mbScreens = ['mb-start', 'mb-phrase', 'mb-queue', 'mb-finale', 'mb-completion'];
    expect(arrayLiteral('MB_SCREENS')).toEqual(mbScreens);
    expect(script).toMatch(/const ALL_SCREENS = \[[^\]]*\.\.\.MB_SCREENS[,\]]/);
    expect(script).toMatch(/const MB_GAME = 'music-box'/);
    for (const screen of mbScreens) expect(script, screen).toContain(screen);
  });

  it('lists the PUMPKIN CATCH scenario screens, selectable like the rest, for pumpkin-catch only (pumpkin-catch 7.1)', () => {
    const pcScreens = ['pc-start', 'pc-in-window', 'pc-miss-bounce', 'pc-catch', 'pc-wait'];
    expect(arrayLiteral('PC_SCREENS')).toEqual(pcScreens);
    expect(script).toMatch(/const ALL_SCREENS = \[[^\]]*\.\.\.PC_SCREENS[,\]]/);
    expect(script).toMatch(/const PC_GAME = 'pumpkin-catch'/);
    for (const screen of pcScreens) expect(script, screen).toContain(screen);
  });

  it('drives the scenario with the Playwright clock, installed before the page loads', () => {
    expect(script).toMatch(/\.clock\.install\(\)[\s\S]{0,200}?\.goto\(/);
    expect(script).toMatch(/\.clock\.pauseAt\(/);
    expect(script).toMatch(/\.clock\.runFor\(/);
  });

  it('sets state only through the encoded settings link (no debug URL parameter)', () => {
    const queries = [...script.matchAll(/\?\$\{([^}]*)\}/g)].map((m) => m[1] ?? '');
    expect(queries.length).toBeGreaterThan(0);
    for (const query of queries) expect(query).toMatch(/^codec\.encodeConsoleSettings\(/);
    expect(script).not.toMatch(/[?&][A-Za-z_]+=/);
  });
});

import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import * as api from '../../skeleton/src/index';

/**
 * Art boundary (Requirements 1.3, 15.5, 15.6; ghost-hop 16.1, 21.5; candle-keeper 1.4, 21.1, 21.5).
 *
 * The art token modules and the shared game-art module are pure: no Phaser,
 * no DOM. So are the Ghost Hop and Candle Keeper logic modules. The public API exports them but not the
 * Phaser texture factory or the DOM heading blitter. The brand text is
 * written only in brand.ts.
 */

const SRC = 'skeleton/src';
const ART = `${SRC}/console/art`;
const GAME_ART = `${SRC}/art`;
const GHOST_HOP_LOGIC = 'apps/ghost-hop/logic.ts';
const CANDLE_KEEPER_LOGIC = 'apps/candle-keeper/logic.ts';
const CANDLE_KEEPER_ART = [`${GAME_ART}/candle-keeper-tiles.ts`, `${GAME_ART}/candle-layout.ts`];
const BRAND_FILE = `${SRC}/console/brand.ts`;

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

const PHASER_IMPORT = /(import|export)[^;]*from\s*['"]phaser['"]|import\s*\(\s*['"]phaser['"]\s*\)|require\s*\(\s*['"]phaser['"]\s*\)/;
/** Dotted access to the browser globals (a local named `window` is allowed). */
const DOM_GLOBAL = /(^|[^.\w$])(document|window|navigator)\./;
/** DOM-only names that a pure module has no reason to mention. */
const DOM_NAME =
  /\b(document|globalThis|HTML\w*Element|CanvasRenderingContext2D|OffscreenCanvas|ImageData|requestAnimationFrame|matchMedia|getComputedStyle|localStorage|sessionStorage)\b/;
/** Every module specifier a file imports or re-exports (static and dynamic). */
const SPECIFIER = /(?:\bfrom\s*|\bimport\s*\(?\s*)['"]([^'"]+)['"]/g;

function specifiers(src: string): string[] {
  return [...src.matchAll(SPECIFIER)].map((m) => m[1] as string);
}

function expectPure(file: string): void {
  const src = code(file);
  expect(src, file).not.toMatch(PHASER_IMPORT);
  expect(src, file).not.toMatch(DOM_GLOBAL);
  expect(src, file).not.toMatch(DOM_NAME);
}

describe('art boundary', () => {
  it('art modules import no Phaser and use no DOM globals', () => {
    const files = listTs(ART);
    for (const name of ['palette', 'font', 'sprites', 'layout', 'motion']) {
      expect(files, name).toContain(join(ART, `${name}.ts`));
    }
    for (const f of files) expectPure(f);
  });

  it('the shared game-art module skeleton/src/art/ imports no Phaser and uses no DOM', () => {
    const files = listTs(GAME_ART);
    for (const name of ['game-palette', 'ghost', 'night-world', 'scene-layout', 'candle-keeper-tiles', 'candle-layout', 'index']) {
      expect(files, name).toContain(join(GAME_ART, `${name}.ts`));
    }
    for (const f of files) {
      expectPure(f);
      // Only its own files, the pure console art and the cartridge types; never the DOM or Phaser side.
      for (const spec of specifiers(code(f))) {
        expect(spec.startsWith('./') || spec.startsWith('../console/art/') || spec === '../cartridge', `${f}: ${spec}`).toBe(true);
      }
    }
  });

  it('the Ghost Hop logic imports no Phaser and uses no DOM', () => {
    expectPure(GHOST_HOP_LOGIC);
    for (const spec of specifiers(code(GHOST_HOP_LOGIC))) {
      expect(spec === '../../skeleton/src/index' || spec.startsWith('./'), `${GHOST_HOP_LOGIC}: ${spec}`).toBe(true);
    }
  });

  it('the Candle Keeper art files import no Phaser and use no DOM (candle-keeper 21.5)', () => {
    for (const f of CANDLE_KEEPER_ART) {
      expectPure(f);
      for (const spec of specifiers(code(f))) {
        expect(spec.startsWith('./') || spec.startsWith('../console/art/') || spec === '../cartridge', `${f}: ${spec}`).toBe(true);
      }
    }
  });

  it('the Candle Keeper logic imports no Phaser and uses no DOM, only the public API (candle-keeper 1.4, 21.1, 21.5)', () => {
    expectPure(CANDLE_KEEPER_LOGIC);
    const specs = specifiers(code(CANDLE_KEEPER_LOGIC));
    expect(specs.length).toBeGreaterThan(0);
    for (const spec of specs) {
      expect(spec === '../../skeleton/src/index' || spec.startsWith('./'), `${CANDLE_KEEPER_LOGIC}: ${spec}`).toBe(true);
    }
  });

  it('index.ts exports the art names', () => {
    for (const name of [
      'PALETTE', 'computeLayout', 'wrapText', 'rasterizeText', 'SPRITES', 'GHOST', 'frameAt',
      'GAME_PALETTE', 'HD_GHOST', 'NIGHT_WORLD', 'GAME_ANIMATIONS', 'rowLayout', 'revealAt',
      'CANDLE_KEEPER_TILES', 'CANDLE_KEEPER_ANIMS', 'CANDLE_KEEPER_METRICS', 'WICK_ANCHOR',
      'RING_SEGMENTS', 'ringSegmentPositions', 'ringSegmentsLit',
    ]) {
      expect((api as Record<string, unknown>)[name], name).toBeDefined();
    }
  });

  it('index.ts does not reference texture-factory or heading-blitter', () => {
    const src = readFileSync(`${SRC}/index.ts`, 'utf8');
    expect(src).not.toMatch(/texture-factory/);
    expect(src).not.toMatch(/heading-blitter/);
  });

  it('"OLINEK-16BIT" is written only in brand.ts among skeleton/src and apps .ts files', () => {
    expect(readFileSync(BRAND_FILE, 'utf8')).toContain('OLINEK-16BIT');
    const files = [...listTs(SRC), ...listTs('apps')].filter((f) => f !== join(BRAND_FILE));
    expect(files.length).toBeGreaterThan(20);
    for (const f of files) expect(readFileSync(f, 'utf8'), f).not.toContain('OLINEK-16BIT');
  });
});

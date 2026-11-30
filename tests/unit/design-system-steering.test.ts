import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DAY_PALETTE, HIGH_CONTRAST, PALETTE } from '../../skeleton/src/console/art/palette';
import { GLYPH_H, GLYPH_W } from '../../skeleton/src/console/art/font';
import { GAME_DAY_PALETTE, GAME_HIGH_CONTRAST, GAME_PALETTE } from '../../skeleton/src/art/game-palette';

/** The design-system steering file documents the real art tokens (Requirements 13, 19.7). */

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const TEXT = readFileSync(resolve(ROOT, '.kiro/steering/design-system.md'), 'utf8');
const TECH = readFileSync(resolve(ROOT, '.kiro/steering/tech.md'), 'utf8');
const RULES = readFileSync(resolve(ROOT, '.kiro/steering/one-signal-rules.md'), 'utf8');
const HOLD_WORDING = 'accepted presses, or accepted holds in a hold game';

/** The text of one `## heading` section, up to the next `## ` heading. */
function section(text: string, heading: string): string {
  const start = text.indexOf(`## ${heading}\n`);
  if (start < 0) return '';
  const end = text.indexOf('\n## ', start + 3);
  return end < 0 ? text.slice(start) : text.slice(start, end);
}

function frontMatter(text: string): string {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/.exec(text);
  return match?.[1] ?? '';
}

describe('design-system steering file', () => {
  it('starts with fileMatch front matter covering all five patterns', () => {
    const fm = frontMatter(TEXT);
    expect(fm).toMatch(/^inclusion:\s*fileMatch\s*$/m);
    const line = /^fileMatchPattern:\s*(\[.*\])\s*$/m.exec(fm);
    expect(line).not.toBeNull();
    const patterns = JSON.parse(line?.[1] ?? '[]') as unknown;
    expect(patterns).toEqual([
      'apps/**',
      'skeleton/src/console/**',
      'skeleton/src/art/**',
      'index.html',
      'debug.html',
    ]);
  });

  it('lists every PALETTE and HIGH_CONTRAST hex', () => {
    const lower = TEXT.toLowerCase();
    for (const [token, hex] of [...Object.entries(PALETTE), ...Object.entries(HIGH_CONTRAST)]) {
      expect(lower, `${token} ${hex}`).toContain(hex.toLowerCase());
    }
  });

  it('lists every DAY_PALETTE hex (the day look of the room)', () => {
    const lower = TEXT.toLowerCase();
    for (const [token, hex] of Object.entries(DAY_PALETTE)) expect(lower, `${token} ${hex}`).toContain(hex.toLowerCase());
  });

  it('lists every GAME_PALETTE and GAME_HIGH_CONTRAST hex', () => {
    const lower = TEXT.toLowerCase();
    for (const [token, hex] of [...Object.entries(GAME_PALETTE), ...Object.entries(GAME_HIGH_CONTRAST)]) {
      expect(lower, `${token} ${hex}`).toContain(hex.toLowerCase());
    }
  });

  it('lists every GAME_DAY_PALETTE hex and the day look (ghost-hop 23.1)', () => {
    const lower = TEXT.toLowerCase();
    for (const [token, hex] of Object.entries(GAME_DAY_PALETTE)) {
      expect(lower, `${token} ${hex}`).toContain(hex.toLowerCase());
    }
    const art = section(TEXT, 'Game art');
    expect(art).toContain('GAME_DAY_PALETTE');
    expect(art).toContain('DAY_WORLD');
    expect(art).toMatch(/High contrast wins over the day/);
  });

  it('states the real kiro8 cell size', () => {
    expect(/GLYPH_W = (\d+)/.exec(TEXT)?.[1]).toBe(String(GLYPH_W));
    expect(/GLYPH_H = (\d+)/.exec(TEXT)?.[1]).toBe(String(GLYPH_H));
  });

  it('has a Candle Keeper note naming lift, shield and the Wick_Anchor (candle-keeper 19.1, 19.2)', () => {
    const art = section(TEXT, 'Game art');
    expect(art).toContain('CANDLE_KEEPER_TILES');
    expect(art).toMatch(/`lift`/);
    expect(art).toMatch(/`shield`/);
    expect(art).toContain('Wick_Anchor');
    expect(art).toContain('RING_REST_MS');
  });

  it('states the hold-game sound rule (candle-keeper 19.4)', () => {
    expect(section(TEXT, 'Sound')).toMatch(/hold game plays no sound while a press is open/);
  });

  it('counts accepted holds in a hold game in tech.md and one-signal-rules.md (candle-keeper 19.5)', () => {
    expect(TECH).toContain(HOLD_WORDING);
    expect(RULES).toContain(HOLD_WORDING);
  });
});

import { describe, it, expect } from 'vitest';
import {
  GLYPHS,
  GLYPH_H,
  GLYPH_W,
  hasGlyphs,
  measureText,
  rasterizeText,
  wrapText,
} from '../../skeleton/src/console/art/font';
import { computeLayout } from '../../skeleton/src/console/art/layout';
import { CONSOLE_BRAND } from '../../skeleton/src/console/brand';

const PL_TITLE = 'Strażnik Świecy';
const PL_PURPOSE = 'Wspiera ćwiczenia ustalone przez terapeutę.';
const LONG_SENTENCE = 'Well done! All 12 repetitions are done. Wspiera ćwiczenia ustalone przez terapeutę.';

function words(text: string): string[] {
  return text.split(' ').filter((w) => w.length > 0);
}

function expectRaster(text: string): void {
  const grid = rasterizeText(text, 'cream');
  expect(grid.height).toBe(GLYPH_H);
  expect(grid.rows).toHaveLength(GLYPH_H);
  expect(grid.width).toBe([...text].length * GLYPH_W);
  for (const row of grid.rows) expect(row).toHaveLength(grid.width);
  expect(grid.rows.join('')).toMatch(/[^.]/);
}

describe('kiro8 pixel font', () => {
  it('has glyphs for the Polish title and purpose line and rasterizes them', () => {
    for (const text of [PL_TITLE, PL_PURPOSE]) {
      expect(hasGlyphs(text)).toBe(true);
      expectRaster(text);
    }
  });

  it('rasterizes the console brand', () => {
    expect(hasGlyphs(CONSOLE_BRAND)).toBe(true);
    expectRaster(CONSOLE_BRAND);
  });

  it('measures a known string as length * GLYPH_W', () => {
    expect(GLYPH_W).toBe(8);
    expect(measureText('Ghost Hop')).toBe(72);
    expect(measureText(PL_TITLE)).toBe(15 * 8);
    expect(measureText('')).toBe(0);
  });

  it('wraps a sentence on spaces at a fixed width and scale', () => {
    expect(wrapText(PL_PURPOSE, 160, 1)).toEqual(['Wspiera ćwiczenia', 'ustalone przez', 'terapeutę.']);
    expect(wrapText(PL_PURPOSE, 160, 2)).toEqual(['Wspiera', 'ćwiczenia', 'ustalone', 'przez', 'terapeutę.']);
  });

  it('splits a word longer than the line by characters', () => {
    expect(wrapText('Pozytywka', 32, 1)).toEqual(['Pozy', 'tywk', 'a']);
    // Narrower than one glyph: one character per line, no endless loop.
    expect(wrapText('Hop', 8, 3)).toEqual(['H', 'o', 'p']);
  });

  it('returns no lines for an empty or all-space string', () => {
    expect(wrapText('', 200, 1)).toEqual([]);
    expect(wrapText('     ', 200, 2)).toEqual([]);
  });

  it('wraps a long sentence to the caption and dialog widths of a 1280x720 layout', () => {
    const layout = computeLayout({ cssWidth: 1280, cssHeight: 720, dpr: 1 });
    const scale = layout.glyphScale;
    for (const maxWidthArt of [layout.regions.caption.w, layout.dialog.w]) {
      expect(maxWidthArt).toBeGreaterThanOrEqual(GLYPH_W * scale);
      const lines = wrapText(LONG_SENTENCE, maxWidthArt, scale);
      expect(lines.length).toBeGreaterThan(1);
      for (const line of lines) expect(measureText(line) * scale).toBeLessThanOrEqual(maxWidthArt);
      expect(words(lines.join(' '))).toEqual(words(LONG_SENTENCE));
    }
  });

  it('leaves a blank cell for an unknown character and does not throw', () => {
    expect(hasGlyphs('A€B')).toBe(false);
    const grid = rasterizeText('A€B', 'gold');
    expect(grid.width).toBe(3 * GLYPH_W);
    grid.rows.forEach((row, r) => {
      expect(row.slice(GLYPH_W, 2 * GLYPH_W)).toBe('.'.repeat(GLYPH_W));
      expect(row.slice(0, GLYPH_W).replace(/[^.]/g, '#')).toBe(GLYPHS['A']![r]);
      expect(row.slice(2 * GLYPH_W).replace(/[^.]/g, '#')).toBe(GLYPHS['B']![r]);
    });
  });
});

import { describe, it, expect } from 'vitest';
import {
  ASCENT,
  CAP_HEIGHT,
  CAP_TOP,
  CELL_H,
  DESCENT,
  EM,
  FONT_FAMILY,
  NOTDEF_GLYPH,
  X_HEIGHT,
  X_TOP,
  glyphOf,
  hasGlyphs,
  measureText,
  missingGlyphs,
  rasterizeText,
  textPixels,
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

function expectRaster(text: string, cut: 'regular' | 'bold' = 'regular'): void {
  const grid = rasterizeText(text, 'cream', cut);
  expect(grid.height).toBe(CELL_H);
  expect(grid.rows).toHaveLength(CELL_H);
  expect(grid.width).toBe(measureText(text, cut));
  for (const row of grid.rows) expect(row).toHaveLength(grid.width);
  expect(grid.rows.join('')).toMatch(/[^.]/);
}

/** The rows of a glyph with ink, as [first, last]. */
function inkRows(ch: string, cut: 'regular' | 'bold' = 'regular'): [number, number] {
  const rows = glyphOf(ch, cut)!.rows;
  const inked = rows.map((row, i) => (row.includes('#') ? i : -1)).filter((i) => i >= 0);
  return [inked[0]!, inked[inked.length - 1]!];
}

describe('Olinek Pixel', () => {
  it('has the metrics of the design: a 12-row cell, ascent 10, cap height 7, x-height 5, em 10', () => {
    expect(FONT_FAMILY).toBe('Olinek Pixel');
    expect([CELL_H, ASCENT, DESCENT, EM, CAP_HEIGHT, X_HEIGHT]).toEqual([12, 10, 2, 10, 7, 5]);
    expect(CAP_TOP).toBe(3);
    expect(X_TOP).toBe(5);
    expect(inkRows('H')).toEqual([CAP_TOP, ASCENT - 1]);
    expect(inkRows('x')).toEqual([X_TOP, ASCENT - 1]);
    expect(inkRows('l')).toEqual([2, ASCENT - 1]);
    expect(inkRows('g')).toEqual([X_TOP, CELL_H - 1]);
  });

  it('draws the Polish marks clear of their letters: acutes and dots one row over, the ogonek under the baseline', () => {
    for (const ch of 'ĆŃÓŚŹ') expect(inkRows(ch)[0], ch).toBe(0);
    expect(inkRows('Ż')[0]).toBe(1);
    for (const ch of 'ćńóśź') expect(inkRows(ch)[0], ch).toBe(2);
    expect(inkRows('ż')[0]).toBe(3);
    for (const ch of 'ąęĄĘ') expect(inkRows(ch)[1], ch).toBe(CELL_H - 1);
    // The row between a capital's mark and its cap line is clear.
    for (const ch of 'ĆŃÓŚŹŻ') expect(glyphOf(ch)!.rows[2]!.includes('#'), ch).toBe(false);
    for (const ch of 'ćńóśźż') expect(glyphOf(ch)!.rows[4]!.includes('#'), ch).toBe(false);
  });

  it('keeps I, l, 1 and O, 0 apart', () => {
    const shapes = (chars: string): string[] => [...chars].map((ch) => glyphOf(ch)!.rows.join('/'));
    expect(new Set(shapes('Il1|')).size).toBe(4);
    expect(new Set(shapes('O0o')).size).toBe(3);
    expect(glyphOf('O')!.width).toBeGreaterThan(glyphOf('0')!.width);
  });

  it('has glyphs for the Polish title and purpose line and rasterizes them in both cuts', () => {
    for (const text of [PL_TITLE, PL_PURPOSE]) {
      expect(hasGlyphs(text)).toBe(true);
      expectRaster(text);
      expectRaster(text, 'bold');
    }
  });

  it('rasterizes the console brand', () => {
    expect(hasGlyphs(CONSOLE_BRAND)).toBe(true);
    expectRaster(CONSOLE_BRAND, 'bold');
  });

  it('measures a string as its glyph widths with one px between them', () => {
    expect(measureText('')).toBe(0);
    expect(measureText('Hi')).toBe(glyphOf('H')!.width + 1 + glyphOf('i')!.width);
    expect(measureText('Ghost Hop')).toBe(47);
    expect(measureText('Ghost Hop', 'bold')).toBe(56);
  });

  it('wraps a sentence on spaces at a fixed width and scale', () => {
    expect(wrapText(PL_PURPOSE, 100, 1)).toEqual(['Wspiera ćwiczenia', 'ustalone przez', 'terapeutę.']);
    expect(wrapText(PL_PURPOSE, 100, 2)).toEqual(['Wspiera', 'ćwiczenia', 'ustalone', 'przez', 'terapeutę.']);
  });

  it('splits a word longer than the line by characters', () => {
    expect(wrapText('Pozytywka', 20, 1)).toEqual(['Poz', 'yty', 'wka']);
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
      const lines = wrapText(LONG_SENTENCE, maxWidthArt, scale);
      expect(lines.length).toBeGreaterThan(1);
      for (const line of lines) expect(measureText(line) * scale).toBeLessThanOrEqual(maxWidthArt);
      expect(words(lines.join(' '))).toEqual(words(LONG_SENTENCE));
    }
  });

  it('draws an empty box for an unknown character and does not throw', () => {
    expect(hasGlyphs('A€B')).toBe(false);
    expect(missingGlyphs('A€B€')).toEqual(['€']);
    const grid = rasterizeText('A€B', 'gold');
    expect(grid.width).toBe(glyphOf('A')!.width + 1 + NOTDEF_GLYPH.width + 1 + glyphOf('B')!.width);
  });

  it('scales its pixels by whole numbers', () => {
    const one = textPixels('Ab', 1);
    const three = textPixels('Ab', 3);
    expect(three.pixels.length).toBe(one.pixels.length * 9);
    expect(three.width).toBe(one.width * 3);
    expect(three.height).toBe(CELL_H * 3);
  });
});

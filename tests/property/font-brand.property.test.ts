// Feature: retro-redesign, Property 10: The brand text comes from the one constant
// **Validates: Requirements 1.3**
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { CONSOLE_BRAND } from '../../skeleton/src/console/brand';
import { CELL_H, hasGlyphs, layoutLine, measureText, rasterizeText } from '../../skeleton/src/console/art/font';
import { PALETTE_TOKENS } from '../../skeleton/src/console/art/palette';

// The raster and glyph part of Property 10. The "no hard-coded literal" source scan is task 6.2.
describe('Brand text rendering', () => {
  it('Property 10: CONSOLE_BRAND has a glyph for every character', () => {
    expect(CONSOLE_BRAND.length).toBeGreaterThan(0);
    expect(hasGlyphs(CONSOLE_BRAND)).toBe(true);
  });

  it('Property 10: CONSOLE_BRAND rasterizes to a non-empty grid that matches its glyphs, in any colour and cut', () => {
    fc.assert(
      fc.property(fc.constantFrom('gold' as const, ...PALETTE_TOKENS), fc.constantFrom('regular' as const, 'bold' as const), (color, cut) => {
        const grid = rasterizeText(CONSOLE_BRAND, color, cut);
        expect(grid.height).toBe(CELL_H);
        expect(grid.rows).toHaveLength(CELL_H);
        expect(grid.width).toBe(measureText(CONSOLE_BRAND, cut));
        expect(grid.width).toBeGreaterThan(0);
        for (const row of grid.rows) expect(row).toHaveLength(grid.width);

        // Exactly one ink code, and the ink pattern is the brand's glyphs set one tracking apart.
        const inks = new Set(grid.rows.join('').replace(/\./g, ''));
        expect(inks.size).toBe(1);
        const expected = Array.from({ length: CELL_H }, () => new Array<string>(grid.width).fill('.'));
        for (const { x, glyph } of layoutLine(CONSOLE_BRAND, cut)) {
          glyph.rows.forEach((row, r) => {
            for (let c = 0; c < row.length; c++) if (row[c] === '#') expected[r]![x + c] = '#';
          });
        }
        grid.rows.forEach((row, r) => expect(row.replace(/[^.]/g, '#')).toBe(expected[r]!.join('')));
      }),
      { numRuns: 100 },
    );
  });
});

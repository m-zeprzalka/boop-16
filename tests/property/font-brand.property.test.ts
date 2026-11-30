// Feature: retro-redesign, Property 10: The brand text comes from the one constant
// **Validates: Requirements 1.3**
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { CONSOLE_BRAND } from '../../skeleton/src/console/brand';
import { GLYPHS, GLYPH_H, hasGlyphs, measureText, rasterizeText } from '../../skeleton/src/console/art/font';
import { PALETTE_TOKENS } from '../../skeleton/src/console/art/palette';

// The raster and glyph part of Property 10. The "no hard-coded literal" source scan is task 6.2.
describe('Brand text rendering', () => {
  it('Property 10: CONSOLE_BRAND has a glyph for every character', () => {
    expect(CONSOLE_BRAND.length).toBeGreaterThan(0);
    expect(hasGlyphs(CONSOLE_BRAND)).toBe(true);
  });

  it('Property 10: CONSOLE_BRAND rasterizes to a non-empty grid that matches its glyphs, in any colour', () => {
    const chars = [...CONSOLE_BRAND];
    fc.assert(
      fc.property(fc.constantFrom('gold' as const, ...PALETTE_TOKENS), (color) => {
        const grid = rasterizeText(CONSOLE_BRAND, color);
        expect(grid.height).toBe(GLYPH_H);
        expect(grid.rows).toHaveLength(GLYPH_H);
        expect(grid.width).toBe(measureText(CONSOLE_BRAND));
        expect(grid.width).toBeGreaterThan(0);
        for (const row of grid.rows) expect(row).toHaveLength(grid.width);

        // Exactly one ink code, and the ink pattern is the brand's glyphs side by side.
        const inks = new Set(grid.rows.join('').replace(/\./g, ''));
        expect(inks.size).toBe(1);
        grid.rows.forEach((row, r) => {
          const expected = chars.map((ch) => GLYPHS[ch]![r]!).join('');
          expect(row.replace(/[^.]/g, '#')).toBe(expected);
        });
      }),
      { numRuns: 100 },
    );
  });
});

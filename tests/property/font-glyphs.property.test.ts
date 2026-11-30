// Feature: retro-redesign, Property 8: Glyphs are uniform and text measurement is additive
// **Validates: Requirements 3.2, 3.3**
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { GLYPHS, GLYPH_CHARS, GLYPH_H, GLYPH_W, measureText } from '../../skeleton/src/console/art/font';

const RUNS = { numRuns: 200 };

const charArb = fc.constantFrom(...GLYPH_CHARS);
const textArb = fc.array(charArb, { maxLength: 60 }).map((chars) => chars.join(''));

describe('Pixel font glyph properties', () => {
  it('Property 8: every glyph is exactly GLYPH_H rows of GLYPH_W "#"/"." chars', () => {
    expect(GLYPH_CHARS.length).toBeGreaterThan(0);
    fc.assert(
      fc.property(charArb, (ch) => {
        const glyph = GLYPHS[ch];
        expect(glyph).toBeDefined();
        expect(glyph).toHaveLength(GLYPH_H);
        for (const row of glyph!) {
          expect(row).toHaveLength(GLYPH_W);
          expect(row).toMatch(/^[#.]+$/);
        }
      }),
      RUNS,
    );
  });

  it('Property 8: measureText is 0 for "" and additive, equal to length * GLYPH_W', () => {
    expect(measureText('')).toBe(0);
    fc.assert(
      fc.property(textArb, textArb, (a, b) => {
        const total = measureText(a + b);
        expect(total).toBe(measureText(a) + measureText(b));
        expect(total).toBe(([...a].length + [...b].length) * GLYPH_W);
      }),
      RUNS,
    );
  });
});

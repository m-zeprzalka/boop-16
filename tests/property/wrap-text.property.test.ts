// Feature: retro-redesign, Property 11: Word wrapping fits the width and preserves the text
// **Validates: Requirements 4.1, 4.2, 4.3**
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { GLYPH_CHARS, GLYPH_W, measureText, wrapText } from '../../skeleton/src/console/art/font';

const NON_SPACE = GLYPH_CHARS.filter((ch) => ch !== ' ');

// Strings over GLYPH_CHARS with plenty of spaces (single, runs, leading, trailing).
const textArb = fc
  .array(
    fc.oneof(
      { arbitrary: fc.constant(' '), weight: 1 },
      { arbitrary: fc.constantFrom(...NON_SPACE), weight: 4 },
    ),
    { maxLength: 160 },
  )
  .map((chars) => chars.join(''));
const widthArb = fc.integer({ min: 8, max: 800 });
const scaleArb = fc.integer({ min: 1, max: 3 });

/** Input words joined by single spaces: what the lines must spell out. */
function normalize(text: string): string {
  return text.split(' ').filter((w) => w.length > 0).join(' ');
}

describe('wrapText properties', () => {
  it('Property 11: every line fits, words keep their order and no non-space character is lost or added', () => {
    fc.assert(
      fc.property(textArb, widthArb, scaleArb, (text, maxWidthArt, scale) => {
        const lines = wrapText(text, maxWidthArt, scale);
        const cell = GLYPH_W * scale;
        // Cells per line; a width below one glyph still gives one character per line.
        const cap = Math.max(1, Math.floor(maxWidthArt / cell));

        for (const line of lines) {
          expect(line.length).toBeGreaterThan(0);
          expect(line.startsWith(' ')).toBe(false);
          expect(line.endsWith(' ')).toBe(false);
          if (maxWidthArt >= cell) expect(measureText(line) * scale).toBeLessThanOrEqual(maxWidthArt);
          else expect([...line]).toHaveLength(1);
        }

        // Non-space characters are preserved exactly, in order.
        expect(lines.join('').replace(/ /g, '')).toBe(text.replace(/ /g, ''));

        // Rejoining the lines with a single space at each word break (or nothing inside
        // a split word) reproduces the input word sequence.
        const target = normalize(text);
        let pos = 0;
        lines.forEach((line, i) => {
          expect(target.startsWith(line, pos)).toBe(true);
          pos += line.length;
          if (i === lines.length - 1) return;
          if (target[pos] === ' ') {
            pos += 1; // break on a space
          } else {
            // Break inside a word: only a word too long for the line is split,
            // so the line before is a single full-width piece of that word.
            expect(line.includes(' ')).toBe(false);
            expect([...line]).toHaveLength(cap);
          }
        });
        expect(pos).toBe(target.length);
      }),
      { numRuns: 300 },
    );
  });

  it('Property 11: a string with no non-space characters wraps to no lines', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 40 }), widthArb, scaleArb, (n, maxWidthArt, scale) => {
        expect(wrapText(' '.repeat(n), maxWidthArt, scale)).toEqual([]);
      }),
      { numRuns: 100 },
    );
  });
});

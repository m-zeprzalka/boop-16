// Feature: retro-redesign, Property 11: Word wrapping fits the width and preserves the text
// **Validates: Requirements 4.1, 4.2, 4.3**
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { FONT_CHARS, SOFT_HYPHEN, measureText, wrapText, type FontCut } from '../../skeleton/src/console/art/font';

const NON_SPACE = FONT_CHARS.filter((ch) => ch !== ' ' && ch !== '-');

// Strings over the font's characters with plenty of spaces (single, runs, leading, trailing).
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
const cutArb = fc.constantFrom<FontCut>('regular', 'bold');

/** Input words joined by single spaces: what the lines must spell out. */
function normalize(text: string): string {
  return text.split(' ').filter((w) => w.length > 0).join(' ');
}

describe('wrapText properties', () => {
  it('Property 11: every line fits, words keep their order and no non-space character is lost or added', () => {
    fc.assert(
      fc.property(textArb, widthArb, scaleArb, cutArb, (text, maxWidthArt, scale, cut) => {
        const lines = wrapText(text, maxWidthArt, scale, cut);
        for (const line of lines) {
          expect(line.length).toBeGreaterThan(0);
          expect(line.startsWith(' ')).toBe(false);
          expect(line.endsWith(' ')).toBe(false);
          // A line wider than the width is one character that alone is wider.
          if (measureText(line, cut) * scale > maxWidthArt) expect([...line]).toHaveLength(1);
        }

        // Non-space characters are preserved exactly, in order.
        expect(lines.join('').replace(/ /g, '')).toBe(text.replace(/ /g, ''));

        // Rejoining the lines with a single space at each word break (or nothing inside a
        // split word) reproduces the input word sequence; only a word too long for a line is split.
        const target = normalize(text);
        let pos = 0;
        lines.forEach((line, i) => {
          expect(target.startsWith(line, pos)).toBe(true);
          pos += line.length;
          if (i === lines.length - 1) return;
          if (target[pos] === ' ') pos += 1;
          else {
            expect(line.includes(' ')).toBe(false);
            const next = [...target.slice(pos)][0]!;
            expect(measureText(line + next, cut) * scale).toBeGreaterThan(maxWidthArt);
          }
        });
        expect(pos).toBe(target.length);
      }),
      { numRuns: 300 },
    );
  });

  it('Property 11: a word breaks at a soft hyphen (drawn as "-") before it is split by characters', () => {
    const lines = wrapText(`Pozy${SOFT_HYPHEN}tywka`, 60, 1, 'bold');
    expect(lines).toEqual(['Pozy-', 'tywka']);
    expect(wrapText(`Pozy${SOFT_HYPHEN}tywka`, 200, 1, 'bold')).toEqual(['Pozytywka']);
    fc.assert(
      fc.property(widthArb, scaleArb, cutArb, (maxWidthArt, scale, cut) => {
        for (const line of wrapText(`Magicz${SOFT_HYPHEN}ny Pozy${SOFT_HYPHEN}tywka`, maxWidthArt, scale, cut)) {
          expect(line.includes(SOFT_HYPHEN)).toBe(false);
        }
      }),
      { numRuns: 100 },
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

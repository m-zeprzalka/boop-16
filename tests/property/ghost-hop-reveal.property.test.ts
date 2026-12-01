// Feature: ghost-hop, Property 8: Reveal sequence is total, deterministic and glyph-covered
// **Validates: Requirements 7.1, 7.2, 7.3, 7.4, 7.5, 7.12**
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { EN_ALPHABET, PL_ALPHABET, revealAt } from '../../skeleton/src/art/scene-layout';
import { hasGlyphs } from '../../skeleton/src/console/art/font';
import type { StepReveal } from '../../skeleton/src/cartridge';

const kindArb = fc.constantFrom<StepReveal>('none', 'numbers', 'letters');
const languageArb = fc.constantFrom<'en' | 'pl'>('en', 'pl');
const indexArb = fc.integer({ min: 1, max: 100 });

function expected(kind: StepReveal, language: 'en' | 'pl', index: number): string {
  if (kind === 'none') return '';
  if (kind === 'numbers') return String(index);
  const alphabet = language === 'pl' ? PL_ALPHABET : EN_ALPHABET;
  return alphabet[(index - 1) % alphabet.length]!;
}

describe('Property 8: reveal sequence', () => {
  it('is total, deterministic, follows the kind rule and uses only glyphs of the font', () => {
    fc.assert(
      fc.property(kindArb, languageArb, indexArb, (kind, language, index) => {
        const reveal = revealAt(kind, language, index);
        expect(revealAt(kind, language, index)).toBe(reveal);
        expect(reveal).toBe(expected(kind, language, index));
        expect(hasGlyphs(reveal), JSON.stringify(reveal)).toBe(true);
      }),
      { numRuns: 300 },
    );
  });
});

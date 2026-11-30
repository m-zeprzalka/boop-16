// Feature: retro-redesign, Property 6: The palette has at most 16 colours and high contrast meets 7:1
// **Validates: Requirements 2.1, 2.2, 2.4, 2.5**
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import {
  PALETTE,
  PALETTE_TOKENS,
  HIGH_CONTRAST,
  HC_COLOURS,
  TEXT_PAIRS,
  contrastRatio,
  hexOf,
  toInt,
} from '../../skeleton/src/console/art/palette';

const RUNS = { numRuns: 200 };
const HEX_RE = /^#[0-9a-fA-F]{6}$/;
const HC_SET = new Set<string>(Object.values(HC_COLOURS));

const tokenArb = fc.constantFrom(...PALETTE_TOKENS);
const pairArb = fc.constantFrom(...TEXT_PAIRS);
const modeArb = fc.boolean();

describe('Palette properties', () => {
  it('Property 6: exactly 16 distinct #rrggbb colours', () => {
    const tokens = Object.keys(PALETTE);
    expect(tokens).toHaveLength(16);
    expect(new Set(tokens)).toEqual(new Set(PALETTE_TOKENS));
    const hexes = Object.values(PALETTE).map((h) => h.toLowerCase());
    expect(new Set(hexes).size).toBe(16);
  });

  it('Property 6: every token has a valid colour in both modes, and HC uses the 4-colour set', () => {
    fc.assert(
      fc.property(tokenArb, modeArb, (token, highContrast) => {
        expect(PALETTE[token]).toMatch(HEX_RE);
        expect(HIGH_CONTRAST[token]).toBeDefined();
        expect(HC_SET.has(HIGH_CONTRAST[token])).toBe(true);
        const hex = hexOf(token, highContrast);
        expect(hex).toBe(highContrast ? HIGH_CONTRAST[token] : PALETTE[token]);
        expect(toInt(token, highContrast)).toBe(Number.parseInt(hex.slice(1), 16));
      }),
      RUNS,
    );
  });

  it('Property 6: every text pair meets 7:1 in normal and high-contrast colours', () => {
    fc.assert(
      fc.property(pairArb, modeArb, (pair, highContrast) => {
        const ratio = contrastRatio(hexOf(pair.fg, highContrast), hexOf(pair.bg, highContrast));
        expect(ratio).toBeGreaterThanOrEqual(7);
      }),
      RUNS,
    );
  });
});

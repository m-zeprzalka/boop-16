// Feature: ghost-hop, Property 24: The day look is a parallel palette and high contrast wins
// **Validates: ghost-hop Requirement 25.1, 25.2**
import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import {
  GAME_DAY_PALETTE,
  GAME_HIGH_CONTRAST,
  GAME_PALETTE,
  GAME_SPRITE_PALETTE,
  GAME_TOKENS,
  gameHexOf,
  gameLook,
  gameTextureData,
  lookHexOf,
  lookKeySuffix,
  lookTextureData,
  type GameTheme,
} from '../../skeleton/src/art/game-palette';

const RUNS = { numRuns: 200 };
const tokenArb = fc.constantFrom(...GAME_TOKENS);
const themeArb = fc.constantFrom<GameTheme | undefined>('night', 'day', undefined);
const charArb = fc.constantFrom(...Object.keys(GAME_SPRITE_PALETTE), '.');
const spriteArb = fc.array(fc.array(charArb, { minLength: 1, maxLength: 8 }).map((cs) => cs.join('')), {
  minLength: 1,
  maxLength: 6,
});

describe('Property 24: the day look is a parallel palette and high contrast wins', () => {
  it('maps every token to its high-contrast colour whenever high contrast is on, whatever the theme', () => {
    fc.assert(
      fc.property(tokenArb, themeArb, (token, theme) => {
        expect(gameHexOf(token, true, theme)).toBe(GAME_HIGH_CONTRAST[token]);
        const look = gameLook({ highContrast: true, theme });
        expect(look).toBe('highContrast');
        expect(lookHexOf(token, look)).toBe(GAME_HIGH_CONTRAST[token]);
      }),
      RUNS,
    );
  });

  it('maps every token to its night or day colour by the theme when high contrast is off (missing is night)', () => {
    fc.assert(
      fc.property(tokenArb, themeArb, (token, theme) => {
        const expected = theme === 'day' ? GAME_DAY_PALETTE[token] : GAME_PALETTE[token];
        expect(gameHexOf(token, false, theme)).toBe(expected);
        expect(lookHexOf(token, gameLook({ highContrast: false, theme }))).toBe(expected);
      }),
      RUNS,
    );
  });

  it('textures any sprite in a look with the same rows and that look\'s colour for every character', () => {
    fc.assert(
      fc.property(spriteArb, fc.boolean(), themeArb, (rows, highContrast, theme) => {
        const look = gameLook({ highContrast, theme });
        const data = lookTextureData({ rows }, look);
        expect(data).toEqual(gameTextureData({ rows }, highContrast, theme));
        expect(data.data).toEqual(rows);
        for (const [ch, token] of Object.entries(GAME_SPRITE_PALETTE)) {
          expect(data.palette[ch]).toBe(lookHexOf(token, look));
        }
      }),
      RUNS,
    );
  });

  it('gives the three looks three different texture keys', () => {
    fc.assert(
      fc.property(fc.boolean(), themeArb, fc.boolean(), themeArb, (hcA, themeA, hcB, themeB) => {
        const a = gameLook({ highContrast: hcA, theme: themeA });
        const b = gameLook({ highContrast: hcB, theme: themeB });
        expect(lookKeySuffix(a) === lookKeySuffix(b)).toBe(a === b);
      }),
      RUNS,
    );
  });
});

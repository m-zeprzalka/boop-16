// Feature: ghost-hop, Property 14: Game palette is well-formed
// **Validates: Requirements 16.2, 16.3, 16.4**
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import {
  GAME_HIGH_CONTRAST,
  GAME_PALETTE,
  GAME_RAMPS,
  GAME_RAMP_TOKENS,
  GAME_SPRITE_PALETTE,
  GAME_TOKENS,
  gameHexOf,
  gameToInt,
  type GameToken,
} from '../../skeleton/src/art/game-palette';
import {
  HC_COLOURS,
  HIGH_CONTRAST,
  PALETTE,
  PALETTE_TOKENS,
  type PaletteToken,
} from '../../skeleton/src/console/art/palette';
import { SPRITE_PALETTE } from '../../skeleton/src/console/art/sprites';

const RUNS = { numRuns: 200 };
const HEX_RE = /^#[0-9a-f]{6}$/;
const HC_SET = new Set<string>(Object.values(HC_COLOURS));
const CONSOLE_TOKENS = new Set<string>(PALETTE_TOKENS);

const tokenArb = fc.constantFrom(...GAME_TOKENS);
const consoleTokenArb = fc.constantFrom(...PALETTE_TOKENS);
const consoleCharArb = fc.constantFrom(...Object.keys(SPRITE_PALETTE));
const charArb = fc.constantFrom(...Object.keys(GAME_SPRITE_PALETTE));
const modeArb = fc.boolean();

/** Every sprite character that maps to `token`. */
function charsOf(token: GameToken): string[] {
  return Object.entries(GAME_SPRITE_PALETTE)
    .filter(([, t]) => t === token)
    .map(([ch]) => ch);
}

describe('Property 14: Game palette is well-formed', () => {
  it('holds the 16 console tokens plus 16 game tokens in four 4-tone ramps', () => {
    const rampTokens = Object.values(GAME_RAMPS).flat();
    expect(Object.keys(GAME_RAMPS).sort()).toEqual(['moss', 'nightSky', 'stone', 'warmLight']);
    for (const ramp of Object.values(GAME_RAMPS)) expect(ramp).toHaveLength(4);
    expect(new Set(rampTokens)).toEqual(new Set(GAME_RAMP_TOKENS));
    expect(rampTokens).toHaveLength(16);

    fc.assert(
      fc.property(tokenArb, (token) => {
        expect(GAME_TOKENS).toHaveLength(32);
        expect(Object.keys(GAME_PALETTE)).toHaveLength(32);
        const isConsole = CONSOLE_TOKENS.has(token);
        const inRamp = rampTokens.filter((t) => t === token).length;
        // A token is either a console token or in exactly one game ramp.
        expect(isConsole ? 0 : 1).toBe(inRamp);
      }),
      RUNS,
    );
  });

  it('all 32 colours are distinct #rrggbb values', () => {
    fc.assert(
      fc.property(tokenArb, tokenArb, (a, b) => {
        expect(GAME_PALETTE[a]).toMatch(HEX_RE);
        if (a !== b) expect(GAME_PALETTE[a]).not.toBe(GAME_PALETTE[b]);
      }),
      RUNS,
    );
  });

  it('maps each token to exactly one high-contrast colour, console tokens as HIGH_CONTRAST does', () => {
    fc.assert(
      fc.property(tokenArb, modeArb, (token, highContrast) => {
        expect(HC_SET.has(GAME_HIGH_CONTRAST[token])).toBe(true);
        const hex = gameHexOf(token, highContrast);
        expect(hex).toBe(highContrast ? GAME_HIGH_CONTRAST[token] : GAME_PALETTE[token]);
        expect(gameToInt(token, highContrast)).toBe(Number.parseInt(hex.slice(1), 16));
      }),
      RUNS,
    );
    fc.assert(
      fc.property(consoleTokenArb, modeArb, (token: PaletteToken, highContrast) => {
        expect(GAME_PALETTE[token]).toBe(PALETTE[token]);
        expect(GAME_HIGH_CONTRAST[token]).toBe(HIGH_CONTRAST[token]);
        expect(gameHexOf(token, highContrast)).toBe(
          highContrast ? HIGH_CONTRAST[token] : PALETTE[token],
        );
      }),
      RUNS,
    );
  });

  it('gives each colour one unique sprite character and keeps the 16 console characters', () => {
    expect(Object.keys(GAME_SPRITE_PALETTE)).toHaveLength(32);
    fc.assert(
      fc.property(tokenArb, (token) => {
        expect(charsOf(token)).toHaveLength(1);
      }),
      RUNS,
    );
    fc.assert(
      fc.property(consoleCharArb, (ch) => {
        expect(GAME_SPRITE_PALETTE[ch]).toBe(SPRITE_PALETTE[ch]);
      }),
      RUNS,
    );
    fc.assert(
      fc.property(charArb, (ch) => {
        expect([...ch]).toHaveLength(1);
        expect(ch === '.' || ch === ' ').toBe(false);
        expect(GAME_TOKENS).toContain(GAME_SPRITE_PALETTE[ch]);
      }),
      RUNS,
    );
  });
});

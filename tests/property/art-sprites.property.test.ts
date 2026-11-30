// Feature: retro-redesign, Property 5: Sprites use only palette letters and are rectangular
// **Validates: Requirements 1.2**
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { GHOST, SPRITES, SPRITE_PALETTE, type Sprite } from '../../skeleton/src/console/art/sprites';
import { PALETTE } from '../../skeleton/src/console/art/palette';

const RUNS = { numRuns: 200 };

/** Every static sprite plus every ghost animation frame, with a readable name. */
const ALL_SPRITES: ReadonlyArray<readonly [string, Sprite]> = [
  ...Object.entries(SPRITES),
  ...Object.entries(GHOST).flatMap(([anim, frames]) =>
    frames.map((frame, i) => [`ghost.${anim}[${i}]`, frame] as const),
  ),
];

const spriteArb = fc.constantFrom(...ALL_SPRITES);

function isPaletteChar(ch: string): boolean {
  if (!Object.prototype.hasOwnProperty.call(SPRITE_PALETTE, ch)) return false;
  const token = SPRITE_PALETTE[ch];
  return token !== undefined && Object.prototype.hasOwnProperty.call(PALETTE, token);
}

describe('Sprite kit properties', () => {
  it('Property 5: every sprite is rectangular and uses only transparent or palette characters', () => {
    fc.assert(
      fc.property(spriteArb, ([name, sprite]) => {
        expect(sprite.rows.length, name).toBeGreaterThanOrEqual(1);
        const width = (sprite.rows[0] as string).length;
        expect(width, name).toBeGreaterThanOrEqual(1);
        for (const row of sprite.rows) {
          expect(row.length, name).toBe(width);
          for (const ch of row) {
            expect(ch === '.' || ch === ' ' || isPaletteChar(ch), `${name}: '${ch}'`).toBe(true);
          }
        }
      }),
      RUNS,
    );
  });
});

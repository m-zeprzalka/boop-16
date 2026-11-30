import { describe, expect, it } from 'vitest';
import { PUMPKIN_CATCH_METRICS, PUMPKIN_CATCH_TILES, catchZoneSprite } from '../../skeleton/src/art/pumpkin-catch-tiles';
import { GAME_SPRITE_PALETTE } from '../../skeleton/src/art/game-palette';
import type { Sprite } from '../../skeleton/src/console/art/sprites';

const opaque = (ch: string | undefined): boolean => ch !== undefined && ch !== '.' && ch !== ' ';

function outlined(s: Sprite): boolean {
  const at = (x: number, y: number): string | undefined => s.rows[y]?.[x];
  return s.rows.every((row, y) =>
    [...row].every((ch, x) => !opaque(ch) || ch === 'k' || ![at(x - 1, y), at(x + 1, y), at(x, y - 1), at(x, y + 1)].some((n) => !opaque(n))),
  );
}

describe('pumpkin-catch tiles (pumpkin-catch 4)', () => {
  const all = Object.entries(PUMPKIN_CATCH_TILES) as Array<[string, Sprite]>;

  it('every sprite is rectangular and uses only game palette characters', () => {
    for (const [name, s] of [...all, ['zone', catchZoneSprite(80)] as [string, Sprite]]) {
      const w = s.rows[0]!.length;
      for (const row of s.rows) {
        expect(row.length, name).toBe(w);
        for (const ch of row) if (opaque(ch)) expect(GAME_SPRITE_PALETTE[ch], `${name} '${ch}'`).toBeDefined();
      }
    }
  });

  it('the basket halves, the post and the trapdoor have an ink outline', () => {
    for (const name of ['basketBack', 'basketFront', 'post', 'doorShut', 'doorOpen'] as const) {
      expect(outlined(PUMPKIN_CATCH_TILES[name]), name).toBe(true);
    }
  });

  it('the metrics match the sprites and the plank tiles seamlessly at its width', () => {
    expect(PUMPKIN_CATCH_TILES.basketFront.rows.length).toBe(PUMPKIN_CATCH_METRICS.basket.h);
    expect(PUMPKIN_CATCH_TILES.basketFront.rows[0]!.length).toBe(PUMPKIN_CATCH_METRICS.basket.w);
    expect(PUMPKIN_CATCH_TILES.plank.rows[0]!.length).toBe(PUMPKIN_CATCH_METRICS.plank.w);
  });

  it('the catch-window glow is as wide as asked, densest in the middle, and never empty', () => {
    for (const w of [6, 28, 90, 352]) {
      const s = catchZoneSprite(w);
      expect(s.rows[0]!.length).toBe(w);
      const col = (x: number): number => s.rows.filter((r) => opaque(r[x])).length;
      expect(col(Math.floor(w / 2))).toBeGreaterThan(0);
      expect(col(Math.floor(w / 2))).toBeGreaterThanOrEqual(col(0));
    }
    expect(catchZoneSprite(Number.NaN).rows[0]!.length).toBe(6);
  });
});

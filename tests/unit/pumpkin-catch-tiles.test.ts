import { describe, expect, it } from 'vitest';
import {
  PUMPKIN_CATCH_METRICS,
  PUMPKIN_CATCH_TILES,
  PUMPKIN_HOP_MS,
  basketSprite,
  catchZoneSprite,
  nowHaloSprite,
  pumpkinHopLift,
  rollingPumpkinSprite,
  trapdoorSprite,
} from '../../skeleton/src/art/pumpkin-catch-tiles';
import { NIGHT_WORLD } from '../../skeleton/src/art/night-world';
import { GAME_HIGH_CONTRAST, GAME_SPRITE_PALETTE } from '../../skeleton/src/art/game-palette';
import { HC_COLOURS } from '../../skeleton/src/console/art/palette';
import type { Sprite } from '../../skeleton/src/console/art/sprites';
import { MAX_DOOR_PX, MIN_DOOR_PX } from '../../apps/pumpkin-catch/logic';

const opaque = (ch: string | undefined): boolean => ch !== undefined && ch !== '.' && ch !== ' ';

function outlined(s: Sprite): boolean {
  const at = (x: number, y: number): string | undefined => s.rows[y]?.[x];
  return s.rows.every((row, y) =>
    [...row].every((ch, x) => !opaque(ch) || ch === 'k' || ![at(x - 1, y), at(x + 1, y), at(x, y - 1), at(x, y + 1)].some((n) => !opaque(n))),
  );
}

const width = (s: Sprite): number => s.rows[0]!.length;
const count = (s: Sprite, ch: string): number => s.rows.join('').split(ch).length - 1;
/** Pixels that are not the high-contrast background. */
const hcVisible = (s: Sprite): number =>
  [...s.rows.join('')].filter((ch) => opaque(ch) && GAME_HIGH_CONTRAST[GAME_SPRITE_PALETTE[ch]!] !== HC_COLOURS.hcBg).length;

const DOOR_WIDTHS = [MIN_DOOR_PX, 56, 64, MAX_DOOR_PX, MAX_DOOR_PX + 16];
const PUMPKINS: Array<[string, Sprite]> = (['lit', 'glow'] as const).flatMap((look) =>
  [false, true].map((hc): [string, Sprite] => [`pumpkin ${look}${hc ? ' hc' : ''}`, rollingPumpkinSprite(look, hc)]),
);

describe('pumpkin-catch tiles (pumpkin-catch 4, 6)', () => {
  const all = Object.entries(PUMPKIN_CATCH_TILES) as Array<[string, Sprite]>;
  const built: Array<[string, Sprite]> = [
    ...all,
    ...DOOR_WIDTHS.flatMap((w) => (['shut', 'lit', 'open'] as const).map((look) => [`door ${look} ${w}`, trapdoorSprite(w, look)] as [string, Sprite])),
    ['zone', catchZoneSprite(80)],
    ['zone now', catchZoneSprite(80, true)],
    ['zone hc', catchZoneSprite(80, false, true)],
    ['halo', nowHaloSprite(false)],
    ['halo hc', nowHaloSprite(true)],
    ...PUMPKINS,
  ];

  it('every sprite is rectangular and uses only game palette characters', () => {
    for (const [name, s] of built) {
      const w = width(s);
      for (const row of s.rows) {
        expect(row.length, name).toBe(w);
        for (const ch of row) if (opaque(ch)) expect(GAME_SPRITE_PALETTE[ch], `${name} '${ch}'`).toBeDefined();
      }
    }
  });

  it('the basket halves, the post and the trapdoor in every look have an ink outline', () => {
    for (const name of ['basketBack', 'basketFront', 'post'] as const) {
      expect(outlined(PUMPKIN_CATCH_TILES[name]), name).toBe(true);
    }
    for (const w of DOOR_WIDTHS) {
      for (const look of ['shut', 'lit', 'open'] as const) expect(outlined(trapdoorSprite(w, look)), `${look} ${w}`).toBe(true);
    }
  });

  it('the metrics match the sprites and the plank tiles seamlessly at its width', () => {
    expect(PUMPKIN_CATCH_TILES.basketFront.rows.length).toBe(PUMPKIN_CATCH_METRICS.basket.h);
    expect(PUMPKIN_CATCH_TILES.basketFront.rows[0]!.length).toBe(PUMPKIN_CATCH_METRICS.basket.w);
    expect(PUMPKIN_CATCH_TILES.plank.rows[0]!.length).toBe(PUMPKIN_CATCH_METRICS.plank.w);
    expect(trapdoorSprite(56, 'shut').rows.length).toBe(PUMPKIN_CATCH_METRICS.door.h);
    expect(trapdoorSprite(56, 'open').rows.length).toBe(PUMPKIN_CATCH_METRICS.door.openH);
    expect(catchZoneSprite(56).rows.length).toBe(PUMPKIN_CATCH_METRICS.zone.h);
    expect(width(nowHaloSprite(false))).toBe(PUMPKIN_CATCH_METRICS.halo.size);
  });

  it('the trapdoor is exactly as wide as asked (whole, even px), symmetric, and the basket is wide enough under it', () => {
    for (const w of DOOR_WIDTHS) {
      for (const look of ['shut', 'lit', 'open'] as const) {
        const s = trapdoorSprite(w, look);
        expect(width(s), `${look} ${w}`).toBe(w);
        // Its outline is symmetric round the middle, so the drawn span matches the window on both sides.
        for (const row of s.rows) expect([...row].map(opaque)).toEqual([...row].reverse().map(opaque));
      }
    }
    expect(width(trapdoorSprite(57, 'shut'))).toBe(58);
    expect(width(trapdoorSprite(Number.NaN, 'shut'))).toBe(PUMPKIN_CATCH_METRICS.door.minW);
    expect(PUMPKIN_CATCH_METRICS.basket.w).toBeGreaterThanOrEqual(56);
  });

  it('the lit trapdoor shines: its edging turns warmLight and light shows through the seam', () => {
    const shut = trapdoorSprite(56, 'shut');
    const lit = trapdoorSprite(56, 'lit');
    expect(count(shut, '7')).toBe(0);
    expect(count(lit, '7')).toBeGreaterThan(40);
    expect(count(lit, '6')).toBeGreaterThan(0);
    expect(lit.rows.map((r) => [...r].map(opaque))).toEqual(shut.rows.map((r) => [...r].map(opaque)));
  });

  it('the glow over the trapdoor is exactly its span, even along it, with an edge tick at both ends', () => {
    for (const w of [6, 40, 56, 88, 352]) {
      for (const [now, hc] of [[false, false], [true, false], [false, true], [true, true]] as const) {
        const s = catchZoneSprite(w, now, hc);
        expect(width(s)).toBe(w);
        const col = (x: number): number => s.rows.filter((r) => opaque(r[x])).length;
        // Both ends stand as tall as the tick, so the span reads at a glance.
        expect(col(0)).toBeGreaterThanOrEqual(PUMPKIN_CATCH_METRICS.zone.tickH);
        expect(col(w - 1)).toBeGreaterThanOrEqual(PUMPKIN_CATCH_METRICS.zone.tickH);
        // The bottom row is lit along the whole span in high contrast (a solid bar).
        if (hc) expect([...s.rows[s.rows.length - 1]!].every(opaque)).toBe(true);
      }
    }
    // "Now" is brighter: more lit pixels.
    const lit = (s: Sprite): number => [...s.rows.join('')].filter(opaque).length;
    expect(lit(catchZoneSprite(56, true))).toBeGreaterThan(lit(catchZoneSprite(56, false)));
    expect(lit(catchZoneSprite(56, true, true))).toBeGreaterThan(lit(catchZoneSprite(56, false, true)));
    expect(width(catchZoneSprite(Number.NaN))).toBe(6);
  });

  it('the "now!" halo is a warm glow, and in high contrast a visible accent ring', () => {
    const normal = nowHaloSprite(false);
    const hc = nowHaloSprite(true);
    expect(count(normal, '7') + count(normal, '6')).toBeGreaterThan(50);
    expect(hcVisible(hc)).toBeGreaterThan(40);
    expect([...hc.rows.join('')].filter(opaque).every((ch) => ch === 'g')).toBe(true);
  });

  it('the miss hop is a short arc up and back down in whole px; under reduced motion one still 2-px lift', () => {
    expect(pumpkinHopLift(0, false)).toBe(0);
    expect(pumpkinHopLift(PUMPKIN_HOP_MS / 2, false)).toBe(8);
    expect(pumpkinHopLift(PUMPKIN_HOP_MS, false)).toBe(0);
    expect(pumpkinHopLift(-1, false)).toBe(0);
    expect(pumpkinHopLift(Number.NEGATIVE_INFINITY, false)).toBe(0);
    let peak = 0;
    for (let t = 0; t < PUMPKIN_HOP_MS; t += 10) {
      const lift = pumpkinHopLift(t, false);
      expect(Number.isInteger(lift)).toBe(true);
      expect(lift).toBeGreaterThanOrEqual(0);
      expect(lift).toBeLessThanOrEqual(8);
      if (t < PUMPKIN_HOP_MS / 2) expect(lift).toBeGreaterThanOrEqual(peak);
      peak = Math.max(peak, lift);
      expect(pumpkinHopLift(t, true)).toBe(2);
    }
    expect(pumpkinHopLift(PUMPKIN_HOP_MS, true)).toBe(0);
    expect(PUMPKIN_HOP_MS).toBeLessThanOrEqual(400);
  });

  it('the rolling pumpkin is big: twice the small pumpkin, an even square (a quarter turn stays on the grid), outlined, smiling (pumpkin-catch 9.2)', () => {
    const small = NIGHT_WORLD.pumpkinLit.rows.length;
    for (const [name, s] of PUMPKINS) {
      expect(s.rows.length, name).toBe(PUMPKIN_CATCH_METRICS.pumpkin.size);
      expect(width(s), name).toBe(PUMPKIN_CATCH_METRICS.pumpkin.size);
      expect(PUMPKIN_CATCH_METRICS.pumpkin.size % 2).toBe(0);
      expect(PUMPKIN_CATCH_METRICS.pumpkin.size).toBeGreaterThanOrEqual(2 * small);
      expect(outlined(s), name).toBe(true);
      // Mostly filled: a round body, not a thin shape.
      expect([...s.rows.join('')].filter(opaque).length, name).toBeGreaterThan(0.6 * PUMPKIN_CATCH_METRICS.pumpkin.size ** 2);
    }
    // The face shines warm when lit, cream when glowing, the accent in high contrast; the body stays orange there.
    expect(count(rollingPumpkinSprite('lit'), '7')).toBeGreaterThan(20);
    expect(count(rollingPumpkinSprite('glow'), 'c')).toBeGreaterThan(20);
    expect(count(rollingPumpkinSprite('glow'), '7')).toBeGreaterThan(count(rollingPumpkinSprite('lit'), '7'));
    expect(count(rollingPumpkinSprite('lit', true), 'g')).toBeGreaterThan(20);
    // In high contrast most of it stays bright on black (only the outline and the seams are black).
    const hc = rollingPumpkinSprite('lit', true);
    expect(hcVisible(hc)).toBeGreaterThan(0.6 * [...hc.rows.join('')].filter(opaque).length);
  });

  it('the high-contrast basket is calm: a bright body with thin dark weave lines and an accent rim, the same shape', () => {
    for (const half of ['back', 'front'] as const) {
      const normal = basketSprite(half, false);
      const hc = basketSprite(half, true);
      expect(hc.rows.map((r) => [...r].map(opaque))).toEqual(normal.rows.map((r) => [...r].map(opaque)));
      expect(outlined(hc), half).toBe(true);
      // No ordered dither or wood tones left: only ink, cream, gold and the dark inside.
      for (const ch of hc.rows.join('')) if (opaque(ch)) expect(['k', 'c', 'g', 'b'], half).toContain(ch);
    }
    expect(basketSprite('front', false)).toBe(PUMPKIN_CATCH_TILES.basketFront);
    const front = basketSprite('front', true);
    expect(hcVisible(front)).toBeGreaterThan(0.6 * [...front.rows.join('')].filter(opaque).length);
  });

  it('the basket holds three big pumpkins side by side, and the "now!" halo stands round a big pumpkin', () => {
    expect(PUMPKIN_CATCH_METRICS.basket.w).toBeGreaterThanOrEqual(3 * PUMPKIN_CATCH_METRICS.pumpkin.size);
    expect(PUMPKIN_CATCH_METRICS.halo.size).toBeGreaterThanOrEqual(PUMPKIN_CATCH_METRICS.pumpkin.size + 12);
    expect(PUMPKIN_CATCH_METRICS.halo.size % 2).toBe(0);
  });
});

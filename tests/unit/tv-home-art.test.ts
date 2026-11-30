// The TV start screen (console-shell Requirement 28): the flight, the trail, the painted picture and the logo.
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { rasterizeText } from '../../skeleton/src/console/art/font';
import { contrastRatio, roomHexOf, DAY_TEXT_PAIRS } from '../../skeleton/src/console/art/palette';
import { CONSOLE_BRAND } from '../../skeleton/src/console/brand';
import { CLEAR, DAY_INDEX, ROOM_COLOURS, TOKEN_INDEX } from '../../skeleton/src/console/room-art';
import {
  GHOST_FLIGHT,
  HOME_GHOST_SIZE,
  TRAIL_LENGTH,
  TV_HOME,
  TV_HOME_H,
  TV_HOME_W,
  ghostFlightAt,
  ghostTrailAt,
  paintLogo,
  paintTvHome,
} from '../../skeleton/src/console/tv-home-art';

const msArb = fc.double({ min: -1e7, max: 1e7, noNaN: true });

describe('the TV start screen: the flying ghost', () => {
  it('rests in the middle at time 0 (the still picture under reduced motion and in high contrast)', () => {
    const p = ghostFlightAt(0);
    expect(p.x).toBe(GHOST_FLIGHT.cx);
    expect(p.y).toBe(GHOST_FLIGHT.cy);
  });

  it('always flies inside the picture, under the logo and its stripe, above the front hill', () => {
    fc.assert(
      fc.property(msArb, (ms) => {
        const p = ghostFlightAt(ms);
        expect(p.x).toBeGreaterThanOrEqual(4);
        expect(p.x + HOME_GHOST_SIZE).toBeLessThanOrEqual(TV_HOME_W - 4);
        expect(p.y).toBeGreaterThanOrEqual(TV_HOME.logoTop + 24 + 6 + 8 + 4);
        expect(p.y + HOME_GHOST_SIZE).toBeLessThanOrEqual(TV_HOME.groundTop);
      }),
      { numRuns: 300 },
    );
  });

  it('moves on whole even pixels (the 2x ghost stays on the art grid) and glides: at most 2 px a frame', () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 1e6, noNaN: true }), (ms) => {
        const a = ghostFlightAt(ms);
        const b = ghostFlightAt(ms + 1000 / 60);
        expect(a.x % 2).toBe(0);
        expect(a.y % 2).toBe(0);
        expect(Math.abs(b.x - a.x)).toBeLessThanOrEqual(2);
        expect(Math.abs(b.y - a.y)).toBeLessThanOrEqual(2);
      }),
      { numRuns: 300 },
    );
  });

  it('repeats its flight every period', () => {
    for (const ms of [0, 1234, 5678, 9000]) {
      const lcm = GHOST_FLIGHT.periodMs * GHOST_FLIGHT.bobMs;
      expect(ghostFlightAt(ms + lcm)).toEqual(ghostFlightAt(ms));
    }
  });

  it('leaves a short trail of steady sparkles inside the picture, thinning behind the ghost', () => {
    fc.assert(
      fc.property(msArb, (ms) => {
        const dots = ghostTrailAt(ms);
        expect(dots).toHaveLength(TRAIL_LENGTH);
        for (const d of dots) {
          expect(d.x).toBeGreaterThanOrEqual(1);
          expect(d.x).toBeLessThan(TV_HOME_W - 1);
          expect(d.y).toBeGreaterThanOrEqual(1);
          expect(d.y).toBeLessThan(TV_HOME_H - 1);
        }
        // Each sparkle keeps its size and tone at every moment: it moves, it never blinks.
        expect(dots.map((d) => `${d.size}${d.tone}`)).toEqual(ghostTrailAt(0).map((d) => `${d.size}${d.tone}`));
        for (let i = 1; i < dots.length; i++) expect(dots[i]!.size).toBeLessThanOrEqual(dots[i - 1]!.size);
      }),
      { numRuns: 200 },
    );
  });
});

describe('the TV start screen: the painted picture', () => {
  it.each([
    ['night', false],
    ['day', false],
    ['night', true],
    ['day', true],
  ] as const)('%s (high contrast %s) is opaque and uses only room colours', (theme, hc) => {
    const r = paintTvHome(TV_HOME_W, TV_HOME_H, theme, hc);
    expect(r.width).toBe(TV_HOME_W);
    expect(r.height).toBe(TV_HOME_H);
    const bad = [...r.pixels].filter((v) => v === CLEAR || v >= ROOM_COLOURS.length);
    expect(bad).toEqual([]);
  });

  it('shows a blue day sky and a dark night sky, and flat black with one white line in high contrast', () => {
    const day = paintTvHome(TV_HOME_W, TV_HOME_H, 'day', false);
    const night = paintTvHome(TV_HOME_W, TV_HOME_H, 'night', false);
    const sky = new Set<number>([DAY_INDEX.daySkyDeep, DAY_INDEX.daySky, DAY_INDEX.daySkyLight]);
    expect(sky.has(day.pixels[2 * TV_HOME_W + 2]!)).toBe(true);
    expect(night.pixels[2 * TV_HOME_W + 2]).toBe(TOKEN_INDEX.indigoDeep);
    const hc = new Set(paintTvHome(TV_HOME_W, TV_HOME_H, 'night', true).pixels);
    expect(hc).toEqual(new Set([TOKEN_INDEX.ink, TOKEN_INDEX.cream]));
  });

  it('keeps the purpose line readable: the front hill under it is one colour at least 7:1 against cream', () => {
    for (const theme of ['night', 'day'] as const) {
      const r = paintTvHome(TV_HOME_W, TV_HOME_H, theme, false);
      const band = new Set<number>();
      for (let y = TV_HOME.textTop; y < TV_HOME_H - 2; y++) {
        for (let x = 30; x < TV_HOME_W - 40; x++) band.add(r.pixels[y * TV_HOME_W + x]!);
      }
      expect(band.size, theme).toBe(1);
      const colour = ROOM_COLOURS[[...band][0]!]!;
      expect(contrastRatio(roomHexOf('cream', false), roomHexOf(colour, false)), theme).toBeGreaterThanOrEqual(7);
    }
  });

  it('every day text pair is at least 7:1', () => {
    for (const { fg, bg } of DAY_TEXT_PAIRS) {
      expect(contrastRatio(roomHexOf(fg, false), roomHexOf(bg, false)), `${fg} on ${bg}`).toBeGreaterThanOrEqual(7);
    }
  });
});

describe('the TV start screen: the logo', () => {
  const rows = rasterizeText(CONSOLE_BRAND, 'gold').rows;

  it('is gold letters with a cream top edge, a pumpkin lower third, an ember extrude and one ink outline', () => {
    const logo = paintLogo(rows, 4, false);
    const used = new Set(logo.raster.pixels);
    for (const token of ['gold', 'cream', 'pumpkin', 'ember', 'ink'] as const) expect(used.has(TOKEN_INDEX[token]), token).toBe(true);
    for (const v of used) expect([TOKEN_INDEX.gold, TOKEN_INDEX.cream, TOKEN_INDEX.pumpkin, TOKEN_INDEX.ember, TOKEN_INDEX.ink, CLEAR]).toContain(v);
    // The letters' ink box is the text's ink at the scale.
    expect(logo.inkH).toBe(6 * 4);
    expect(logo.raster.width).toBe(logo.inkW + 2 + 2);
  });

  it('is flat yellow letters in high contrast', () => {
    const used = new Set(paintLogo(rows, 3, true).raster.pixels);
    expect(used).toEqual(new Set([TOKEN_INDEX.gold, CLEAR]));
  });
});

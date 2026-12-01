// The TV games menu's painted background and the logo (console-shell Requirements 28, 30).
import { describe, expect, it } from 'vitest';
import { rasterizeText } from '../../skeleton/src/console/art/font';
import { contrastRatio, roomHexOf, DAY_TEXT_PAIRS } from '../../skeleton/src/console/art/palette';
import { CONSOLE_BRAND } from '../../skeleton/src/console/brand';
import { CLEAR, DAY_INDEX, ROOM_COLOURS, TOKEN_INDEX } from '../../skeleton/src/console/room-art';
import { TV_HOME, TV_HOME_H, TV_HOME_W, paintLogo, paintTvHome } from '../../skeleton/src/console/tv-home-art';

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

  it('keeps text on the front hill readable: the front hill is one colour at least 7:1 against cream', () => {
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
  const rows = rasterizeText(CONSOLE_BRAND, 'gold', 'bold').rows;

  it('is gold letters with a cream top edge, a pumpkin lower third, an ember extrude and one ink outline', () => {
    const logo = paintLogo(rows, 4, false);
    const used = new Set(logo.raster.pixels);
    for (const token of ['gold', 'cream', 'pumpkin', 'ember', 'ink'] as const) expect(used.has(TOKEN_INDEX[token]), token).toBe(true);
    for (const v of used) expect([TOKEN_INDEX.gold, TOKEN_INDEX.cream, TOKEN_INDEX.pumpkin, TOKEN_INDEX.ember, TOKEN_INDEX.ink, CLEAR]).toContain(v);
    // The letters' ink box is the text's ink at the scale.
    // Capitals and digits: the cap height.
    expect(logo.inkH).toBe(7 * 4);
    expect(logo.raster.width).toBe(logo.inkW + 2 + 2);
  });

  it('is flat yellow letters in high contrast', () => {
    const used = new Set(paintLogo(rows, 3, true).raster.pixels);
    expect(used).toEqual(new Set([TOKEN_INDEX.gold, CLEAR]));
  });
});

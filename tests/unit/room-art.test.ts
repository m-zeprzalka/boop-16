import { describe, expect, it } from 'vitest';
import { computeLayout, type Layout, type Rect } from '../../skeleton/src/console/art/layout';
import { DAY_PALETTE, DAY_TOKENS, PALETTE_TOKENS, hexOf, roomHexOf } from '../../skeleton/src/console/art/palette';
import {
  CLEAR,
  DAY_INDEX,
  ROOM_COLOURS,
  TOKEN_INDEX,
  bayer,
  letterboxFloorCss,
  paintRoom,
  paintScreenGlow,
  planRoom,
  rasterToRgba,
  wallTileHex,
  windowParts,
  type RoomRaster,
} from '../../skeleton/src/console/room-art';

/** The review viewports: desktops, tablets both ways, phones both ways. */
const VIEWPORTS = [
  { cssWidth: 1280, cssHeight: 720, dpr: 1 },
  { cssWidth: 1280, cssHeight: 630, dpr: 1 },
  { cssWidth: 1920, cssHeight: 1080, dpr: 1 },
  { cssWidth: 1024, cssHeight: 768, dpr: 2 },
  { cssWidth: 768, cssHeight: 1024, dpr: 2 },
  { cssWidth: 1180, cssHeight: 820, dpr: 2 },
  { cssWidth: 820, cssHeight: 1180, dpr: 2 },
  { cssWidth: 390, cssHeight: 844, dpr: 3 },
  { cssWidth: 844, cssHeight: 390, dpr: 3 },
  { cssWidth: 360, cssHeight: 640, dpr: 1 },
] as const;

/** The shelf of the app: four cartridges, one shelf. */
const CARTRIDGES = 4;

const at = (r: RoomRaster, x: number, y: number): number => r.pixels[y * r.width + x] ?? -1;

function inside(outer: Rect, inner: Rect): boolean {
  return inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.w <= outer.x + outer.w && inner.y + inner.h <= outer.y + outer.h;
}

function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

describe.each(VIEWPORTS)('room art at $cssWidth x $cssHeight dpr $dpr', (vp) => {
  const layout: Layout = computeLayout(vp, { cartridges: CARTRIDGES });
  const tv = layout.regions.tvScreen;
  const art: Rect = { x: 0, y: 0, w: layout.artWidth, h: layout.artHeight };

  it.each([
    [false, 'night'],
    [true, 'night'],
    [false, 'day'],
    [true, 'day'],
  ] as const)('high contrast %s, %s: the TV screen is clear and every other pixel is a room colour', (hc, theme) => {
    const room = paintRoom(layout, hc, theme);
    expect(room.width).toBe(layout.artWidth);
    expect(room.height).toBe(layout.artHeight);
    const bad: string[] = [];
    for (let y = 0; y < room.height; y++) {
      for (let x = 0; x < room.width; x++) {
        const v = at(room, x, y);
        const onScreen = x >= tv.x && y >= tv.y && x < tv.x + tv.w && y < tv.y + tv.h;
        if (onScreen ? v !== CLEAR : !(v >= 0 && v < ROOM_COLOURS.length)) bad.push(`${x},${y}=${v}`);
      }
    }
    expect(bad.slice(0, 5)).toEqual([]);
  });

  it('wraps the screen hole exactly with a 1-px ink edge (white in high contrast)', () => {
    for (const [hc, edge] of [[false, TOKEN_INDEX.ink], [true, TOKEN_INDEX.cream]] as const) {
      const room = paintRoom(layout, hc);
      for (let x = tv.x - 1; x <= tv.x + tv.w; x++) {
        expect(at(room, x, tv.y - 1)).toBe(edge);
        expect(at(room, x, tv.y + tv.h)).toBe(edge);
      }
      for (let y = tv.y; y < tv.y + tv.h; y++) {
        expect(at(room, tv.x - 1, y)).toBe(edge);
        expect(at(room, tv.x + tv.w, y)).toBe(edge);
      }
    }
  });

  it.each(['night', 'day'] as const)('high contrast (%s) uses only the black, white, yellow and orange set', (theme) => {
    const allowed = new Set(['#000000', '#ffffff', '#ffff00', '#ff8f2e']);
    const room = paintRoom(layout, true, theme);
    const used = new Set<string>();
    for (const v of room.pixels) {
      const colour = ROOM_COLOURS[v];
      if (colour !== undefined) used.add(roomHexOf(colour, true));
    }
    for (const hex of used) expect(allowed.has(hex), hex).toBe(true);
  });

  const portraitPhone = layout.orientation === 'portrait' && layout.phone;

  it('places every decoration inside the canvas and off the TV, the bookcase, the console strip and the wall keys', () => {
    const plan = planRoom(layout);
    const { bookcase, consoleBody, tvCabinet, theme, language } = layout.regions;
    const lamp = plan.lamp === null ? null : { x: plan.lamp.x, y: plan.lamp.y, w: 14, h: 24 };
    for (const r of [plan.window, lamp, plan.rug, plan.panel, plan.brandPlate?.rect, ...plan.ports]) {
      if (r === null || r === undefined) continue;
      expect(inside(art, r), JSON.stringify(r)).toBe(true);
      expect(Number.isInteger(r.x) && Number.isInteger(r.y) && Number.isInteger(r.w) && Number.isInteger(r.h)).toBe(true);
    }
    if (lamp !== null) {
      for (const other of [tvCabinet, bookcase, consoleBody, layout.regions.window, theme, language]) {
        expect(overlaps(lamp, other), JSON.stringify(other)).toBe(false);
      }
    }
    if (plan.window !== null) {
      for (const other of [tvCabinet, bookcase, consoleBody, theme, language]) expect(overlaps(plan.window, other)).toBe(false);
    }
    expect(plan.floorY).toBeLessThan(layout.artHeight);
    expect(plan.floorY).toBeGreaterThan(consoleBody.y);
    // The control panel is the cabinet's right side, beside the screen.
    expect(plan.panel.x).toBe(tv.x + tv.w);
    expect(plan.panel.x + plan.panel.w).toBe(tvCabinet.x + tvCabinet.w);
  });

  it('shows a window with the moon everywhere but on a phone held upright, the lamp only on a landscape desktop or tablet', () => {
    const plan = planRoom(layout);
    if (portraitPhone) {
      expect(plan.window).toBeNull();
      expect(plan.moon).toBeNull();
    } else {
      expect(plan.window).not.toBeNull();
      expect(plan.moon).not.toBeNull();
    }
    if (layout.orientation === 'portrait' || layout.phone) expect(plan.lamp).toBeNull();
    else expect(plan.lamp).not.toBeNull();
  });

  it('hangs the bunting between the two wall keys on a phone held upright, above the TV on a tall landscape grid, clear of the antennas', () => {
    const plan = planRoom(layout);
    const b = plan.bunting;
    const { theme, language, tvCabinet } = layout.regions;
    if (portraitPhone) {
      expect(b).not.toBeNull();
      if (b === null) return;
      expect(b.x0).toBeGreaterThanOrEqual(language.x + language.w);
      expect(b.x1).toBeLessThanOrEqual(theme.x);
    } else if (layout.orientation === 'portrait' || layout.artHeight < 400) {
      expect(b).toBeNull();
    }
    if (b === null) return;
    expect(b.y + b.sag + 11).toBeLessThan(tvCabinet.y - 14);
    expect(b.x0).toBeGreaterThanOrEqual(0);
    expect(b.x1).toBeLessThan(layout.artWidth);
  });

  it('puts the moon in the right half of the window, on the side of the CRT reflection', () => {
    const plan = planRoom(layout);
    const win = layout.regions.window;
    if (plan.moon === null) return;
    expect(plan.moon.x).toBeGreaterThanOrEqual(win.x + win.w / 2);
    expect(plan.moon.x + 16).toBeLessThanOrEqual(win.x + win.w);
    expect(plan.moon.y).toBeGreaterThanOrEqual(win.y);
  });

  it('gives the window depth: the glass sits inside the casing and its reveal, the sill below, the curtains on the sides', () => {
    const win = planRoom(layout).window;
    if (win === null) return;
    const parts = windowParts(win);
    expect(inside(parts.casing, parts.glass)).toBe(true);
    expect(parts.glass.x - parts.casing.x).toBeGreaterThanOrEqual(6);
    expect(parts.sill.y).toBeGreaterThanOrEqual(parts.casing.y + parts.casing.h - 1);
    expect(parts.sill.w).toBeGreaterThan(parts.casing.w);
    expect(parts.casing.x).toBeLessThan(win.x + parts.curtainW);
    expect(parts.glass.h).toBeGreaterThanOrEqual(30);
  });

  it('paints the day look: butter wallpaper and a blue sky in the window, no lamp glow', () => {
    const day = paintRoom(layout, false, 'day');
    const night = paintRoom(layout, false, 'night');
    const dayWall = new Set<number>([DAY_INDEX.dayWall, DAY_INDEX.dayWallShade, DAY_INDEX.dayWallLight]);
    expect(dayWall.has(at(day, 1, 1))).toBe(true);
    expect(dayWall.has(at(night, 1, 1))).toBe(false);
    const plan = planRoom(layout);
    if (plan.window !== null) {
      const glass = windowParts(plan.window).glass;
      const sky = new Set<number>([DAY_INDEX.daySkyDeep, DAY_INDEX.daySky, DAY_INDEX.daySkyLight]);
      expect(sky.has(at(day, glass.x + 1, glass.y + 1))).toBe(true);
    }
    if (plan.lampLight !== null) {
      // By day the lamp is off: no gold glow on the wall beside it.
      const { x, y } = plan.lampLight;
      for (let dx = -12; dx <= 12; dx++) {
        const v = at(day, x + dx, y + 12);
        if (v >= 0 && v !== CLEAR) expect(v).not.toBe(TOKEN_INDEX.gold);
      }
    }
  });

  it('fits the brand plate on the console strip, in the key row or on the deck beside the slot, clear of every key', () => {
    const plate = planRoom(layout).brandPlate;
    expect(plate).not.toBeNull();
    if (plate === null) return;
    const { slot, hatch, eject, bigScreen, consoleBody, led } = layout.regions;
    const apart = (a: { x: number; y: number; w: number; h: number }, b: typeof a): boolean =>
      a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
    for (const key of [slot, hatch, eject, bigScreen, led]) expect(apart(plate.rect, key)).toBe(true);
    if (plate.rect.y >= eject.y) {
      // In the key row: between End (and the LED) and the big screen key.
      expect(plate.rect.x).toBeGreaterThanOrEqual(eject.x + eject.w);
      expect(plate.rect.x + plate.rect.w).toBeLessThanOrEqual(bigScreen.x);
    } else {
      // On the deck: right of the slot, above the keys.
      expect(plate.rect.x).toBeGreaterThanOrEqual(slot.x + slot.w);
      expect(plate.rect.y + plate.rect.h).toBeLessThanOrEqual(eject.y);
    }
    expect(inside(consoleBody, plate.rect)).toBe(true);
    expect(plate.scale).toBeGreaterThanOrEqual(1);
    expect(plate.scale).toBeLessThanOrEqual(layout.glyphScale);
  });
});

describe('room art helpers', () => {
  it('is deterministic', () => {
    const layout = computeLayout({ cssWidth: 1280, cssHeight: 720, dpr: 1 });
    expect(paintRoom(layout, false).pixels).toEqual(paintRoom(layout, false).pixels);
  });

  it('uses an ordered Bayer 4x4 threshold that tiles every 4 px', () => {
    const seen = new Set<number>();
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) seen.add(bayer(x, y));
    expect(seen.size).toBe(16);
    expect(bayer(5, 6)).toBe(bayer(1, 2));
    for (const v of seen) expect(v > 0 && v < 1).toBe(true);
  });

  it('paints the TV picture opaque, flat black in high contrast', () => {
    const normal = paintScreenGlow(320, 240, false);
    expect(normal.pixels.every((v) => v === TOKEN_INDEX.indigoDeep || v === TOKEN_INDEX.indigo)).toBe(true);
    expect(normal.pixels.some((v) => v === TOKEN_INDEX.indigo)).toBe(true);
    expect(paintScreenGlow(320, 240, true).pixels.every((v) => v === TOKEN_INDEX.ink)).toBe(true);
    const day = paintScreenGlow(320, 240, false, 'day');
    expect(day.pixels.every((v) => v === DAY_INDEX.daySky || v === DAY_INDEX.daySkyLight)).toBe(true);
    expect(paintScreenGlow(320, 240, true, 'day').pixels.every((v) => v === TOKEN_INDEX.ink)).toBe(true);
  });

  it('stores the day colours after the 16 console tokens and turns them into their hex', () => {
    expect(ROOM_COLOURS).toHaveLength(PALETTE_TOKENS.length + DAY_TOKENS.length);
    const raster: RoomRaster = { width: 1, height: 1, pixels: Uint8Array.from([DAY_INDEX.daySky]) };
    const n = Number.parseInt(DAY_PALETTE.daySky.slice(1), 16);
    expect([...rasterToRgba(raster, false)]).toEqual([(n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff, 255]);
  });

  it('gives the letterbox the wallpaper of the look', () => {
    const night = wallTileHex('night', false);
    const day = wallTileHex('day', false);
    expect(night.flat()).toContain(hexOf('indigo', false));
    expect(day.flat()).toContain(DAY_PALETTE.dayWall);
    expect(day.flat()).not.toContain(hexOf('indigo', false));
    expect(new Set(wallTileHex('day', true).flat())).toEqual(new Set(['#000000']));
  });

  it('turns a raster into RGBA with clear pixels transparent', () => {
    const raster: RoomRaster = { width: 2, height: 1, pixels: Uint8Array.from([TOKEN_INDEX.gold, CLEAR]) };
    expect([...rasterToRgba(raster, false)]).toEqual([0xff, 0xd5, 0x4f, 255, 0, 0, 0, 0]);
    expect([...rasterToRgba(raster, true)].slice(0, 4)).toEqual([0xff, 0xff, 0x00, 255]);
  });

  it('continues the skirting and floor into the letterbox with hard stops only', () => {
    const layout = computeLayout({ cssWidth: 1920, cssHeight: 1080, dpr: 1 });
    const css = letterboxFloorCss(layout, 60, 1, false);
    const floorY = planRoom(layout).floorY;
    expect(css.startsWith('linear-gradient(to bottom, transparent 0px')).toBe(true);
    expect(css).toContain(`transparent ${60 + (floorY - 4) * layout.cssPerArt}px`);
    expect(css).toContain(`${hexOf('woodDark', false)} 100%`);
    // Every colour band starts exactly where the previous one ends: no soft blend.
    const stops = [...css.matchAll(/(#[0-9a-f]{6}|transparent) ([\d.]+)(px|%)/g)].map((m) => `${m[2]}${m[3]}`);
    for (let i = 1; i + 1 < stops.length; i += 2) expect(stops[i]).toBe(stops[i + 1]);
    expect(letterboxFloorCss(layout, 60, 1, true)).not.toContain(hexOf('woodDark', false));
    expect(letterboxFloorCss(layout, 60, 1, false, 'day')).toContain(`${DAY_PALETTE.dayFloor} 100%`);
  });
});

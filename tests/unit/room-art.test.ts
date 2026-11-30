import { describe, expect, it } from 'vitest';
import { computeLayout, type Layout, type Rect } from '../../skeleton/src/console/art/layout';
import { PALETTE_TOKENS, hexOf } from '../../skeleton/src/console/art/palette';
import {
  CLEAR,
  TOKEN_INDEX,
  bayer,
  letterboxFloorCss,
  paintRoom,
  paintScreenGlow,
  planRoom,
  rasterToRgba,
  type RoomRaster,
} from '../../skeleton/src/console/room-art';

/** The review viewports plus the two 1280-class desktop windows. */
const VIEWPORTS = [
  { cssWidth: 1280, cssHeight: 720, dpr: 1 },
  { cssWidth: 1280, cssHeight: 630, dpr: 1 },
  { cssWidth: 1920, cssHeight: 1080, dpr: 1 },
  { cssWidth: 390, cssHeight: 844, dpr: 3 },
  { cssWidth: 844, cssHeight: 390, dpr: 3 },
  { cssWidth: 360, cssHeight: 640, dpr: 1 },
] as const;

const at = (r: RoomRaster, x: number, y: number): number => r.pixels[y * r.width + x] ?? -1;

function inside(outer: Rect, inner: Rect): boolean {
  return inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.w <= outer.x + outer.w && inner.y + inner.h <= outer.y + outer.h;
}

function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

describe.each(VIEWPORTS)('room art at $cssWidth x $cssHeight dpr $dpr', (vp) => {
  const layout: Layout = computeLayout(vp);
  const tv = layout.regions.tvScreen;
  const art: Rect = { x: 0, y: 0, w: layout.artWidth, h: layout.artHeight };

  it.each([false, true])('high contrast %s: the TV screen is clear and every other pixel is a palette colour', (hc) => {
    const room = paintRoom(layout, hc);
    expect(room.width).toBe(layout.artWidth);
    expect(room.height).toBe(layout.artHeight);
    const bad: string[] = [];
    for (let y = 0; y < room.height; y++) {
      for (let x = 0; x < room.width; x++) {
        const v = at(room, x, y);
        const onScreen = x >= tv.x && y >= tv.y && x < tv.x + tv.w && y < tv.y + tv.h;
        if (onScreen ? v !== CLEAR : !(v >= 0 && v < PALETTE_TOKENS.length)) bad.push(`${x},${y}=${v}`);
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

  it('high contrast uses only the black, white, yellow and orange set', () => {
    const allowed = new Set(['#000000', '#ffffff', '#ffff00', '#ff8f2e']);
    const room = paintRoom(layout, true);
    const used = new Set<string>();
    for (const v of room.pixels) {
      const token = PALETTE_TOKENS[v];
      if (token !== undefined) used.add(hexOf(token, true));
    }
    for (const hex of used) expect(allowed.has(hex), hex).toBe(true);
  });

  it('places every decoration inside the canvas and off the TV, the bookcase and the console strip', () => {
    const plan = planRoom(layout);
    const { bookcase, consoleBody, tvCabinet } = layout.regions;
    const lamp = plan.lamp === null ? null : { x: plan.lamp.x, y: plan.lamp.y, w: 14, h: 24 };
    for (const r of [plan.window, lamp, plan.rug, plan.panel, plan.brandPlate?.rect]) {
      if (r === null || r === undefined) continue;
      expect(inside(art, r), JSON.stringify(r)).toBe(true);
      expect(Number.isInteger(r.x) && Number.isInteger(r.y) && Number.isInteger(r.w) && Number.isInteger(r.h)).toBe(true);
    }
    if (lamp !== null) {
      for (const other of [tvCabinet, bookcase, consoleBody, layout.regions.window]) expect(overlaps(lamp, other)).toBe(false);
    }
    expect(plan.lamp).not.toBeNull();
    expect(plan.moon).not.toBeNull();
    expect(plan.floorY).toBeLessThan(layout.artHeight);
    expect(plan.floorY).toBeGreaterThan(consoleBody.y);
    // The control panel is the cabinet's right side, beside the screen.
    expect(plan.panel.x).toBe(tv.x + tv.w);
    expect(plan.panel.x + plan.panel.w).toBe(tvCabinet.x + tvCabinet.w);
  });

  it('puts the moon in the right half of the window, on the side of the CRT reflection', () => {
    const plan = planRoom(layout);
    const win = layout.regions.window;
    expect(plan.moon).not.toBeNull();
    if (plan.moon === null) return;
    expect(plan.moon.x).toBeGreaterThanOrEqual(win.x + win.w / 2);
    expect(plan.moon.x + 16).toBeLessThanOrEqual(win.x + win.w);
    expect(plan.moon.y).toBeGreaterThanOrEqual(win.y);
  });

  it('fits the brand plate on the console strip, beside or under the slot, clear of every key', () => {
    const plate = planRoom(layout).brandPlate;
    expect(plate).not.toBeNull();
    if (plate === null) return;
    const { slot, hatch, eject, bigScreen, consoleBody } = layout.regions;
    const apart = (a: { x: number; y: number; w: number; h: number }, b: typeof a): boolean =>
      a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
    for (const key of [slot, hatch, eject, bigScreen]) expect(apart(plate.rect, key)).toBe(true);
    expect(plate.rect.x).toBeGreaterThanOrEqual(eject.x + eject.w);
    expect(plate.rect.x + plate.rect.w).toBeLessThanOrEqual(bigScreen.x);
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
  });
});

import { describe, expect, it } from 'vitest';
import {
  computeLayout,
  toCssRect,
  type Layout,
  type Viewport,
} from '../../skeleton/src/console/art/layout';
import { DEGENERATE, minSideCss } from '../helpers/layout-viewports';

const vp = (cssWidth: number, cssHeight: number, dpr = 1): Viewport => ({ cssWidth, cssHeight, dpr });

/** Share of the limiting viewport dimension the canvas covers. */
function fill(layout: Layout, v: Viewport): number {
  const fitW = Math.floor(v.cssWidth * v.dpr) / layout.artWidth;
  const fitH = Math.floor(v.cssHeight * v.dpr) / layout.artHeight;
  return fitW <= fitH ? layout.canvasCssWidth / v.cssWidth : layout.canvasCssHeight / v.cssHeight;
}

/** The displayed canvas is never larger than the window. */
function expectInsideWindow(layout: Layout, v: Viewport): void {
  expect(layout.canvasCssWidth).toBeLessThanOrEqual(v.cssWidth);
  expect(layout.canvasCssHeight).toBeLessThanOrEqual(v.cssHeight);
}

describe('computeLayout orientation', () => {
  it.each([
    [1280, 720, 'landscape'],
    [1920, 1080, 'landscape'],
    [844, 390, 'landscape'],
    [800, 800, 'landscape'],
    [799, 800, 'portrait'],
    [390, 844, 'portrait'],
    [768, 1024, 'portrait'],
  ] as const)('%ix%i is %s', (w, h, orientation) => {
    expect(computeLayout(vp(w, h)).orientation).toBe(orientation);
  });
});

describe('computeLayout anchors', () => {
  it('1280x630 dpr 1: fit 1.97 is linear (never rounded up to 2), 96-CSS targets, inside the window', () => {
    const v = vp(1280, 630);
    const layout = computeLayout(v);
    expect(layout.artWidth).toBe(650);
    expect(layout.artHeight).toBe(320);
    expect(layout.filtering).toBe('linear');
    expect(layout.prescale).toBe(2);
    expect(layout.displayScale).toBeCloseTo(630 / 320, 12);
    expect(layout.cssPerArt).toBeCloseTo(630 / 320, 12);
    expectInsideWindow(layout, v);
    expect(layout.canvasCssHeight).toBeCloseTo(630, 9);
    for (const slot of layout.cartridgeSlots(12)) expect(minSideCss(slot, layout)).toBeGreaterThanOrEqual(96);
    expect(minSideCss(layout.regions.eject, layout)).toBeGreaterThanOrEqual(96);
    expect(minSideCss(layout.regions.hatch, layout)).toBeGreaterThanOrEqual(48);
    expect(fill(layout, v)).toBeGreaterThanOrEqual(0.95);
    expect(layout.glyphScale).toBe(1);
  });

  it('1366x657 dpr 1: fit 2.05 snaps down to 2, long side re-chosen to fill the width', () => {
    const v = vp(1366, 657);
    const layout = computeLayout(v);
    expect(layout).toMatchObject({ filtering: 'nearest', prescale: 2, displayScale: 2, cssPerArt: 2 });
    expect(layout.artWidth).toBe(683);
    expect(layout.artHeight).toBe(320);
    expect(layout.canvasCssWidth).toBe(1366);
    expect(layout.canvasCssHeight).toBe(640);
    expectInsideWindow(layout, v);
    expect(fill(layout, v)).toBeGreaterThanOrEqual(0.95);
  });

  it('390x844 dpr 3: portrait with glyph scale 2 or more, inside the window', () => {
    const v = vp(390, 844, 3);
    const layout = computeLayout(v);
    expect(layout.orientation).toBe('portrait');
    expect(layout.artWidth).toBe(360);
    expect(layout.glyphScale).toBeGreaterThanOrEqual(2);
    expect(10 * layout.glyphScale * layout.cssPerArt).toBeGreaterThanOrEqual(16);
    expectInsideWindow(layout, v);
    expect(fill(layout, v)).toBeGreaterThanOrEqual(0.95);
  });

  // Property 4 counterexample (seed -1601660463): the floored device width
  // gives cssPerArt 0.9995, so a 44-art-px summary button was 43.98 CSS.
  it.each([
    [643, 320],
    [360, 641],
  ])('%ix%i dpr 1.5: summary button >= 44 CSS', (w, h) => {
    const layout = computeLayout(vp(w, h, 1.5));
    expect(layout.cssPerArt).toBeLessThan(1);
    expect(minSideCss(layout.summaryButton, layout)).toBeGreaterThanOrEqual(44);
  });
});

describe('computeLayout TV dialog bands', () => {
  // "Graj jeszcze raz" and "Wróć na półkę" are the widest captions (16 and 13 cells).
  const WIDEST_CAPTION_CELLS = 16;
  const POINTER_COLUMN = 6 + 10 + 4 + 4; // left pad, pointer at scale 1, bob, gap (per glyph scale: 10F)

  it.each([
    ['1280x630', vp(1280, 630)],
    ['1920x1080', vp(1920, 1080)],
    ['390x844@3', vp(390, 844, 3)],
    ['844x390@3', vp(844, 390, 3)],
    ['643x320@1.5', vp(643, 320, 1.5)],
  ] as const)('%s: dialog, play again, EJECT and back to shelf stack top to bottom inside the TV', (_name, v) => {
    const layout = computeLayout(v);
    const tv = layout.regions.tvScreen;
    const [again, eject] = layout.choiceButtons;
    const back = layout.summaryButton;
    const F = layout.glyphScale;
    for (const r of [layout.dialog, again, eject, back]) {
      expect(r.x).toBeGreaterThanOrEqual(tv.x);
      expect(r.x + r.w).toBeLessThanOrEqual(tv.x + tv.w);
      expect(r.y).toBeGreaterThanOrEqual(tv.y);
      expect(r.y + r.h).toBeLessThanOrEqual(tv.y + tv.h);
    }
    expect(again.y).toBeGreaterThan(layout.dialog.y + layout.dialog.h);
    expect(eject.y).toBeGreaterThan(again.y + again.h - 1);
    expect(back.y).toBeGreaterThan(eject.y + eject.h - 1);
    // Full-width bands: the widest caption fits on one line next to the pointer at glyph scale F.
    for (const r of [again, eject, back]) {
      expect(r.w).toBe(again.w);
      expect(WIDEST_CAPTION_CELLS * 8 * F + POINTER_COLUMN + 10 * (F - 1) + 6).toBeLessThanOrEqual(r.w);
      expect(r.h).toBeGreaterThanOrEqual(10 * F + 4);
    }
    // The dialog holds its full 4-line budget at glyph scale F.
    expect(layout.dialog.h).toBeGreaterThanOrEqual(layout.textLineBudget.dialog * 10 * F);
  });
});

describe('computeLayout filtering', () => {
  it('an exact integer fit is nearest-neighbour', () => {
    const layout = computeLayout(vp(1280, 720));
    expect(layout).toMatchObject({ filtering: 'nearest', prescale: 2, displayScale: 2 });
  });

  it('a fit at most 3% above an integer snaps down to it with nearest-neighbour', () => {
    // fit = 1318 / 640 = 2.0594, 2.97% above 2
    const v = vp(1318, 1000);
    const layout = computeLayout(v);
    expect(layout).toMatchObject({ filtering: 'nearest', prescale: 2, displayScale: 2 });
    expect(layout.artWidth).toBe(640);
    expect(layout.artHeight).toBe(480);
    expect(layout.canvasCssWidth).toBe(1280);
    expectInsideWindow(layout, v);
  });

  it('a wide window at most 3% above an integer re-chooses the width for that integer', () => {
    // 1318x630: fit = 630 / 320 = 1.97 is linear; 1318x655: fit = 655 / 320 = 2.047, 2.3% above 2
    const v = vp(1318, 655);
    const layout = computeLayout(v);
    expect(layout).toMatchObject({ filtering: 'nearest', prescale: 2, displayScale: 2 });
    expect(layout.artHeight).toBe(320);
    expect(layout.artWidth).toBe(659);
    expect(layout.canvasCssWidth).toBe(1318);
    expectInsideWindow(layout, v);
  });

  it('a fit just over 3% above an integer is linear with the ceil prescale at the fitted size', () => {
    // fit = 1319 / 640 = 2.0609, 3.05% above 2
    const v = vp(1319, 1000);
    const layout = computeLayout(v);
    expect(layout.filtering).toBe('linear');
    expect(layout.prescale).toBe(3);
    expect(layout.displayScale).toBeCloseTo(1319 / 640, 12);
    expect(layout.canvasCssWidth).toBeCloseTo(1319, 9);
    expectInsideWindow(layout, v);
  });

  it('a fit just below an integer is linear, never rounded up past the window', () => {
    // fit = 1242 / 640 = 1.9406, 2.97% below 2: snapping up would overflow by 38 CSS px
    const v = vp(1242, 1000);
    const layout = computeLayout(v);
    expect(layout.artWidth).toBe(640);
    expect(layout.filtering).toBe('linear');
    expect(layout.prescale).toBe(2);
    expect(layout.displayScale).toBeCloseTo(1242 / 640, 12);
    expect(layout.canvasCssWidth).toBeCloseTo(1242, 9);
    expectInsideWindow(layout, v);
  });

  it('a 1024x768 tablet is linear at fit 1.6 with prescale 2 and fills the whole window (640x480 art)', () => {
    const layout = computeLayout(vp(1024, 768));
    expect(layout.filtering).toBe('linear');
    expect(layout.prescale).toBe(2);
    expect(layout.displayScale).toBeCloseTo(1.6, 12);
    expect(layout.artWidth).toBe(640);
    expect(layout.artHeight).toBe(480);
    expect(layout.canvasCssWidth).toBeCloseTo(1024, 9);
    expect(layout.canvasCssHeight).toBeCloseTo(768, 9);
  });

  it('a 768x1024 tablet held upright fills the whole window (480x640 art)', () => {
    const layout = computeLayout(vp(768, 1024, 2));
    expect(layout.orientation).toBe('portrait');
    expect(layout.artWidth).toBe(480);
    expect(layout.artHeight).toBe(640);
    expect(layout.canvasCssWidth).toBeCloseTo(768, 9);
    expect(layout.canvasCssHeight).toBeCloseTo(1024, 9);
  });

  it('a 1280x720 desktop fills the window at exactly 2 CSS px per art px (640x360 art)', () => {
    const layout = computeLayout(vp(1280, 720));
    expect(layout).toMatchObject({ filtering: 'nearest', prescale: 2, artWidth: 640, artHeight: 360 });
    expect(layout.canvasCssWidth).toBe(1280);
    expect(layout.canvasCssHeight).toBe(720);
  });
});

describe('computeLayout degenerate viewports', () => {
  it.each(DEGENERATE.map((v) => [`${v.cssWidth}x${v.cssHeight}@${v.dpr}`, v] as const))(
    '%s gives a usable layout',
    (_name, v) => {
      const layout = computeLayout(v);
      expect(Number.isInteger(layout.prescale)).toBe(true);
      expect(layout.prescale).toBeGreaterThanOrEqual(1);
      expect(Number.isInteger(layout.glyphScale)).toBe(true);
      expect(layout.glyphScale).toBeGreaterThanOrEqual(1);
      for (const n of [layout.cssPerArt, layout.displayScale, layout.canvasCssWidth, layout.canvasCssHeight]) {
        expect(Number.isFinite(n) && n > 0).toBe(true);
      }
      expect(layout.regions.tvScreen).toMatchObject({ w: 320, h: 240 });
      const badSize = ![v.cssWidth, v.cssHeight].every((s) => Number.isFinite(s) && s > 0);
      if (badSize) {
        expect(layout.orientation).toBe('landscape');
        // The fallback is a 1280x720 window: 640x360 art.
        expect(layout.artWidth).toBe(640);
        expect(layout.artHeight).toBe(360);
      }
    },
  );
});

describe('cartridgeSlots', () => {
  const layouts = [
    ['landscape', computeLayout(vp(1280, 630))],
    ['portrait', computeLayout(vp(390, 844, 3))],
  ] as const;

  it.each(layouts)('%s: 6 spines per shelf, second shelf below, at most 12', (_name, layout) => {
    const slots = layout.cartridgeSlots(12);
    const top = slots.slice(0, 6);
    const bottom = slots.slice(6);
    for (const shelf of [top, bottom]) {
      expect(new Set(shelf.map((r) => r.y)).size).toBe(1);
      for (let i = 1; i < shelf.length; i++) expect(shelf[i]!.x).toBeGreaterThan(shelf[i - 1]!.x);
    }
    expect(bottom[0]!.x).toBe(top[0]!.x);
    expect(bottom[0]!.y).toBeGreaterThan(top[0]!.y);
    expect(layout.cartridgeSlots(13)).toHaveLength(12);
  });

  it.each(layouts)('%s: cartridgeSlots(n) is a prefix of cartridgeSlots(n + 1)', (_name, layout) => {
    for (let n = 1; n <= 11; n++) {
      expect(layout.cartridgeSlots(n)).toEqual(layout.cartridgeSlots(n + 1).slice(0, n));
    }
  });
});

describe('toCssRect', () => {
  it('scales every field by cssPerArt', () => {
    expect(toCssRect({ x: 10, y: 20, w: 30, h: 40 }, { cssPerArt: 1.5 })).toEqual({ x: 15, y: 30, w: 45, h: 60 });
  });

  it('maps the EJECT rect of a 1280x720 layout to CSS px', () => {
    const layout = computeLayout(vp(1280, 720));
    const { eject } = layout.regions;
    expect(toCssRect(eject, layout)).toEqual({ x: eject.x * 2, y: eject.y * 2, w: eject.w * 2, h: eject.h * 2 });
  });
});

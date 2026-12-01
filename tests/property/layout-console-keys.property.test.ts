// Feature: console-shell, Property 22: The console keys are one height, the wall keys are usable, and a short shelf keeps every layout rule
// **Validates: Requirements 24.1, 24.5, 25.1, 25.3, 25.5, 26.3**
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { computeLayout, type Layout, type Rect, type Viewport } from '../../skeleton/src/console/art/layout';
import {
  ANCHORS,
  DPRS,
  anyViewportArb,
  describeViewport,
  interactiveRects,
  minSideCss,
  overlaps,
} from '../helpers/layout-viewports';

const inside = (outer: Rect, r: Rect): boolean =>
  r.x >= outer.x && r.y >= outer.y && r.x + r.w <= outer.x + outer.w && r.y + r.h <= outer.y + outer.h;

/** Windows of at least 1 CSS px per art px of the room layout: every phone, tablet and desktop. */
const supportedArb: fc.Arbitrary<Viewport> = fc.oneof(
  fc.integer({ min: 320, max: 2160 }).chain((h) =>
    fc.record({ cssWidth: fc.integer({ min: Math.max(640, h), max: 3840 }), cssHeight: fc.constant(h), dpr: fc.constantFrom(...DPRS) }),
  ),
  fc.integer({ min: 360, max: 2159 }).chain((w) =>
    fc.record({ cssWidth: fc.constant(w), cssHeight: fc.integer({ min: Math.max(640, w + 1), max: 3840 }), dpr: fc.constantFrom(...DPRS) }),
  ),
);

/** The tablets and phones the console is shown on, both ways round. */
const DEVICES: readonly Viewport[] = [
  { cssWidth: 1024, cssHeight: 768, dpr: 2 },
  { cssWidth: 768, cssHeight: 1024, dpr: 2 },
  { cssWidth: 820, cssHeight: 1180, dpr: 2 },
  { cssWidth: 1180, cssHeight: 820, dpr: 2 },
  { cssWidth: 1366, cssHeight: 1024, dpr: 2 },
  { cssWidth: 390, cssHeight: 844, dpr: 3 },
  { cssWidth: 844, cssHeight: 390, dpr: 3 },
  { cssWidth: 1280, cssHeight: 720, dpr: 1 },
];

const cartridgesArb = fc.integer({ min: 0, max: 12 });

function layoutsOf(vp: Viewport, cartridges: number): Layout[] {
  return [computeLayout(vp, { cartridges }), computeLayout(vp, { cartridges, theatre: true })];
}

describe('Property 22: console keys, wall keys and the short shelf', () => {
  it('EJECT, big screen and options are one height and stand in one row (one column on the big-screen strip)', () => {
    fc.assert(
      fc.property(anyViewportArb, cartridgesArb, (vp, cartridges) => {
        for (const layout of layoutsOf(vp, cartridges)) {
          const { eject, bigScreen, hatch } = layout.regions;
          const at = `${describeViewport(vp)} theatre=${layout.theatre}`;
          expect(bigScreen.h, at).toBe(eject.h);
          expect(hatch.h, at).toBe(eject.h);
          if (!(layout.theatre && layout.orientation === 'landscape')) {
            expect(bigScreen.y, at).toBe(eject.y);
            expect(hatch.y, at).toBe(eject.y);
          }
        }
      }),
      { numRuns: 300, examples: ANCHORS.map((v): [Viewport, number] => [v, 4]) },
    );
  });

  it('the console keys, the LED and the slot sit in the console body, the slot on the deck above the keys', () => {
    fc.assert(
      fc.property(supportedArb, cartridgesArb, (vp, cartridges) => {
        const layout = computeLayout(vp, { cartridges });
        const { consoleBody, eject, bigScreen, hatch, led, slot } = layout.regions;
        const at = describeViewport(vp);
        for (const r of [eject, bigScreen, hatch, led, slot]) expect(inside(consoleBody, r), `${JSON.stringify(r)} at ${at}`).toBe(true);
        expect(slot.y + slot.h, at).toBeLessThanOrEqual(eject.y);
        expect(led.x, at).toBeGreaterThanOrEqual(eject.x + eject.w);
        expect(led.x + led.w, at).toBeLessThanOrEqual(bigScreen.x);
      }),
      { numRuns: 300 },
    );
  });

  it('the day/night, language and sticker album keys are on the wall: one size, inside the art, >= 44 CSS, clear of every other key, hidden on the big screen', () => {
    fc.assert(
      fc.property(supportedArb, cartridgesArb, (vp, cartridges) => {
        const layout = computeLayout(vp, { cartridges });
        const { theme, language, album, tvCabinet, consoleBody, bookcase, caption, window } = layout.regions;
        const at = describeViewport(vp);
        for (const r of [theme, language, album]) {
          expect(inside(layout.regions.art, r), at).toBe(true);
          expect(minSideCss(r, layout), `${JSON.stringify(r)} at ${at}`).toBeGreaterThanOrEqual(44);
          for (const other of [tvCabinet, consoleBody, bookcase, caption, window]) expect(overlaps(r, other), at).toBe(false);
          expect([r.w, r.h], at).toEqual([theme.w, theme.h]);
        }
        expect(overlaps(album, theme) || overlaps(album, language) || overlaps(theme, language), at).toBe(false);
        const big = computeLayout(vp, { cartridges, theatre: true });
        expect(big.regions.theme.w * big.regions.theme.h).toBe(0);
        expect(big.regions.language.w * big.regions.language.h).toBe(0);
        expect(big.regions.album.w * big.regions.album.h).toBe(0);
      }),
      { numRuns: 300, examples: DEVICES.map((v): [Viewport, number] => [v, 4]) },
    );
  });

  it('with up to 6 cartridges the bookcase has one shelf, and the region, overlap and target rules still hold', () => {
    fc.assert(
      fc.property(anyViewportArb, fc.integer({ min: 0, max: 6 }), (vp, cartridges) => {
        const layout = computeLayout(vp, { cartridges });
        const at = describeViewport(vp);
        expect(layout.shelfRows, at).toBe(1);
        expect(layout.cartridgeSlots(12), at).toHaveLength(6);
        for (const [name, r] of Object.entries(layout.regions)) {
          expect(inside(layout.regions.art, r), `${name} ${JSON.stringify(r)} at ${at}`).toBe(true);
        }
        const rects = interactiveRects(layout, cartridges);
        for (let i = 0; i < rects.length; i++) {
          for (let j = i + 1; j < rects.length; j++) {
            expect(overlaps(rects[i]![1], rects[j]![1]), `${rects[i]![0]} vs ${rects[j]![0]} at ${at}`).toBe(false);
          }
        }
      }),
      { numRuns: 300, examples: DEVICES.map((v): [Viewport, number] => [v, 4]) },
    );
  });

  it('every key is >= 44 CSS on a supported window with one shelf too', () => {
    fc.assert(
      fc.property(supportedArb, fc.integer({ min: 1, max: 6 }), (vp, cartridges) => {
        const layout = computeLayout(vp, { cartridges });
        for (const [name, r] of interactiveRects(layout, cartridges)) {
          expect(minSideCss(r, layout), `${name} at ${describeViewport(vp)}`).toBeGreaterThanOrEqual(44);
        }
      }),
      { numRuns: 300, examples: DEVICES.map((v): [Viewport, number] => [v, 4]) },
    );
  });

  it('a phone held upright shows no window; a tablet held upright and every landscape device with one shelf do', () => {
    for (const vp of DEVICES) {
      const layout = computeLayout(vp, { cartridges: 4 });
      const shown = layout.regions.window.w * layout.regions.window.h > 0;
      const portraitPhone = layout.orientation === 'portrait' && layout.phone;
      expect(shown, describeViewport(vp)).toBe(!portraitPhone);
    }
  });

  it('a tablet shows the whole room with no letterbox, both ways round', () => {
    for (const vp of DEVICES.slice(0, 5)) {
      const layout = computeLayout(vp, { cartridges: 4 });
      expect(layout.canvasCssWidth / vp.cssWidth, describeViewport(vp)).toBeGreaterThan(0.99);
      expect(layout.canvasCssHeight / vp.cssHeight, describeViewport(vp)).toBeGreaterThan(0.99);
    }
  });
});

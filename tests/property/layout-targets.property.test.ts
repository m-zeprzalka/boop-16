// Feature: retro-redesign, Property 4: Targets and text meet the CSS-px minimums
// **Validates: Requirements 14.3, 14.4, 3.5**
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { computeLayout, type Viewport } from '../../skeleton/src/console/art/layout';
import {
  ANCHORS,
  DPRS,
  describeViewport,
  interactiveRects,
  minSideCss,
  slotCountArb,
  viewportArb,
} from '../helpers/layout-viewports';

const GLYPH_H = 10;

/** 1280x720-class desktop windows (Req 14.3). */
const DESKTOP_SIZES = [
  { cssWidth: 1280, cssHeight: 720 },
  { cssWidth: 1280, cssHeight: 630 },
  { cssWidth: 1366, cssHeight: 657 },
] as const;

/**
 * Supported viewports for the 44-CSS rule: at least 1 CSS px per art px,
 * i.e. landscape >= 640x320 CSS and portrait >= 360x640 CSS. Below that the
 * fixed 6-per-shelf grid beside the 320-px TV cannot give 44-CSS targets.
 */
const supportedViewportArb: fc.Arbitrary<Viewport> = fc.oneof(
  fc.integer({ min: 320, max: 3840 }).chain((h) =>
    fc.record({
      cssWidth: fc.integer({ min: Math.max(640, h), max: 3840 }),
      cssHeight: fc.constant(h),
      dpr: fc.constantFrom(...DPRS),
    }),
  ),
  fc.integer({ min: 360, max: 3839 }).chain((w) =>
    fc.record({
      cssWidth: fc.constant(w),
      cssHeight: fc.integer({ min: Math.max(640, w + 1), max: 3840 }),
      dpr: fc.constantFrom(...DPRS),
    }),
  ),
);

describe('Property 4: targets and text meet the CSS-px minimums', () => {
  it('at a 1280x720-class window, cartridges and EJECT are >= 96 CSS and the hatch >= 48 CSS', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...DESKTOP_SIZES),
        fc.constantFrom(...DPRS),
        slotCountArb,
        (size, dpr, count) => {
          const vp: Viewport = { ...size, dpr };
          const layout = computeLayout(vp);
          const at = describeViewport(vp);
          for (const [i, r] of layout.cartridgeSlots(count).entries()) {
            expect(minSideCss(r, layout), `cartridge ${i} at ${at}`).toBeGreaterThanOrEqual(96);
          }
          expect(minSideCss(layout.regions.eject, layout), `eject at ${at}`).toBeGreaterThanOrEqual(96);
          expect(minSideCss(layout.regions.hatch, layout), `hatch at ${at}`).toBeGreaterThanOrEqual(48);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('every interactive rect is >= 44 CSS on both sides at every supported viewport', () => {
    fc.assert(
      fc.property(supportedViewportArb, slotCountArb, (vp, count) => {
        const layout = computeLayout(vp);
        for (const [name, r] of interactiveRects(layout, count)) {
          const at = `${name} ${JSON.stringify(r)} x ${layout.cssPerArt} at ${describeViewport(vp)}`;
          expect(minSideCss(r, layout), at).toBeGreaterThanOrEqual(44);
        }
      }),
      { numRuns: 300, examples: ANCHORS.map((v): [Viewport, number] => [v, 12]) },
    );
  });

  it('the pixel-font cell is >= 16 CSS with the smallest such glyph scale at every viewport', () => {
    fc.assert(
      fc.property(viewportArb, (vp) => {
        const layout = computeLayout(vp);
        const at = describeViewport(vp);
        const cellCss = (f: number): number => GLYPH_H * f * layout.cssPerArt;
        expect(cellCss(layout.glyphScale), at).toBeGreaterThanOrEqual(16);
        if (layout.glyphScale > 1) expect(cellCss(layout.glyphScale - 1), at).toBeLessThan(16);
      }),
      { numRuns: 300, examples: ANCHORS.map((v): [Viewport] => [v]) },
    );
  });
});

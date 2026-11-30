// Feature: retro-redesign, Property 1: Layout prescale is a valid integer, the art size is in range, and the canvas fills the viewport
// **Validates: Requirements 5.2, 5.4, 5.5, 5.6, 5.7**
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { computeLayout, type Viewport } from '../../skeleton/src/console/art/layout';
import { ANCHORS, describeViewport, viewportArb } from '../helpers/layout-viewports';

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

describe('Property 1: prescale, art size and canvas fill', () => {
  it('holds for every realistic viewport and the anchors', () => {
    fc.assert(
      fc.property(viewportArb, (vp: Viewport) => {
        const layout = computeLayout(vp);
        const at = describeViewport(vp);
        const landscape = vp.cssWidth >= vp.cssHeight;
        expect(layout.orientation, at).toBe(landscape ? 'landscape' : 'portrait');

        // Integer prescale and glyph scale (Req 5.4).
        expect(Number.isInteger(layout.prescale), at).toBe(true);
        expect(layout.prescale, at).toBeGreaterThanOrEqual(1);
        expect(Number.isInteger(layout.glyphScale), at).toBe(true);
        expect(layout.glyphScale, at).toBeGreaterThanOrEqual(1);

        // Art size in range: short side at its minimum, long side matched to
        // the viewport (Req 5.2): to its aspect when 'linear', and to the
        // device size at the integer scale when 'nearest' (so the letterbox
        // stays in the short side only).
        const deviceW = Math.floor(vp.cssWidth * vp.dpr);
        const deviceH = Math.floor(vp.cssHeight * vp.dpr);
        expect(Number.isInteger(layout.artWidth) && Number.isInteger(layout.artHeight), at).toBe(true);
        if (landscape) {
          expect(layout.artHeight, at).toBe(320);
          expect(layout.artWidth, at).toBeGreaterThanOrEqual(640);
          expect(layout.artWidth, at).toBeLessThanOrEqual(800);
          if (layout.filtering === 'nearest') {
            expect(layout.artWidth, at).toBe(clamp(Math.floor(deviceW / layout.prescale), 640, 800));
          } else {
            const ideal = clamp((320 * vp.cssWidth) / vp.cssHeight, 640, 800);
            expect(Math.abs(layout.artWidth - ideal), at).toBeLessThanOrEqual(0.5);
          }
        } else {
          expect(layout.artWidth, at).toBe(360);
          expect(layout.artHeight, at).toBeGreaterThanOrEqual(640);
          expect(layout.artHeight, at).toBeLessThanOrEqual(800);
          if (layout.filtering === 'nearest') {
            expect(layout.artHeight, at).toBe(clamp(Math.floor(deviceH / layout.prescale), 640, 800));
          } else {
            const ideal = clamp((360 * vp.cssHeight) / vp.cssWidth, 640, 800);
            expect(Math.abs(layout.artHeight - ideal), at).toBeLessThanOrEqual(0.5);
          }
        }

        // Real fit scale in device px; nearest only when at most 3% above an
        // integer >= 1, snapped DOWN (Req 5.5), else ceil prescale with linear
        // display at the fit (Req 5.6).
        const fitW = deviceW / layout.artWidth;
        const fitH = deviceH / layout.artHeight;
        const fit = Math.min(fitW, fitH);
        const floorInt = Math.floor(fit);
        const nearInteger = floorInt >= 1 && fit / floorInt <= 1.03;
        if (nearInteger) {
          expect(layout.filtering, at).toBe('nearest');
          expect(layout.prescale, at).toBe(floorInt);
          expect(layout.displayScale, at).toBe(floorInt);
        } else {
          expect(layout.filtering, at).toBe('linear');
          expect(layout.prescale, at).toBe(Math.ceil(fit));
          expect(layout.displayScale, at).toBeCloseTo(fit, 9);
        }
        expect(layout.displayScale, at).toBeLessThanOrEqual(fit);

        // One scale for both axes: every art pixel has the same size (Req 5.7).
        expect(layout.cssPerArt, at).toBeCloseTo(layout.displayScale / vp.dpr, 9);
        expect(layout.canvasCssWidth, at).toBeCloseTo(layout.artWidth * layout.cssPerArt, 6);
        expect(layout.canvasCssHeight, at).toBeCloseTo(layout.artHeight * layout.cssPerArt, 6);

        // The displayed canvas never exceeds the window.
        expect(layout.canvasCssWidth, at).toBeLessThanOrEqual(vp.cssWidth);
        expect(layout.canvasCssHeight, at).toBeLessThanOrEqual(vp.cssHeight);

        // The canvas fills >= 95% of the limiting viewport dimension (Req 5.7).
        if (fitW <= fitH) {
          expect(layout.canvasCssWidth, at).toBeGreaterThanOrEqual(0.95 * vp.cssWidth);
        } else {
          expect(layout.canvasCssHeight, at).toBeGreaterThanOrEqual(0.95 * vp.cssHeight);
        }
      }),
      { numRuns: 300, examples: ANCHORS.map((v): [Viewport] => [v]) },
    );
  });
});

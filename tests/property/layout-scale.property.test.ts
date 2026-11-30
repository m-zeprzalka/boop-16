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

        // Art size in range (Req 5.2): one side at its minimum, the other matched to the
        // window: a wide window stretches the width (landscape 640-800 x 320, portrait
        // 360-480 x 640), a squarer one the height (landscape 640 x 320-480, portrait
        // 360 x 640-800). The flexible side follows the aspect when 'linear', and the
        // device size at the integer scale when 'nearest' (the letterbox stays in the other side).
        const deviceW = Math.floor(vp.cssWidth * vp.dpr);
        const deviceH = Math.floor(vp.cssHeight * vp.dpr);
        expect(Number.isInteger(layout.artWidth) && Number.isInteger(layout.artHeight), at).toBe(true);
        const [wMin, wMax, hMin, hMax] = landscape ? [640, 800, 320, 480] : [360, 480, 640, 800];
        const aspect = vp.cssWidth / vp.cssHeight;
        const growWidth = hMin * aspect >= wMin;
        if (growWidth) {
          expect(layout.artHeight, at).toBe(hMin);
          expect(layout.artWidth, at).toBeGreaterThanOrEqual(wMin);
          expect(layout.artWidth, at).toBeLessThanOrEqual(wMax);
          if (layout.filtering === 'nearest') {
            expect(layout.artWidth, at).toBe(clamp(Math.floor(deviceW / layout.prescale), wMin, wMax));
          } else {
            expect(Math.abs(layout.artWidth - clamp(hMin * aspect, wMin, wMax)), at).toBeLessThanOrEqual(0.5);
          }
        } else {
          expect(layout.artWidth, at).toBe(wMin);
          expect(layout.artHeight, at).toBeGreaterThanOrEqual(hMin);
          expect(layout.artHeight, at).toBeLessThanOrEqual(hMax);
          if (layout.filtering === 'nearest') {
            expect(layout.artHeight, at).toBe(clamp(Math.floor(deviceH / layout.prescale), hMin, hMax));
          } else {
            expect(Math.abs(layout.artHeight - clamp(wMin / aspect, hMin, hMax)), at).toBeLessThanOrEqual(0.5);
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

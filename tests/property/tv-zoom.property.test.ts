// Feature: console-shell, Property 23: The zoom into the TV ends exactly on the big screen and never flashes
// **Validates: Requirements 27.1, 27.2, 27.3, 27.4**
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  TV_FADE_MS,
  TV_ZOOM_DIM,
  TV_ZOOM_MS,
  stepZoom,
  tvFadeAt,
  tvZoomDim,
  tvZoomTransform,
  zoomEase,
  type CssBox,
} from '../../skeleton/src/console/tv-zoom';

const boxArb: fc.Arbitrary<CssBox> = fc.record({
  x: fc.double({ min: -500, max: 2000, noNaN: true }),
  y: fc.double({ min: -500, max: 2000, noNaN: true }),
  w: fc.double({ min: 50, max: 3000, noNaN: true }),
  h: fc.double({ min: 40, max: 3000, noNaN: true }),
});
const progressArb = fc.double({ min: 0, max: 1, noNaN: true });

/** Where a canvas-local point lands under the transform. */
function land(canvas: CssBox, t: { scale: number; x: number; y: number }, ux: number, uy: number): [number, number] {
  return [canvas.x + t.x + t.scale * ux, canvas.y + t.y + t.scale * uy];
}

describe('Property 23: the zoom into the TV', () => {
  it('starts as the room is and ends with the room TV exactly on the big-screen TV', () => {
    fc.assert(
      fc.property(boxArb, boxArb, boxArb, (canvas, roomTv, bigTv) => {
        expect(tvZoomTransform(canvas, roomTv, bigTv, 0)).toEqual({ scale: 1, x: 0, y: 0 });
        const end = tvZoomTransform(canvas, roomTv, bigTv, 1);
        const [x0, y0] = land(canvas, end, roomTv.x - canvas.x, roomTv.y - canvas.y);
        const [x1, y1] = land(canvas, end, roomTv.x + roomTv.w - canvas.x, roomTv.y + roomTv.h - canvas.y);
        expect(x0).toBeCloseTo(bigTv.x, 6);
        expect(y0).toBeCloseTo(bigTv.y, 6);
        expect(x1 - x0).toBeCloseTo(bigTv.w, 6);
        expect(end.scale).toBeCloseTo(bigTv.w / roomTv.w, 9);
      }),
      { numRuns: 200 },
    );
  });

  it('grows the TV steadily: its scale moves one way only between the two ends', () => {
    fc.assert(
      fc.property(boxArb, boxArb, boxArb, progressArb, progressArb, (canvas, roomTv, bigTv, a, b) => {
        const [lo, hi] = a <= b ? [a, b] : [b, a];
        const s0 = tvZoomTransform(canvas, roomTv, bigTv, lo).scale;
        const s1 = tvZoomTransform(canvas, roomTv, bigTv, hi).scale;
        if (bigTv.w >= roomTv.w) expect(s1).toBeGreaterThanOrEqual(s0 - 1e-12);
        else expect(s1).toBeLessThanOrEqual(s0 + 1e-12);
      }),
      { numRuns: 200 },
    );
  });

  it('dims the room in one smooth ramp (one brightness change, never a flash)', () => {
    fc.assert(
      fc.property(progressArb, progressArb, (a, b) => {
        const [lo, hi] = a <= b ? [a, b] : [b, a];
        expect(tvZoomDim(lo)).toBeLessThanOrEqual(tvZoomDim(hi) + 1e-12);
        expect(tvZoomDim(hi)).toBeLessThanOrEqual(TV_ZOOM_DIM);
        expect(tvZoomDim(lo)).toBeGreaterThanOrEqual(0);
      }),
      { numRuns: 200 },
    );
    expect(tvZoomDim(0)).toBe(0);
    expect(tvZoomDim(1)).toBeCloseTo(TV_ZOOM_DIM, 12);
  });

  it('steps towards its target by the elapsed share of the zoom, never past it', () => {
    fc.assert(
      fc.property(progressArb, fc.constantFrom<0 | 1>(0, 1), fc.double({ min: -100, max: 2000, noNaN: true }), (p, target, delta) => {
        const next = stepZoom(p, target, delta);
        expect(next).toBeGreaterThanOrEqual(0);
        expect(next).toBeLessThanOrEqual(1);
        const moved = Math.abs(next - p);
        expect(moved).toBeLessThanOrEqual(Math.max(0, delta) / TV_ZOOM_MS + 1e-12);
        if (target === 1) expect(next).toBeGreaterThanOrEqual(p);
        else expect(next).toBeLessThanOrEqual(p);
      }),
      { numRuns: 300 },
    );
  });

  it('turns round half way: the progress simply goes back the way it came', () => {
    let p = 0;
    for (let i = 0; i < 20; i++) p = stepZoom(p, 1, 16);
    const peak = p;
    expect(peak).toBeGreaterThan(0.3);
    expect(peak).toBeLessThan(1);
    for (let i = 0; i < 20; i++) p = stepZoom(p, 0, 16);
    expect(p).toBeCloseTo(0, 9);
  });
});

describe('the reduced-motion fade', () => {
  it('lasts at most 500 ms, dims once and brightens once, and swaps the layout while hidden', () => {
    expect(TV_FADE_MS).toBeLessThanOrEqual(500);
    let last = 1;
    let turns = 0;
    let direction = -1;
    for (let t = 0; t <= TV_FADE_MS; t += 5) {
      const f = tvFadeAt(t);
      expect(f.opacity).toBeGreaterThanOrEqual(0);
      expect(f.opacity).toBeLessThanOrEqual(1);
      const d = Math.sign(f.opacity - last);
      if (d !== 0 && d !== direction) {
        turns += 1;
        direction = d;
      }
      if (f.swap && !f.done) expect(t).toBeGreaterThanOrEqual(TV_FADE_MS / 2);
      last = f.opacity;
    }
    expect(turns).toBeLessThanOrEqual(1);
    expect(tvFadeAt(TV_FADE_MS)).toEqual({ opacity: 1, swap: true, done: true });
    expect(tvFadeAt(TV_FADE_MS / 2).opacity).toBe(0);
  });

  it('eases in and out between 0 and 1', () => {
    expect(zoomEase(0)).toBe(0);
    expect(zoomEase(1)).toBe(1);
    expect(zoomEase(0.5)).toBeCloseTo(0.5, 12);
    expect(zoomEase(Number.NaN)).toBe(0);
    expect(zoomEase(2)).toBe(1);
  });
});

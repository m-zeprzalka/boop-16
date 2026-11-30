// Feature: ghost-hop, Property 6: hopPath advances monotonically
// **Validates: Requirements 3.4, 3.8**
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { HOP_MS, hopPath } from '../../skeleton/src/art/scene-layout';

/** Whole art-px hop ends with fromX <= toX (a hop always goes right, or re-aims from the drawn x). */
const spanArb = fc
  .tuple(fc.integer({ min: -2_000, max: 8_000 }), fc.integer({ min: 0, max: 400 }))
  .map(([fromX, length]) => [fromX, fromX + length] as const);

/** A non-decreasing sequence of hop clocks, from before the hop to past its end. */
const clocksArb = fc
  .array(fc.double({ min: 0, max: 400, noNaN: true }), { minLength: 1, maxLength: 40 })
  .map((steps) => {
    let t = 0;
    return steps.map((s) => (t += s / 10));
  });

describe('Property 6: hopPath', () => {
  it('starts at fromX, ends at toX and never moves backwards as the clock runs', () => {
    fc.assert(
      fc.property(spanArb, clocksArb, ([fromX, toX], clocks) => {
        expect(hopPath(0, fromX, toX)).toBe(fromX);
        expect(hopPath(HOP_MS, fromX, toX)).toBe(toX);
        let previous = hopPath(0, fromX, toX);
        for (const clock of clocks) {
          const x = hopPath(clock, fromX, toX);
          expect(Number.isInteger(x)).toBe(true);
          expect(x, `clock ${clock}`).toBeGreaterThanOrEqual(previous);
          expect(x).toBeGreaterThanOrEqual(fromX);
          expect(x).toBeLessThanOrEqual(toX);
          if (clock >= HOP_MS) expect(x).toBe(toX);
          previous = x;
        }
      }),
      { numRuns: 300 },
    );
  });
});

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import {
  createScanner,
  advanceScanner,
  moveScanner,
  pickedIndex,
  type ScannerState,
} from '../../skeleton/src/console/scanner';

const RUNS = { numRuns: 200 };
const sizeArb = fc.integer({ min: 1, max: 12 });
const intervalArb = fc.integer({ min: 500, max: 5000 });
const stateArb = (size: number, interval: number): fc.Arbitrary<ScannerState> =>
  fc.record({
    index: fc.integer({ min: 0, max: size - 1 }),
    elapsedInSlotMs: fc.integer({ min: 0, max: interval - 1 }),
  });

describe('Scanner properties', () => {
  // Feature: console-shell, Property 5: Scanner reaches every entry by one press
  it('Property 5: every target index can be picked after some elapsed time', () => {
    fc.assert(
      fc.property(
        sizeArb,
        intervalArb,
        fc.nat(11),
        fc.integer({ min: 0, max: 499 }),
        (size, interval, rawTarget, extra) => {
          const target = rawTarget % size;
          const wait = target * interval + (extra % interval);
          const s = advanceScanner(createScanner(), wait, size, interval);
          expect(pickedIndex(s, size)).toBe(target);
        },
      ),
      RUNS,
    );
  });

  // Feature: console-shell, Property 6: Scanner visits every entry within one full cycle
  it('Property 6: one full cycle visits every index, for any step split', () => {
    fc.assert(
      fc.property(sizeArb, intervalArb, fc.double({ min: 0.01, max: 1, noNaN: true }), (size, interval, frac) => {
        // steps never longer than one interval, so no entry can be jumped over
        const chunk = Math.max(1, Math.floor(interval * frac));
        const total = size * interval;
        let s = createScanner();
        const seen = new Set<number>([pickedIndex(s, size)!]);
        let left = total;
        while (left > 0) {
          const d = Math.min(chunk, left);
          s = advanceScanner(s, d, size, interval);
          seen.add(pickedIndex(s, size)!);
          left -= d;
        }
        expect(seen.size).toBe(size);
      }),
      RUNS,
    );
  });

  // Feature: console-shell, Property 7: Scanner highlight depends only on total elapsed time
  it('Property 7: split steps give the same index as one step', () => {
    fc.assert(
      fc.property(
        sizeArb,
        intervalArb,
        fc.array(fc.integer({ min: 0, max: 20000 }), { maxLength: 30 }),
        fc.integer({ min: 0, max: 1000 }),
        (size, interval, steps, seed) => {
          const start: ScannerState = {
            index: seed % size,
            elapsedInSlotMs: seed % interval,
          };
          let s = start;
          for (const d of steps) s = advanceScanner(s, d, size, interval);
          const once = advanceScanner(
            start,
            steps.reduce((a, b) => a + b, 0),
            size,
            interval,
          );
          expect(s.index).toBe(once.index);
          expect(s.elapsedInSlotMs).toBe(once.elapsedInSlotMs);
        },
      ),
      RUNS,
    );
  });

  // Feature: console-shell, Property 8: Arrow-key move changes the index by exactly one
  it('Property 8: move changes the index by one modulo size and resets elapsed', () => {
    fc.assert(
      fc.property(
        sizeArb,
        intervalArb,
        fc.constantFrom<1 | -1>(1, -1),
        fc.nat(),
        fc.nat(),
        (size, interval, dir, a, b) => {
          const s: ScannerState = { index: a % size, elapsedInSlotMs: b % interval };
          const m = moveScanner(s, dir, size);
          expect(m.index).toBe((((s.index + dir) % size) + size) % size);
          expect(m.elapsedInSlotMs).toBe(0);
          expect(m.index).toBeGreaterThanOrEqual(0);
          expect(m.index).toBeLessThan(size);
        },
      ),
      RUNS,
    );
  });
});

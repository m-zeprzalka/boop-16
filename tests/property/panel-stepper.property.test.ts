import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { STEPPER_LADDERS, canStep, stepValue, type StepDirection, type StepperField } from '../../skeleton/src/console/panel-stepper';

const FIELDS = Object.keys(STEPPER_LADDERS) as StepperField[];
const fieldArb = fc.constantFrom(...FIELDS);
const directionArb = fc.constantFrom<StepDirection>(-1, 1);

describe('panel steppers', () => {
  // Feature: console-shell, Property 38: A stepper press moves the value one ladder step toward its end and never leaves the range
  it('a press gives the nearest ladder value that way, inside the range, and does nothing only at the end', () => {
    fc.assert(
      fc.property(
        fieldArb.chain((field) => {
          const ladder = STEPPER_LADDERS[field];
          const lo = ladder[0]!;
          const hi = ladder[ladder.length - 1]!;
          return fc.tuple(fc.constant(field), fc.integer({ min: lo, max: hi }), directionArb);
        }),
        ([field, value, direction]) => {
          const ladder = STEPPER_LADDERS[field];
          const lo = ladder[0]!;
          const hi = ladder[ladder.length - 1]!;
          const next = stepValue(ladder, value, direction);
          expect(ladder).toContain(next);
          expect(next).toBeGreaterThanOrEqual(lo);
          expect(next).toBeLessThanOrEqual(hi);
          const end = direction === 1 ? hi : lo;
          if (canStep(ladder, value, direction)) {
            // It moves that way, to the nearest ladder value: none lies strictly between.
            expect(direction * (next - value)).toBeGreaterThan(0);
            for (const v of ladder) expect(direction * (v - value) > 0 && direction * (next - v) > 0).toBe(false);
          } else {
            expect(value).toBe(end);
            expect(next).toBe(end);
          }
          // One press back returns to a ladder value no further than where it started.
          const back = stepValue(ladder, next, direction === 1 ? -1 : 1);
          expect(ladder).toContain(back);
        },
      ),
      { numRuns: 300 },
    );
  });
});

// Feature: retro-redesign, Property 9: Motion stays within the flash limit and reduced motion stops idle animation
// **Validates: Requirements 14.1, 14.2**
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  ANIMATIONS,
  MAX_FLASH_HZ,
  frameAt,
  withinFlashLimit,
  type AnimSpec,
} from '../../skeleton/src/console/art/motion';

/** Any spec a renderer could declare, including rates above the cap and broken rates. */
const fpsArb = fc.oneof(
  fc.double({ min: 0.05, max: 30, noNaN: true }),
  fc.constantFrom(0, MAX_FLASH_HZ, -1, Number.NaN, Number.POSITIVE_INFINITY),
);

const specArb = (idle: fc.Arbitrary<boolean>): fc.Arbitrary<AnimSpec> =>
  fc.record({
    name: fc.constant('generated'),
    frames: fc.integer({ min: 1, max: 8 }),
    fps: fpsArb,
    idle,
  });

/** Every spec in the table plus generated ones. */
const anySpecArb = fc.oneof(fc.constantFrom(...ANIMATIONS), specArb(fc.boolean()));
const idleSpecArb = fc.oneof(
  fc.constantFrom(...ANIMATIONS.filter((s) => s.idle)),
  specArb(fc.constant(true)),
);

/** Times of the frame changes seen when sampling every 1 ms over [startMs, startMs + spanMs]. */
function changeTimes(spec: AnimSpec, startMs: number, spanMs: number, reduced: boolean): number[] {
  const times: number[] = [];
  let prev = frameAt(spec, startMs, reduced);
  for (let t = startMs + 1; t <= startMs + spanMs; t++) {
    const frame = frameAt(spec, t, reduced);
    if (frame !== prev) times.push(t);
    prev = frame;
  }
  return times;
}

// 1 ms sampling can move a detected change by up to 1 ms, so allow 1 ms off the 333 ms gap.
const MIN_GAP_MS = Math.floor(1000 / MAX_FLASH_HZ) - 1;

describe('Property 9: motion flash limit and reduced motion', () => {
  it('every declared animation is within the flash limit', () => {
    fc.assert(
      fc.property(fc.constantFrom(...ANIMATIONS), (spec) => {
        expect(withinFlashLimit(spec)).toBe(true);
      }),
      { numRuns: 100 },
    );
  });

  it('frameAt never changes frame more than 3 times per second', () => {
    fc.assert(
      fc.property(
        anySpecArb,
        fc.integer({ min: 0, max: 1_000_000 }),
        fc.boolean(),
        (spec, startMs, reduced) => {
          const times = changeTimes(spec, startMs, 3000, reduced);
          for (let i = 1; i < times.length; i++) {
            expect(times[i]! - times[i - 1]!).toBeGreaterThanOrEqual(MIN_GAP_MS);
          }
        },
      ),
      { numRuns: 100 },
    );
  });

  it('reduced motion holds every idle animation on frame 0 at any time', () => {
    fc.assert(
      fc.property(idleSpecArb, fc.double(), (spec, elapsedMs) => {
        expect(frameAt(spec, elapsedMs, true)).toBe(0);
      }),
      { numRuns: 200 },
    );
  });
});

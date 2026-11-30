import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import {
  createSessionTracker,
  updateSessionTracker,
  type SessionSummary,
} from '../../skeleton/src/session/session-tracker';
import type { SignalEvent } from '../../skeleton/src/engine';

interface Step {
  readonly dt: number;
  readonly kinds: readonly ('press' | 'release' | 'hold')[];
}

const stepArb: fc.Arbitrary<Step> = fc.record({
  dt: fc.integer({ min: 0, max: 500 }),
  kinds: fc.array(fc.constantFrom('press', 'release', 'hold'), { maxLength: 3 }),
});

describe('Session_Tracker properties', () => {
  // Feature: console-shell, Property 17: Session tracker counts, accumulates and bounds correctly
  // **Validates: Requirements 13.4, 13.5, 13.6, 13.7, 13.8**
  it('counts presses, accumulates open time, tracks longest hold and never decreases', () => {
    fc.assert(
      fc.property(fc.array(stepArb, { maxLength: 40 }), (steps) => {
        let state = createSessionTracker();
        // Independent reference model. Events carry the timestamp at the end of their step.
        let clock = 0;
        let openAt: number | null = null;
        let presses = 0;
        let active = 0;
        let longest = 0;
        let prev: SessionSummary = state.summary;

        for (const step of steps) {
          const wasOpen = openAt !== null;
          clock += step.dt;
          if (wasOpen) active += step.dt;

          const events: SignalEvent[] = [];
          let modelOpen = openAt !== null; // engine never emits a press while one is open
          for (const kind of step.kinds) {
            if (kind === 'press' && modelOpen) continue;
            events.push({ type: kind, timestamp: clock });
            if (kind === 'press') {
              modelOpen = true;
              presses += 1;
              openAt = clock;
            } else if (kind === 'release' && openAt !== null) {
              longest = Math.max(longest, clock - openAt);
              openAt = null;
              modelOpen = false;
            }
          }

          state = updateSessionTracker(state, events, step.dt);
          const s = state.summary;
          expect(s.repetitions).toBe(presses);
          expect(s.activeMs).toBe(active);
          expect(s.longestHoldMs).toBe(longest);
          expect(s.repetitions).toBeGreaterThanOrEqual(prev.repetitions);
          expect(s.activeMs).toBeGreaterThanOrEqual(prev.activeMs);
          expect(s.longestHoldMs).toBeGreaterThanOrEqual(prev.longestHoldMs);
          expect(s.longestHoldMs).toBeLessThanOrEqual(s.activeMs);
          prev = s;
        }
      }),
      { numRuns: 200 },
    );
  });
});

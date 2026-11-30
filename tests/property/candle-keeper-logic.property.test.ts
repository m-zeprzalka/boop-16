// Logic properties of CANDLE KEEPER (`apps/candle-keeper/logic.ts`). Pure: no Phaser, no DOM.
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  CELEBRATION_MS,
  FLOAT_MS,
  RING_DRAIN_MS,
  RING_REST_MS,
  candlePose,
  flameSize,
  logic,
  ringFill,
  type CandleKeeperState,
  type CandlePose,
} from '../../apps/candle-keeper/logic';
import { RING_SEGMENTS, ringSegmentsLit } from '../../skeleton/src/art/candle-layout';
import type { SignalEvent } from '../../skeleton/src/engine';
import {
  NUM_RUNS,
  deepFreeze,
  elapsedArb,
  eventArb,
  holdCount,
  notCompleteStateArb,
  pressReleaseEventArb,
  reachableStateArb,
  runStates,
  settingsArb,
  stepsArb,
  targetArb,
  type Step,
} from '../helpers/candle-keeper-arbs';

/** Tolerance for the floating-point ring arithmetic. */
const EPS = 1e-9;

/** The elapsed time the logic counts: a non-positive or non-finite value counts as 0. */
const safeDt = (elapsedMs: number): number => (Number.isFinite(elapsedMs) && elapsedMs > 0 ? elapsedMs : 0);

const press = (timestamp = 0): SignalEvent => ({ type: 'press', timestamp });
const release = (timestamp = 0): SignalEvent => ({ type: 'release', timestamp });
const hold = (timestamp = 0): SignalEvent => ({ type: 'hold', timestamp });

/** Small targets, so a run often completes. */
const smallTargetArb = fc.integer({ min: 1, max: 4 });

/** Events with the given weights of press, release and hold, at any timestamp. */
const weightedEventArb = (pressW: number, releaseW: number, holdW: number): fc.Arbitrary<SignalEvent> =>
  fc.record({
    type: fc.oneof(
      { weight: pressW, arbitrary: fc.constant<SignalEvent['type']>('press') },
      { weight: releaseW, arbitrary: fc.constant<SignalEvent['type']>('release') },
      { weight: holdW, arbitrary: fc.constant<SignalEvent['type']>('hold') },
    ),
    timestamp: fc.integer({ min: 0, max: 1_000_000 }),
  });

/** Mostly presses and releases: early releases, so Rests run and drain. */
const restfulEventArb = weightedEventArb(4, 4, 1);
/** Few presses: a completed run often waits out the Finale instead of skipping it. */
const fewPressEventArb = weightedEventArb(1, 3, 3);

/** Steps with many quiet updates (no event), so Rests drain and a completed run reaches the Finale and its clock. */
const quietStepsArb = (maxLength = 60, event: fc.Arbitrary<SignalEvent> = eventArb): fc.Arbitrary<Step[]> =>
  fc.array(
    fc.record({
      events: fc.oneof(
        { weight: 2, arbitrary: fc.constant<SignalEvent[]>([]) },
        { weight: 3, arbitrary: fc.array(event, { minLength: 1, maxLength: 4 }) },
      ),
      elapsedMs: elapsedArb,
    }),
    // Lengths spread over the whole range: a Rest drain or a Finale needs many updates in a row.
    { maxLength, size: 'max' },
  );

/** Run steps of every kind: random, quiet, rest-heavy and press-light. */
const mixedStepsArb: fc.Arbitrary<Step[]> = fc.oneof(
  stepsArb(60),
  quietStepsArb(),
  quietStepsArb(60, restfulEventArb),
  quietStepsArb(60, fewPressEventArb),
);

/** Any number for a setting: fractions, out-of-range values, NaN and the infinities. */
const anyNumberArb: fc.Arbitrary<number> = fc.oneof(
  fc.double(),
  fc.double({ min: -20, max: 6000, noNaN: true }),
  fc.integer({ min: -20, max: 6000 }),
  fc.constantFrom(
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
    -0.5,
    0.5,
    1.5,
    99.5,
    100.5,
    299.9,
    5000.1,
  ),
);

/** The index of the last `press` or `hold` event, or -1. */
function lastPressOrHold(events: readonly SignalEvent[]): number {
  for (let i = events.length - 1; i >= 0; i -= 1) {
    const type = events[i]!.type;
    if (type === 'press' || type === 'hold') return i;
  }
  return -1;
}

/** Ring_Fill by the piecewise definition of the design (Ring fill table). */
function piecewiseRing(s: CandleKeeperState): number {
  if (s.openPress !== null && !s.spentHold) {
    const { ringStart, holdClockMs } = s.openPress;
    return ringStart + (1 - ringStart) * Math.min(1, holdClockMs / s.holdThresholdMs);
  }
  if (s.spentHold) return s.floatClockMs < FLOAT_MS ? 1 : 0;
  if (s.resting) return s.restRing;
  return 0;
}

describe('Candle Keeper logic', () => {
  // Feature: candle-keeper, Property 3: One lantern per hold, never on the ring or clock
  // **Validates: Requirements 4.1, 4.2, 4.3, 21.7, 21.8**
  it('lights exactly one lantern per hold up to the count, and none for presses, releases, the ring or the clock', () => {
    fc.assert(
      fc.property(
        notCompleteStateArb(),
        fc.array(eventArb, { maxLength: 8 }),
        reachableStateArb(),
        fc.array(pressReleaseEventArb, { maxLength: 8 }),
        elapsedArb,
        (open, events, any, pressesAndReleases, elapsedMs) => {
          expect(logic.isComplete(open)).toBe(false);
          // Every hold lights one lantern, clamped at the Lantern_Count.
          const after = logic.update(open, events, elapsedMs);
          expect(after.litCount).toBe(Math.min(open.lanternCount, open.litCount + holdCount(events)));
          // With no hold, the count stays, however full the ring or long the hold clock (any state, complete or not).
          expect(logic.update(any, pressesAndReleases, elapsedMs).litCount).toBe(any.litCount);
        },
      ),
      NUM_RUNS,
    );
  });

  // Feature: candle-keeper, Property 4: Create clamps the lantern count and hold threshold
  // **Validates: Requirements 2.1, 2.2**
  it('rounds and clamps the lantern count to 1..100 and clamps the hold threshold to 300..5000, for the whole run', () => {
    fc.assert(
      fc.property(settingsArb(anyNumberArb, anyNumberArb), mixedStepsArb, (settings, steps) => {
        const target = settings.repetitionTarget;
        const threshold = settings.holdThresholdMs;
        const states = runStates(settings, steps);
        const created = states[0]!;

        const expectedCount = Number.isFinite(target) ? Math.min(100, Math.max(1, Math.round(target))) : 1;
        expect(created.lanternCount).toBe(expectedCount);
        expect(created.holdThresholdMs).toBeGreaterThanOrEqual(300);
        expect(created.holdThresholdMs).toBeLessThanOrEqual(5000);
        if (!Number.isNaN(threshold)) {
          expect(created.holdThresholdMs).toBe(Math.min(5000, Math.max(300, threshold)));
        }

        for (const state of states) {
          expect(state.lanternCount).toBe(created.lanternCount);
          expect(state.holdThresholdMs).toBe(created.holdThresholdMs);
        }
      }),
      NUM_RUNS,
    );
  });

  // Feature: candle-keeper, Property 5: update is pure (input state unchanged)
  // **Validates: Requirements 5.6, 6.3, 21.2**
  it('returns a fresh state, leaves the input deeply unchanged, and ignores a release while no press is open', () => {
    fc.assert(
      fc.property(
        reachableStateArb(),
        fc.array(eventArb, { maxLength: 6 }),
        elapsedArb,
        fc.nat(),
        fc.integer({ min: 0, max: 1_000_000 }),
        (state, events, elapsedMs, at, timestamp) => {
          const snapshot = structuredClone(state);
          deepFreeze(state);
          deepFreeze(events);

          const next = logic.update(state, events, elapsedMs);
          expect(next).not.toBe(state);
          expect(state).toEqual(snapshot);
          // The same state, events and elapsed time always give the same state.
          expect(logic.update(state, events, elapsedMs)).toEqual(next);

          // A release inserted where no press is open changes nothing.
          const i = at % (events.length + 1);
          const prefix = events.slice(0, i);
          const suffix = events.slice(i);
          if (logic.update(state, prefix, elapsedMs).openPress === null) {
            expect(logic.update(state, [...prefix, release(timestamp), ...suffix], elapsedMs)).toEqual(next);
          }
          // Right after a release no press is open, so a second release changes nothing either.
          const once = [...prefix, release(timestamp), ...suffix];
          const twice = [...prefix, release(timestamp), release(timestamp), ...suffix];
          expect(logic.update(state, twice, elapsedMs)).toEqual(logic.update(state, once, elapsedMs));
        },
      ),
      NUM_RUNS,
    );
  });

  // Feature: candle-keeper, Property 6: Ring_Fill follows its piecewise definition and stays in range
  // **Validates: Requirements 3.3, 5.2, 5.3, 5.4, 21.11**
  it('gives Ring_Fill by its piecewise definition, holds a Rest ring RING_REST_MS then drains it, always in 0..1', () => {
    fc.assert(
      fc.property(
        settingsArb(),
        mixedStepsArb,
        notCompleteStateArb(),
        fc.integer({ min: 0, max: 6000 }),
        fc.array(elapsedArb, { maxLength: 30 }),
        (settings, steps, start, heldMs, waits) => {
          // Every state of a run: the piecewise value, within 0..1.
          for (const state of runStates(settings, steps)) {
            const fill = ringFill(state);
            expect(fill).toBeGreaterThanOrEqual(0);
            expect(fill).toBeLessThanOrEqual(1);
            expect(Math.abs(fill - piecewiseRing(state))).toBeLessThanOrEqual(EPS);
          }

          // A press held `heldMs`, then released: the ring grows from Ring_Start toward 1 over the threshold...
          const ringStart = start.spentHold ? 0 : ringFill(start);
          const held = logic.update(logic.update(start, [press()], 0), [], heldMs);
          const atRelease = ringStart + (1 - ringStart) * Math.min(1, heldMs / start.holdThresholdMs);
          expect(Math.abs(ringFill(held) - atRelease)).toBeLessThanOrEqual(EPS);

          // ...then the Rest keeps that value for RING_REST_MS and drains a full ring in RING_DRAIN_MS,
          // however the waiting time is split into updates.
          let state = logic.update(held, [release()], 0);
          expect(state.resting).toBe(true);
          expect(Math.abs(ringFill(state) - atRelease)).toBeLessThanOrEqual(EPS);
          let waited = 0;
          for (const wait of waits) {
            state = logic.update(state, [], wait);
            waited += safeDt(wait);
            const expected = Math.max(0, atRelease - Math.max(0, waited - RING_REST_MS) / RING_DRAIN_MS);
            expect(state.restClockMs).toBe(waited);
            expect(Math.abs(ringFill(state) - expected)).toBeLessThanOrEqual(EPS);
            expect(state.litCount).toBe(start.litCount);
          }
        },
      ),
      NUM_RUNS,
    );
  });

  // Feature: candle-keeper, Property 7: Ring_Fill grows and drains only by the allowed sources
  // **Validates: Requirements 20.2, 21.12, 21.13**
  it('grows the ring only while a press is open or on a lantern hold, fills it on that hold, drains it only in a Rest or by the one reset', () => {
    fc.assert(
      fc.property(settingsArb(), mixedStepsArb, (settings, steps) => {
        const states = runStates(settings, steps);
        steps.forEach((step, k) => {
          const prev = states[k]!;
          const next = states[k + 1]!;
          const dt = safeDt(step.elapsedMs);
          const before = ringFill(prev);
          const after = ringFill(next);
          const litLantern = next.litCount > prev.litCount;

          // Growth: the events of an update come at the end of its elapsed time (design update order),
          // so a press open during that time grows the ring even when a release ends the update.
          if (after > before + EPS) {
            const pressOpen = next.openPress !== null || (prev.openPress !== null && !prev.spentHold);
            expect(litLantern || pressOpen).toBe(true);
          }
          // Without a lantern hold, the events never raise the ring above what the time alone gives.
          if (!litLantern) {
            expect(after).toBeLessThanOrEqual(ringFill(logic.update(prev, [], step.elapsedMs)) + EPS);
          }

          // Full in the returned state when the last press-or-hold event is a hold that lit a lantern.
          const last = lastPressOrHold(step.events);
          if (
            last >= 0 &&
            step.events[last]!.type === 'hold' &&
            prev.litCount + holdCount(step.events.slice(0, last + 1)) <= prev.lanternCount
          ) {
            expect(after).toBe(1);
          }

          // Decrease: the drain of a Rest past RING_REST_MS (at most dt / RING_DRAIN_MS), or the one
          // reset to empty after a lantern-lighting hold (float end, or a new press in the Spent_Hold).
          if (after < before - EPS) {
            const drained =
              prev.resting && prev.restClockMs + dt >= RING_REST_MS && before - after <= dt / RING_DRAIN_MS + EPS;
            const reset = (prev.spentHold || litLantern) && after === 0;
            expect(drained || reset).toBe(true);
          }
        });
      }),
      NUM_RUNS,
    );
  });

  // Feature: candle-keeper, Property 8: Flame_Size is the clamped ring step and never 0
  // **Validates: Requirements 3.6, 3.8, 5.9, 21.11**
  it('gives Flame_Size as clamp(1 + floor(3 × Ring_Fill), 1, 4) and floor(Ring_Fill × RING_SEGMENTS) lit segments', () => {
    fc.assert(
      fc.property(settingsArb(), mixedStepsArb, (settings, steps) => {
        for (const state of runStates(settings, steps)) {
          const fill = ringFill(state);
          const size = flameSize(state);
          expect(Number.isInteger(size)).toBe(true);
          expect(size).toBeGreaterThanOrEqual(1);
          expect(size).toBeLessThanOrEqual(4);
          expect(size).toBe(Math.min(4, Math.max(1, 1 + Math.floor(3 * fill))));

          const segments = ringSegmentsLit(fill);
          expect(Number.isInteger(segments)).toBe(true);
          expect(segments).toBe(Math.min(RING_SEGMENTS, Math.max(0, Math.floor(fill * RING_SEGMENTS))));
        }
      }),
      NUM_RUNS,
    );
  });

  // Feature: candle-keeper, Property 9: Candle_Pose matches the state
  // **Validates: Requirements 3.4, 4.4, 5.7, 9.5**
  it('reports celebrating in the Finale, else floating during a Float, else lifted while holding, else resting', () => {
    fc.assert(
      fc.property(settingsArb(fc.oneof(smallTargetArb, targetArb)), mixedStepsArb, (settings, steps) => {
        for (const state of runStates(settings, steps)) {
          const holdingCandle = state.openPress !== null && !state.spentHold;
          let expected: CandlePose;
          if (state.finaleStarted) expected = 'celebrating';
          else if (state.floatClockMs < FLOAT_MS) expected = 'floating';
          else if (holdingCandle) {
            // A completing hold starts a Spent_Hold, so the candle is lifted only before completion.
            expect(logic.isComplete(state)).toBe(false);
            expected = 'lifted';
          } else expected = 'resting';
          expect(candlePose(state)).toBe(expected);
          // No Float before the first lantern.
          if (state.litCount === 0) expect(candlePose(state)).not.toBe('floating');
        }
      }),
      NUM_RUNS,
    );
  });

  // Feature: candle-keeper, Property 10: Rest keeps the lit lanterns and the open-press rules hold
  // **Validates: Requirements 3.1, 5.1, 5.5**
  it('starts a press at Hold_Clock 0, rests on a release outside a Spent_Hold and only ends the press inside one', () => {
    fc.assert(
      fc.property(
        notCompleteStateArb(),
        elapsedArb,
        fc.integer({ min: 0, max: 6000 }),
        elapsedArb,
        (state, pressElapsed, heldMs, releaseElapsed) => {
          // A press, whether or not one was open: Hold_Clock 0, Ring_Start 0 in a Spent_Hold, else the ring at the press.
          const atPress = logic.update(state, [], pressElapsed);
          const pressed = logic.update(state, [press()], pressElapsed);
          expect(pressed.openPress).not.toBeNull();
          expect(pressed.openPress!.holdClockMs).toBe(0);
          expect(pressed.openPress!.ringStart).toBe(state.spentHold ? 0 : ringFill(atPress));
          expect(pressed.spentHold).toBe(false);
          expect(pressed.resting).toBe(false);
          expect(pressed.litCount).toBe(state.litCount);

          // A release outside a Spent_Hold: the press ends, a Rest starts at the ring of the release, the lanterns stay.
          const holding = logic.update(pressed, [], heldMs);
          const atRelease = logic.update(holding, [], releaseElapsed);
          const rested = logic.update(holding, [release()], releaseElapsed);
          expect(rested.openPress).toBeNull();
          expect(rested.resting).toBe(true);
          expect(rested.restClockMs).toBe(0);
          expect(rested.spentHold).toBe(false);
          expect(ringFill(rested)).toBe(ringFill(atRelease));
          expect(rested.litCount).toBe(state.litCount);

          // A release inside a Spent_Hold: the press ends, the Spent_Hold stays and no Rest starts.
          const spent = logic.update(holding, [hold()], 0);
          expect(spent.spentHold).toBe(true);
          expect(spent.openPress).not.toBeNull();
          const released = logic.update(spent, [release()], releaseElapsed);
          expect(released.openPress).toBeNull();
          expect(released.spentHold).toBe(true);
          expect(released.resting).toBe(false);
          expect(released.litCount).toBe(spent.litCount);
        },
      ),
      NUM_RUNS,
    );
  });

  // Feature: candle-keeper, Property 11: Celebration gating and ready monotonicity
  // **Validates: Requirements 9.1, 9.2, 9.3, 9.4, 9.9, 10.1, 10.2, 10.5**
  it('starts the Finale only when complete after the Float with no press open, gets ready by the clock or a press, never undoes it', () => {
    const isReady = logic.isReadyForSummary!;
    fc.assert(
      fc.property(
        settingsArb(smallTargetArb),
        fc.oneof(quietStepsArb(), quietStepsArb(60, fewPressEventArb)),
        (settings, steps) => {
          const states = runStates(settings, steps);

          for (const state of states) {
            const complete = logic.isComplete(state);
            if (isReady(state)) expect(complete).toBe(true);
            if (complete && state.openPress !== null) expect(state.finaleStarted).toBe(false);
            if (complete && state.floatClockMs >= FLOAT_MS && state.openPress === null && !isReady(state)) {
              expect(state.finaleStarted).toBe(true);
            }
            if (state.finaleStarted && state.celebrationMs >= CELEBRATION_MS) expect(isReady(state)).toBe(true);
          }

          steps.forEach((step, k) => {
            const prev = states[k]!;
            const next = states[k + 1]!;
            const dt = safeDt(step.elapsedMs);

            // The completing hold: complete, progress 1.
            if (!logic.isComplete(prev) && logic.isComplete(next)) {
              expect(next.litCount).toBe(next.lanternCount);
              expect(logic.progress(next)).toBe(1);
            }

            // The Finale starts only when complete, after the Float, with no press open and not ready. Its clock
            // starts at 0, or at the part of this update after the final Float ended with no press open.
            if (!prev.finaleStarted && next.finaleStarted) {
              expect(logic.isComplete(next)).toBe(true);
              expect(next.floatClockMs).toBeGreaterThanOrEqual(FLOAT_MS);
              expect(next.openPress).toBeNull();
              expect(isReady(prev)).toBe(false);
              const floatEndedInside = prev.openPress === null && prev.floatClockMs < FLOAT_MS;
              expect(next.celebrationMs).toBe(floatEndedInside ? prev.floatClockMs + dt - FLOAT_MS : 0);
            }
            if (prev.finaleStarted) expect(next.finaleStarted).toBe(true);

            // The Celebration_Clock runs with the elapsed time until ready.
            if (prev.finaleStarted && !isReady(prev)) expect(next.celebrationMs).toBe(prev.celebrationMs + dt);

            // Ready by the clock or by a press received while complete, and never undone.
            const pressWhileComplete = step.events.some(
              (event, i) =>
                event.type === 'press' && prev.litCount + holdCount(step.events.slice(0, i)) >= prev.lanternCount,
            );
            if (pressWhileComplete) expect(isReady(next)).toBe(true);
            if (!isReady(prev) && isReady(next)) {
              expect((next.finaleStarted && next.celebrationMs >= CELEBRATION_MS) || pressWhileComplete).toBe(true);
            }
            if (isReady(prev)) expect(isReady(next)).toBe(true);

            // Events while complete keep the count, the reveal kind and the language.
            if (logic.isComplete(prev)) {
              expect(next.litCount).toBe(prev.litCount);
              expect(next.reveal).toBe(prev.reveal);
              expect(next.language).toBe(prev.language);
            }
          });
        },
      ),
      NUM_RUNS,
    );
  });

  // Feature: candle-keeper, Property 12: The reveal kind and language are fixed for the run
  // **Validates: Requirements 8.1, 8.7**
  it('keeps the reveal kind and the language of create for the whole run, also after completion', () => {
    fc.assert(
      fc.property(settingsArb(fc.oneof(smallTargetArb, targetArb)), mixedStepsArb, (settings, steps) => {
        for (const state of runStates(settings, steps)) {
          expect(state.reveal).toBe(settings.stepReveal);
          expect(state.language).toBe(settings.language);
        }
      }),
      NUM_RUNS,
    );
  });
});

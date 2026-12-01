/**
 * Shared fast-check arbitraries and runners for the Candle Keeper tests.
 * Pure: no Phaser, no DOM.
 */
import fc from 'fast-check';
import { logic, type CandleKeeperState } from '../../apps/candle-keeper/logic';
import type { GameSettings } from '../../skeleton/src/cartridge';
import type { FilterSettings, SignalEvent } from '../../skeleton/src/engine';

export const NUM_RUNS = { numRuns: 100 } as const;

/** Filter settings over the whole allowed ranges, with the bounds drawn often. */
export const filtersArb: fc.Arbitrary<FilterSettings> = fc.record({
  acceptanceDelayMs: fc.oneof(fc.constantFrom(0, 2000), fc.integer({ min: 0, max: 2000 })),
  ignoreRepeatMs: fc.oneof(fc.constantFrom(0, 3000), fc.integer({ min: 0, max: 3000 })),
  holdThresholdMs: fc.oneof(fc.constantFrom(300, 5000), fc.integer({ min: 300, max: 5000 })),
});

/** Repetition targets 1..100: the bounds, small targets (runs that finish often) and the whole range. */
export const targetArb: fc.Arbitrary<number> = fc.oneof(
  fc.constantFrom(1, 100),
  fc.integer({ min: 1, max: 5 }),
  fc.integer({ min: 1, max: 100 }),
);

export function settingsArb(
  repetitionTargetArb: fc.Arbitrary<number> = targetArb,
  holdThresholdArb: fc.Arbitrary<number> = fc.integer({ min: 300, max: 5000 }),
): fc.Arbitrary<GameSettings> {
  return fc.record({
    repetitionTarget: repetitionTargetArb,
    acceptanceDelayMs: fc.integer({ min: 0, max: 2000 }),
    ignoreRepeatMs: fc.integer({ min: 0, max: 3000 }),
    holdThresholdMs: holdThresholdArb,
    language: fc.constantFrom('en' as const, 'pl' as const),
    stepReveal: fc.constantFrom('none' as const, 'numbers' as const, 'letters' as const, 'animals' as const),
  });
}

const timestampArb = fc.integer({ min: 0, max: 1_000_000 });

export const eventArb: fc.Arbitrary<SignalEvent> = fc.record({
  type: fc.constantFrom<SignalEvent['type']>('press', 'release', 'hold'),
  timestamp: timestampArb,
});

/** Only `press` and `release` events: never a hold. */
export const pressReleaseEventArb: fc.Arbitrary<SignalEvent> = fc.record({
  type: fc.constantFrom<SignalEvent['type']>('press', 'release'),
  timestamp: timestampArb,
});

/** Elapsed times: mostly frame-like, sometimes past a hold threshold, sometimes degenerate (0, negative, non-finite). */
export const elapsedArb: fc.Arbitrary<number> = fc.oneof(
  { weight: 6, arbitrary: fc.integer({ min: 0, max: 200 }) },
  { weight: 3, arbitrary: fc.integer({ min: 0, max: 6000 }) },
  { weight: 1, arbitrary: fc.double({ min: 0, max: 6000, noNaN: true }) },
  { weight: 1, arbitrary: fc.constantFrom(0, -1, -250, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY) },
);

export interface Step {
  readonly events: readonly SignalEvent[];
  readonly elapsedMs: number;
}

export const stepArb: fc.Arbitrary<Step> = fc.record({
  events: fc.array(eventArb, { maxLength: 5 }),
  elapsedMs: elapsedArb,
});

export const stepsArb = (maxLength = 40): fc.Arbitrary<Step[]> => fc.array(stepArb, { maxLength });

export const holdCount = (events: readonly SignalEvent[]): number => events.filter((e) => e.type === 'hold').length;

/** Every state of a run: the created state, then one per step. */
export function runStates(settings: GameSettings, steps: readonly Step[]): CandleKeeperState[] {
  const states = [logic.create(settings)];
  for (const step of steps) states.push(logic.update(states[states.length - 1]!, step.events, step.elapsedMs));
  return states;
}

/** A reachable state: created from random settings, then stepped by random events and elapsed times. */
export function reachableStateArb(
  repetitionTargetArb: fc.Arbitrary<number> = targetArb,
): fc.Arbitrary<CandleKeeperState> {
  return fc
    .tuple(settingsArb(repetitionTargetArb), stepsArb())
    .map(([settings, steps]) => runStates(settings, steps)[steps.length]!);
}

/** A reachable state that is not complete: stepping stops before the step that would complete it. */
export function notCompleteStateArb(
  repetitionTargetArb: fc.Arbitrary<number> = targetArb,
): fc.Arbitrary<CandleKeeperState> {
  return fc.tuple(settingsArb(repetitionTargetArb), stepsArb()).map(([settings, steps]) => {
    let state = logic.create(settings);
    for (const step of steps) {
      const next = logic.update(state, step.events, step.elapsedMs);
      if (logic.isComplete(next)) break;
      state = next;
    }
    return state;
  });
}

/** A raw on/off timeline: each change `dtMs` after the one before. */
export const rawTimelineArb = (maxLength = 60): fc.Arbitrary<Array<readonly [number, boolean]>> =>
  fc.array(fc.tuple(fc.integer({ min: 0, max: 3000 }), fc.boolean()), { maxLength });

/**
 * A raw timeline step for a console run: `dt` ms later the raw signal turns `on` or off, and
 * `frame` says whether a console frame runs right after it (several changes may share a frame).
 */
export const rawStepArb = fc.record({
  dt: fc.oneof(fc.integer({ min: 0, max: 60 }), fc.integer({ min: 0, max: 800 }), fc.integer({ min: 0, max: 6000 })),
  on: fc.boolean(),
  frame: fc.boolean(),
});

/** Frame durations of a fake clock: mostly 60-20 fps frames, sometimes a long stall. */
export const frameTimesArb = fc.array(
  fc.oneof(
    { weight: 4, arbitrary: fc.integer({ min: 16, max: 50 }) },
    { weight: 2, arbitrary: fc.integer({ min: 16, max: 400 }) },
    { weight: 1, arbitrary: fc.integer({ min: 16, max: 2500 }) },
  ),
  { minLength: 1, maxLength: 12 },
);

/** The shortest rest between an off and the next on, so a hold game sees a real pause. */
export const MIN_OFF_GAP_MS = 500;

/**
 * The next on-period of a one-signal player holding for the hold threshold: it starts at least the
 * ignore-repeat window after the previous press and at least MIN_OFF_GAP_MS + `extraGap` after the
 * previous off, and it lasts longer than the acceptance delay plus the hold threshold, so the engine
 * gives one press and one hold in it.
 */
export function nextHoldPeriod(
  filters: FilterSettings,
  lastPress: number,
  lastOff: number,
  extraGap: number,
  extraOn: number,
): { onAt: number; pressAt: number; holdAt: number; offAt: number } {
  const onAt = Math.max(lastOff + MIN_OFF_GAP_MS + extraGap, lastPress + filters.ignoreRepeatMs);
  const pressAt = onAt + filters.acceptanceDelayMs;
  const holdAt = pressAt + filters.holdThresholdMs;
  const offAt = holdAt + 1 + extraOn;
  return { onAt, pressAt, holdAt, offAt };
}

/** Deep-freezes a plain value so any mutation throws (ES modules run in strict mode). */
export function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) deepFreeze((value as Record<string, unknown>)[key]);
  }
  return value;
}

/**
 * Shared fast-check arbitraries and runners for the Ghost Hop logic tests.
 * Pure: no Phaser, no DOM.
 */
import fc from 'fast-check';
import { logic, type GhostHopState } from '../../apps/ghost-hop/logic';
import type { GameSettings } from '../../skeleton/src/cartridge';
import type { FilterSettings, SignalEvent } from '../../skeleton/src/engine';

export const NUM_RUNS = { numRuns: 100 } as const;

/** Filter settings over the whole allowed ranges, with the bounds drawn often. */
export const filtersArb: fc.Arbitrary<FilterSettings> = fc.record({
  acceptanceDelayMs: fc.oneof(fc.constantFrom(0, 2000), fc.integer({ min: 0, max: 2000 })),
  ignoreRepeatMs: fc.oneof(fc.constantFrom(0, 3000), fc.integer({ min: 0, max: 3000 })),
  holdThresholdMs: fc.oneof(fc.constantFrom(300, 5000), fc.integer({ min: 300, max: 5000 })),
});

export function settingsArb(
  targetArb: fc.Arbitrary<number> = fc.integer({ min: 1, max: 100 }),
): fc.Arbitrary<GameSettings> {
  return fc.record({
    repetitionTarget: targetArb,
    acceptanceDelayMs: fc.integer({ min: 0, max: 2000 }),
    ignoreRepeatMs: fc.integer({ min: 0, max: 3000 }),
    holdThresholdMs: fc.integer({ min: 300, max: 5000 }),
    language: fc.constantFrom('en' as const, 'pl' as const),
    stepReveal: fc.constantFrom('none' as const, 'numbers' as const, 'letters' as const, 'animals' as const),
  });
}

export const eventArb: fc.Arbitrary<SignalEvent> = fc.record({
  type: fc.constantFrom<SignalEvent['type']>('press', 'release', 'hold'),
  timestamp: fc.integer({ min: 0, max: 1_000_000 }),
});

export const releaseOrHoldArb: fc.Arbitrary<SignalEvent> = fc.record({
  type: fc.constantFrom<SignalEvent['type']>('release', 'hold'),
  timestamp: fc.integer({ min: 0, max: 1_000_000 }),
});

/** Elapsed times: mostly frame-like, sometimes long, sometimes degenerate (0, negative, non-finite). */
export const elapsedArb: fc.Arbitrary<number> = fc.oneof(
  { weight: 6, arbitrary: fc.integer({ min: 0, max: 200 }) },
  { weight: 3, arbitrary: fc.integer({ min: 0, max: 4000 }) },
  { weight: 1, arbitrary: fc.double({ min: 0, max: 4000, noNaN: true }) },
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

export const pressCount = (events: readonly SignalEvent[]): number => events.filter((e) => e.type === 'press').length;

/** Every state of a run: the created state, then one per step. */
export function runStates(settings: GameSettings, steps: readonly Step[]): GhostHopState[] {
  const states = [logic.create(settings)];
  for (const step of steps) states.push(logic.update(states[states.length - 1]!, step.events, step.elapsedMs));
  return states;
}

/** A reachable state: created from random settings, then stepped by random events and elapsed times. */
export function reachableStateArb(
  targetArb: fc.Arbitrary<number> = fc.integer({ min: 1, max: 100 }),
): fc.Arbitrary<GhostHopState> {
  return fc
    .tuple(settingsArb(targetArb), stepsArb())
    .map(([settings, steps]) => runStates(settings, steps)[steps.length]!);
}

/** A reachable state that is not complete: stepping stops before the step that would complete it. */
export function notCompleteStateArb(
  targetArb: fc.Arbitrary<number> = fc.integer({ min: 1, max: 100 }),
): fc.Arbitrary<GhostHopState> {
  return fc.tuple(settingsArb(targetArb), stepsArb()).map(([settings, steps]) => {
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

/** Deep-freezes a plain value so any mutation throws (ES modules run in strict mode). */
export function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) deepFreeze((value as Record<string, unknown>)[key]);
  }
  return value;
}

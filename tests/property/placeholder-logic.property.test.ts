import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { logic as placeholder } from '../helpers/placeholder-logic';
import type { GameLogic, GameSettings } from '../../skeleton/src/cartridge';
import type { SignalEvent } from '../../skeleton/src/engine';

interface Placeholder {
  readonly step: number;
  readonly target: number;
}

// Every app now ships its real game (each has its own suite); the placeholder lives on as a test fixture.
const apps: ReadonlyArray<readonly [string, GameLogic<Placeholder>]> = [['fixture', placeholder]];

function settings(repetitionTarget: number): GameSettings {
  return {
    repetitionTarget,
    acceptanceDelayMs: 0,
    ignoreRepeatMs: 0,
    holdThresholdMs: 1000,
    language: 'en',
    stepReveal: 'none',
  };
}

const targetArb = fc.integer({ min: 1, max: 100 });
const eventArb: fc.Arbitrary<SignalEvent> = fc.record({
  type: fc.constantFrom('press', 'release', 'hold' as const),
  timestamp: fc.nat(100000),
}) as fc.Arbitrary<SignalEvent>;
const stepArb = fc.record({
  events: fc.array(eventArb, { maxLength: 8 }),
  elapsedMs: fc.integer({ min: 0, max: 5000 }),
});
const stepsArb = fc.array(stepArb, { maxLength: 60 });
const numRuns = 100;

describe.each(apps)('placeholder logic: %s', (_name, logic) => {
  it('initial state is step 0 with the clamped target, not complete', () => {
    const state = logic.create(settings(7));
    expect(state.step).toBe(0);
    expect(state.target).toBe(7);
    expect(logic.progress(state)).toBe(0);
    expect(logic.isComplete(state)).toBe(false);
  });

  it('Feature: console-shell, Property 11: Game_Logic update is pure and progress is well-formed', () => {
    fc.assert(
      fc.property(targetArb, stepsArb, (target, steps) => {
        let state = logic.create(settings(target));
        let last = logic.progress(state);
        for (const { events, elapsedMs } of steps) {
          const snapshot = structuredClone(state);
          const next = logic.update(state, events, elapsedMs);
          expect(state).toEqual(snapshot);
          state = next;
          const p = logic.progress(state);
          expect(p).toBeGreaterThanOrEqual(0);
          expect(p).toBeLessThanOrEqual(1);
          expect(p).toBeGreaterThanOrEqual(last);
          if (logic.isComplete(state)) expect(p).toBe(1);
          last = p;
        }
      }),
      { numRuns },
    );
  });

  it('Feature: console-shell, Property 13: Placeholder step equals the clamped press count', () => {
    fc.assert(
      fc.property(targetArb, stepsArb, (target, steps) => {
        let state = logic.create(settings(target));
        let presses = 0;
        for (const { events, elapsedMs } of steps) {
          presses += events.filter((e) => e.type === 'press').length;
          state = logic.update(state, events, elapsedMs);
        }
        expect(state.step).toBe(Math.min(target, presses));
        expect(logic.progress(state)).toBe(state.step / state.target);
      }),
      { numRuns },
    );
  });
});

import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { logic, type GhostHopState } from '../../apps/ghost-hop/logic';
import { SignalEngine, type SignalEvent } from '../../skeleton/src/engine';
import { NUM_RUNS, filtersArb, rawTimelineArb, runStates, settingsArb, stepsArb } from '../helpers/ghost-hop-arbs';

// User property: progress never goes down.

const reached = (s: GhostHopState): number[] => Array.from({ length: s.position }, (_, i) => i + 1);

/** progress is position / gravestones in [0, 1], and nothing that marks progress goes down. */
function expectMonotonic(prev: GhostHopState, next: GhostHopState): void {
  const p = logic.progress(next);
  expect(p).toBe(next.position / next.gravestones);
  expect(p).toBeGreaterThanOrEqual(0);
  expect(p).toBeLessThanOrEqual(1);
  expect(next.position).toBeGreaterThanOrEqual(prev.position);
  expect(reached(next)).toEqual(expect.arrayContaining(reached(prev)));
  expect(p).toBeGreaterThanOrEqual(logic.progress(prev));
  if (logic.isComplete(prev)) expect(logic.isComplete(next)).toBe(true);
  if (logic.isReadyForSummary!(prev)) expect(logic.isReadyForSummary!(next)).toBe(true);
}

describe('Ghost Hop: progress', () => {
  // Feature: ghost-hop, Property 4: Progress is the position fraction and never decreases
  // **Validates: Requirements 3.8, 3.9, 20.3, 21.9, 21.10**
  it('never goes down for any events and elapsed times', () => {
    fc.assert(
      fc.property(settingsArb(fc.integer({ min: 1, max: 30 })), stepsArb(60), (settings, steps) => {
        const states = runStates(settings, steps);
        expect(logic.progress(states[0]!)).toBe(0);
        for (let i = 1; i < states.length; i++) expectMonotonic(states[i - 1]!, states[i]!);
      }),
      NUM_RUNS,
    );
  });

  // Feature: ghost-hop, Property 4: Progress is the position fraction and never decreases
  // **Validates: Requirements 3.8, 3.9, 20.3, 21.9, 21.10**
  it('never goes down for raw timelines through the real SignalEngine, any filters in range', () => {
    fc.assert(
      fc.property(filtersArb, fc.integer({ min: 1, max: 100 }), rawTimelineArb(80), (filters, target, timeline) => {
        const engine = new SignalEngine(filters);
        let state = logic.create({ ...filters, repetitionTarget: target, language: 'en', stepReveal: 'none' });
        let clock = 0;
        for (const [dt, on] of timeline) {
          clock += dt;
          const events: SignalEvent[] = [...engine.advanceTo(clock), ...engine.setRaw(on, clock)];
          const next = logic.update(state, events, dt);
          expectMonotonic(state, next);
          state = next;
        }
      }),
      NUM_RUNS,
    );
  });
});

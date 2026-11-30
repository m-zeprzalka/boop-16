import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { logic, type GhostHopState } from '../../apps/ghost-hop/logic';
import { SignalEngine, type SignalEvent } from '../../skeleton/src/engine';
import {
  NUM_RUNS,
  elapsedArb,
  eventArb,
  filtersArb,
  notCompleteStateArb,
  pressCount,
  rawTimelineArb,
} from '../helpers/ghost-hop-arbs';

// User property: progress grows by exactly one gravestone per accepted press.

const BASE = {
  acceptanceDelayMs: 0,
  ignoreRepeatMs: 0,
  holdThresholdMs: 1000,
  language: 'en' as const,
  stepReveal: 'none' as const,
};

describe('Ghost Hop: hop count', () => {
  // Feature: ghost-hop, Property 1: Hop count equals the clamped press count
  // **Validates: Requirements 2.1, 2.2, 3.1, 3.2, 21.8**
  it('create sets the clamped Gravestone_Count, the Start_Stone, zero clocks and not ready', () => {
    fc.assert(
      fc.property(fc.oneof(fc.integer({ min: -1000, max: 1000 }), fc.double()), (target) => {
        const state = logic.create({ ...BASE, repetitionTarget: target });
        const expected = Number.isFinite(target) ? Math.min(100, Math.max(1, Math.round(target))) : 1;
        expect(state.gravestones).toBe(expected);
        expect(state.position).toBe(0);
        expect(state.hopClockMs).toBe(0);
        expect(state.idleMs).toBe(0);
        expect(state.celebrationMs).toBe(0);
        expect(state.readyForSummary).toBe(false);
        expect(logic.isComplete(state)).toBe(false);
      }),
      NUM_RUNS,
    );
  });

  // Feature: ghost-hop, Property 1: Hop count equals the clamped press count
  // **Validates: Requirements 2.1, 2.2, 3.1, 3.2, 21.8**
  it('a not-complete state moves min(gravestones, position + presses), one stone per press', () => {
    fc.assert(
      fc.property(notCompleteStateArb(), fc.array(eventArb, { maxLength: 12 }), elapsedArb, (state, events, dt) => {
        expect(logic.isComplete(state)).toBe(false);
        const presses = pressCount(events);
        const next = logic.update(state, events, dt);
        expect(next.position).toBe(Math.min(state.gravestones, state.position + presses));
        expect(next.gravestones).toBe(state.gravestones);
        // A moving press leaves the hop clock at 0 in the returned state.
        if (presses > 0) expect(next.hopClockMs).toBe(0);
      }),
      NUM_RUNS,
    );
  });

  // Feature: ghost-hop, Property 1: Hop count equals the clamped press count
  // **Validates: Requirements 2.1, 2.2, 3.1, 3.2, 21.8**
  it('driven by the real SignalEngine, the position equals the accepted presses, capped at the count', () => {
    fc.assert(
      fc.property(filtersArb, fc.integer({ min: 1, max: 100 }), rawTimelineArb(80), (filters, target, timeline) => {
        const engine = new SignalEngine(filters);
        let state: GhostHopState = logic.create({ ...BASE, ...filters, repetitionTarget: target });
        let clock = 0;
        for (const [dt, on] of timeline) {
          clock += dt;
          const events: SignalEvent[] = [...engine.advanceTo(clock), ...engine.setRaw(on, clock)];
          state = logic.update(state, events, dt);
          expect(state.position).toBe(Math.min(state.gravestones, engine.pressCount));
        }
      }),
      NUM_RUNS,
    );
  });
});

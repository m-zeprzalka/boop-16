import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { CELEBRATION_MS, logic, type GhostHopState } from '../../apps/ghost-hop/logic';
import { SignalEngine, type SignalEvent } from '../../skeleton/src/engine';
import { NUM_RUNS, filtersArb } from '../helpers/ghost-hop-arbs';

// GHOST HOP is completable with one on/off signal for every target and every filter setting.
// The real SignalEngine turns taps into events; no Phaser is imported.

describe('Ghost Hop one-signal invariant', () => {
  // Feature: ghost-hop, Property 16: Every run completes and becomes ready on one signal
  // **Validates: Requirements 10.8, 20.4**
  it('completes after exactly repetitionTarget accepted signals and is ready within CELEBRATION_MS after', () => {
    fc.assert(
      fc.property(
        filtersArb,
        fc.oneof(fc.constantFrom(1, 100), fc.integer({ min: 1, max: 100 })),
        fc.constantFrom('none' as const, 'numbers' as const, 'letters' as const),
        fc.integer({ min: 0, max: 1500 }), // extra on-time past the acceptance delay
        fc.integer({ min: 0, max: 1500 }), // extra gap between taps
        fc.array(fc.integer({ min: 1, max: 120 }), { minLength: 1, maxLength: 20 }), // frame times after the end
        (filters, target, stepReveal, extraOn, extraGap, frames) => {
          const engine = new SignalEngine(filters);
          let state: GhostHopState = logic.create({ ...filters, repetitionTarget: target, language: 'en', stepReveal });
          let clock = 0;
          let accepted = 0;
          let sinceComplete = 0;

          const feed = (events: readonly SignalEvent[], dt: number): void => {
            const wasComplete = logic.isComplete(state);
            if (wasComplete) sinceComplete += dt;
            for (const e of events) if (e.type === 'press' && !logic.isComplete(state)) accepted += 1;
            state = logic.update(state, events, dt);
            // Never complete before the target-th accepted signal; complete exactly at it.
            expect(logic.isComplete(state)).toBe(accepted >= target);
            // With no signal after completion, ready comes exactly when CELEBRATION_MS of game time has passed.
            expect(logic.isReadyForSummary!(state)).toBe(logic.isComplete(state) && sinceComplete >= CELEBRATION_MS);
          };

          // One tap per repetition: on, held past the acceptance delay, off; spaced past the ignore-repeat window.
          let lastPress = -Infinity;
          let guard = 0;
          while (!logic.isComplete(state) && guard++ < target + 5) {
            const onAt = Math.max(clock + extraGap, lastPress + filters.ignoreRepeatMs);
            const pressAt = onAt + filters.acceptanceDelayMs;
            const offAt = pressAt + extraOn;
            feed(engine.advanceTo(onAt), onAt - clock);
            clock = onAt;
            feed(engine.setRaw(true, onAt), 0);
            feed(engine.advanceTo(offAt), offAt - clock);
            clock = offAt;
            feed(engine.setRaw(false, offAt), 0);
            lastPress = pressAt;
          }

          expect(logic.isComplete(state)).toBe(true);
          expect(accepted).toBe(target);
          expect(engine.pressCount).toBe(target);
          expect(logic.progress(state)).toBe(1);

          // No further signal: frames of game time only. Ready once CELEBRATION_MS has passed since completion.
          for (let i = 0; sinceComplete < CELEBRATION_MS; i++) {
            const dt = frames[i % frames.length]!;
            clock += dt;
            feed(engine.advanceTo(clock), dt);
          }
          expect(logic.isReadyForSummary!(state)).toBe(true);
        },
      ),
      NUM_RUNS,
    );
  });
});

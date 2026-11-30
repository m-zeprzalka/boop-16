import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { SignalEngine, type SignalEvent } from '../../skeleton/src/engine';
import { startSoundAdapter } from '../helpers/sound-fakes';

// Feature: signal-engine, Property 4: Silence below the gate never produces an event
// Validates: Requirements 8.9, 14.1
describe('Property 4: silence below the gate never produces an event', () => {
  it('levels that never reach the gate give no raw change and no engine event', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.double({ min: 0.05, max: 1, noNaN: true }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        fc.array(fc.double({ min: 0, max: 0.99, noNaN: true }), { minLength: 1, maxLength: 200 }),
        fc.record({
          acceptanceDelayMs: fc.integer({ min: 0, max: 2000 }),
          ignoreRepeatMs: fc.integer({ min: 0, max: 3000 }),
          holdThresholdMs: fc.integer({ min: 300, max: 5000 }),
        }),
        async (gate, marginFraction, fractions, filters) => {
          const { clock, mic, raw } = await startSoundAdapter({
            initialGate: { gate, hysteresisMargin: marginFraction * gate },
          });
          const engine = new SignalEngine(filters);
          const events: SignalEvent[] = [];
          for (const fraction of fractions) {
            mic.level = fraction * gate;
            clock.tick();
            for (const change of raw.splice(0)) {
              events.push(...engine.setRaw(change.on, change.timestamp));
              expect.fail('raw change below the gate');
            }
            events.push(...engine.advanceTo(clock.time));
          }
          events.push(...engine.advanceTo(clock.time + 10_000));
          expect(events).toEqual([]);
        },
      ),
      { numRuns: 100 },
    );
  });
});

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { SignalEngine, type FilterSettings, type SignalEvent } from '../../skeleton/src/engine/signal-engine';

const RUNS = { numRuns: 200 };

// Full allowed ranges, with both inclusive bounds always in the mix.
const filtersArb: fc.Arbitrary<FilterSettings> = fc.record({
  acceptanceDelayMs: fc.oneof(fc.constantFrom(0, 2000), fc.integer({ min: 0, max: 2000 })),
  ignoreRepeatMs: fc.oneof(fc.constantFrom(0, 3000), fc.integer({ min: 0, max: 3000 })),
  holdThresholdMs: fc.oneof(fc.constantFrom(300, 5000), fc.integer({ min: 300, max: 5000 })),
});

describe('signal engine completion properties', () => {
  // Feature: signal-engine, Property 18: Completability with one signal
  // Validates: Requirements 11.1, 11.2, 14.6
  it('Property 18: a long enough, well-spaced on-period always gives a press; delay + threshold gives a hold', () => {
    fc.assert(
      fc.property(
        filtersArb,
        fc.array(
          fc.record({ extraGap: fc.integer({ min: 0, max: 500 }), extraOn: fc.integer({ min: 0, max: 500 }) }),
          { minLength: 1, maxLength: 6 },
        ),
        (filters, periods) => {
          const engine = new SignalEngine(filters);
          const events: SignalEvent[] = [];
          let start = 0;
          let prevPress: number | null = null;
          for (const p of periods) {
            if (prevPress !== null) start = Math.max(start, prevPress + filters.ignoreRepeatMs + p.extraGap);
            const end = start + filters.acceptanceDelayMs + p.extraOn;
            events.push(...engine.setRaw(true, start));
            events.push(...engine.setRaw(false, end));
            prevPress = start + filters.acceptanceDelayMs;
            start = end + 1;
          }
          const presses = events.filter((e) => e.type === 'press');
          expect(presses.length).toBe(periods.length);
          expect(engine.pressCount).toBe(periods.length);

          // Hold: an on-period of exactly delay + threshold, with the hold fired by time alone.
          const fresh = new SignalEngine(filters);
          const held = [
            ...fresh.setRaw(true, 1000),
            ...fresh.advanceTo(1000 + filters.acceptanceDelayMs + filters.holdThresholdMs),
          ];
          expect(held.map((e) => e.type)).toEqual(['press', 'hold']);
          // And the same when the release arrives exactly at the threshold.
          const viaRelease = new SignalEngine(filters);
          const ev = [
            ...viaRelease.setRaw(true, 1000),
            ...viaRelease.setRaw(false, 1000 + filters.acceptanceDelayMs + filters.holdThresholdMs),
          ];
          expect(ev.map((e) => e.type)).toEqual(['press', 'hold', 'release']);
        },
      ),
      RUNS,
    );
  });

  // Feature: signal-engine, Property 19: Press count is monotonic and equals accepted signals
  // Validates: Requirements 11.3, 11.4, 14.3
  it('Property 19: pressCount never decreases and equals the presses emitted, one per on-period', () => {
    const opArb = fc.record({
      dt: fc.integer({ min: 0, max: 2500 }),
      kind: fc.constantFrom('on', 'off', 'advance', 'mute', 'filters'),
      len: fc.integer({ min: 1, max: 1500 }),
      f: filtersArb,
    });
    fc.assert(
      fc.property(filtersArb, fc.array(opArb, { maxLength: 40 }), (filters, ops) => {
        const engine = new SignalEngine(filters);
        let now = 0;
        let seenPresses = 0;
        let previousCount = 0;
        let pressOpen = false;
        const record = (events: SignalEvent[]): void => {
          for (const e of events) {
            if (e.type === 'press') {
              // One press per accepted on-period: the previous one must have been released.
              expect(pressOpen).toBe(false);
              pressOpen = true;
              seenPresses += 1;
            } else if (e.type === 'release') {
              pressOpen = false;
            }
          }
          expect(engine.pressCount).toBeGreaterThanOrEqual(previousCount);
          expect(engine.pressCount).toBe(seenPresses);
          previousCount = engine.pressCount;
        };
        for (const op of ops) {
          now += op.dt;
          if (op.kind === 'mute') record(engine.setMuteWindow(now, now + op.len));
          else if (op.kind === 'advance') record(engine.advanceTo(now));
          else if (op.kind === 'filters') {
            engine.setFilterSettings(op.f, now);
            record([]);
          } else record(engine.setRaw(op.kind === 'on', now));
        }
        record(engine.advanceTo(now + 100000));
      }),
      RUNS,
    );
  });
});

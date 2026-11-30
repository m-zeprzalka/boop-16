import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { SignalEngine, type FilterSettings, type SignalEvent } from '../../skeleton/src/engine/signal-engine';

const RUNS = { numRuns: 200 };

const filtersArb: fc.Arbitrary<FilterSettings> = fc.record({
  acceptanceDelayMs: fc.oneof(fc.constantFrom(0, 2000), fc.integer({ min: 0, max: 2000 })),
  ignoreRepeatMs: fc.oneof(fc.constantFrom(0, 3000), fc.integer({ min: 0, max: 3000 })),
  holdThresholdMs: fc.oneof(fc.constantFrom(300, 5000), fc.integer({ min: 300, max: 5000 })),
});

/** A prefix step: time moves forward by dt, then either a raw change or a plain advance. */
type Step = { dt: number; kind: 'on' | 'off' | 'advance' };
const stepArb: fc.Arbitrary<Step> = fc.record({
  dt: fc.integer({ min: 0, max: 2500 }),
  kind: fc.constantFrom('on', 'off', 'advance'),
});

function applyStep(engine: SignalEngine, now: number, step: Step): { now: number; events: SignalEvent[] } {
  const t = now + step.dt;
  const events =
    step.kind === 'advance' ? engine.advanceTo(t) : engine.setRaw(step.kind === 'on', t);
  return { now: t, events };
}

function runPrefix(engine: SignalEngine, steps: Step[]): { now: number; events: SignalEvent[] } {
  let now = 0;
  const events: SignalEvent[] = [];
  for (const step of steps) {
    const r = applyStep(engine, now, step);
    now = r.now;
    events.push(...r.events);
  }
  return { now, events };
}

/** True when the events leave a press without its release. */
function pressOpen(events: SignalEvent[]): boolean {
  let open = false;
  for (const e of events) {
    if (e.type === 'press') open = true;
    if (e.type === 'release') open = false;
  }
  return open;
}

describe('signal engine mute window properties', () => {
  // Feature: signal-engine, Property 10: Mute window start reconciles the open on-period
  // Validates: Requirements 6.4, 6.5
  it('Property 10: mute start releases an accepted signal once, and discards a pending one silently', () => {
    fc.assert(
      fc.property(
        filtersArb,
        fc.array(stepArb, { maxLength: 12 }),
        fc.integer({ min: 0, max: 3000 }),
        fc.integer({ min: 1, max: 2000 }),
        (filters, steps, gap, length) => {
          const engine = new SignalEngine(filters);
          const prefix = runPrefix(engine, steps);
          const start = prefix.now + gap;
          const returned = engine.setMuteWindow(start, start + length);

          // Presses/holds that fell due before the window may be returned; releases only come from the mute.
          const releases = returned.filter((e) => e.type === 'release');
          const openAfterDue = pressOpen([...prefix.events, ...returned.filter((e) => e.type !== 'release')]);
          if (openAfterDue) {
            expect(releases).toEqual([{ type: 'release', timestamp: start }]);
            expect(returned[returned.length - 1]).toEqual({ type: 'release', timestamp: start });
          } else {
            expect(releases).toEqual([]);
          }
          // Nothing the mute discarded may surface later, however long we wait.
          expect(engine.advanceTo(start + length + 100000)).toEqual([]);
        },
      ),
      RUNS,
    );
  });

  // Feature: signal-engine, Property 11: Mute window end is treated as off
  // Validates: Requirements 6.6
  it('Property 11: a raw signal still on at mute end acts as off until the next change to on', () => {
    fc.assert(
      fc.property(
        filtersArb,
        fc.integer({ min: 0, max: 1000 }),
        fc.integer({ min: 0, max: 3000 }),
        fc.integer({ min: 1, max: 2000 }),
        fc.boolean(),
        fc.integer({ min: 3000, max: 6000 }),
        (filters, t0, gap, length, toggleInside, later) => {
          const engine = new SignalEngine(filters);
          engine.setRaw(true, t0);
          const start = t0 + gap;
          const end = start + length;
          engine.setMuteWindow(start, end);
          if (toggleInside) {
            expect(engine.setRaw(false, start + length / 4)).toEqual([]);
            expect(engine.setRaw(true, start + length / 2)).toEqual([]);
          }
          // The raw signal is "on" from the caller's view, yet nothing is emitted after the mute.
          expect(engine.advanceTo(end + 10000)).toEqual([]);
          // Turning off now repeats the engine's off state, so it is ignored.
          expect(engine.setRaw(false, end + 10001)).toEqual([]);
          // The next change to on starts a fresh on-period.
          const on = end + 10001 + later;
          const events = [...engine.setRaw(true, on), ...engine.advanceTo(on + filters.acceptanceDelayMs)];
          const clamped = Math.min(2000, Math.max(0, filters.acceptanceDelayMs));
          expect(events[0]).toEqual({ type: 'press', timestamp: on + clamped });
        },
      ),
      RUNS,
    );
  });

  // Feature: signal-engine, Property 12: Mute window set semantics
  // Validates: Requirements 6.7, 6.8
  it('Property 12: a second mute extends to the later end, keeps the earlier start; an empty one is ignored', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 1000 }),
        fc.integer({ min: 2, max: 3000 }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        fc.integer({ min: -2000, max: 4000 }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        (s1, len1, startFrac, e2Offset, probeFrac) => {
          const e1 = s1 + len1;
          const s2 = s1 + Math.floor(startFrac * (len1 - 1)); // inside the active window
          const e2 = s2 + e2Offset; // may be <= s2 (ignored) or later than e1 (extends)
          const expectedEnd = e2 > s2 ? Math.max(e1, e2) : e1;

          const open = { acceptanceDelayMs: 0, ignoreRepeatMs: 0, holdThresholdMs: 300 };
          const engine = new SignalEngine(open);
          engine.setRaw(true, 0);
          engine.setMuteWindow(s1, e1);

          // The second request never produces a second release: the original start is kept.
          const second = engine.setMuteWindow(s2, e2);
          expect(second.filter((e) => e.type === 'release')).toEqual([]);

          // Probe a raw change at a random time from s2 to a bit past the expected end.
          const probe = s2 + Math.floor(probeFrac * (expectedEnd - s2 + 500));
          const events = [...engine.setRaw(true, probe), ...engine.advanceTo(probe + 100000)];
          if (probe < expectedEnd) {
            expect(events).toEqual([]);
          } else {
            expect(events[0]).toEqual({ type: 'press', timestamp: probe });
          }
        },
      ),
      RUNS,
    );
  });

  // Feature: signal-engine, Property 13: No accepted signal during mute
  // Validates: Requirements 6.3, 6.9
  it('Property 13: no press or hold timestamp lies inside a mute window', () => {
    const opArb = fc.record({
      dt: fc.integer({ min: 0, max: 2500 }),
      kind: fc.constantFrom('on', 'off', 'advance', 'mute'),
      muteLen: fc.integer({ min: 1, max: 3000 }),
    });
    fc.assert(
      fc.property(filtersArb, fc.array(opArb, { maxLength: 30 }), (filters, ops) => {
        const engine = new SignalEngine(filters);
        const windows: Array<{ start: number; end: number }> = [];
        const events: SignalEvent[] = [];
        let now = 0;
        for (const op of ops) {
          now += op.dt;
          if (op.kind === 'mute') {
            events.push(...engine.setMuteWindow(now, now + op.muteLen));
            windows.push({ start: now, end: now + op.muteLen });
          } else if (op.kind === 'advance') {
            events.push(...engine.advanceTo(now));
          } else {
            events.push(...engine.setRaw(op.kind === 'on', now));
          }
        }
        events.push(...engine.advanceTo(now + 100000));
        // A press stamped exactly at a window start was accepted before the window opened.
        for (const e of events) {
          if (e.type === 'release') continue;
          for (const w of windows) {
            expect(e.timestamp > w.start && e.timestamp < w.end).toBe(false);
          }
        }
      }),
      RUNS,
    );
  });
});

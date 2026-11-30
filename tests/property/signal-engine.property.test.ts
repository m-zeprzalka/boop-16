import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  SignalEngine,
  clampFilterSettings,
  type FilterSettings,
  type SignalEvent,
} from '../../skeleton/src/engine';

const RUNS = { numRuns: 200 };

// ---------------------------------------------------------------------------
// Generators and helpers
// ---------------------------------------------------------------------------

interface Segment {
  readonly gap: number; // off time before the on-period
  readonly len: number; // on-period length
}

interface Scenario {
  readonly filters: FilterSettings;
  readonly segs: readonly Segment[];
  /** When true the last on-period is never turned off; the replay ends while it is still on. */
  readonly open: boolean;
  /** Time advanced after the last raw change. */
  readonly extra: number;
}

interface Period {
  readonly start: number;
  readonly end: number; // for an open period: the end of the replay
  readonly open: boolean;
}

/** Full filter ranges, both inclusive bounds always reachable. */
const filtersArb: fc.Arbitrary<FilterSettings> = fc.record({
  acceptanceDelayMs: fc.oneof(fc.constantFrom(0, 1, 2000), fc.integer({ min: 0, max: 2000 })),
  ignoreRepeatMs: fc.oneof(fc.constantFrom(0, 1, 3000), fc.integer({ min: 0, max: 3000 })),
  holdThresholdMs: fc.oneof(fc.constantFrom(300, 301, 5000), fc.integer({ min: 300, max: 5000 })),
});

/** Durations biased towards the filter boundaries (value - 1, value, value + 1). */
function durationArb(f: FilterSettings): fc.Arbitrary<number> {
  const a = f.acceptanceDelayMs;
  const r = f.ignoreRepeatMs;
  const h = f.holdThresholdMs;
  return fc.oneof(
    { weight: 2, arbitrary: fc.integer({ min: 0, max: 6000 }) },
    { weight: 1, arbitrary: fc.integer({ min: 0, max: 3 }) },
    {
      weight: 3,
      arbitrary: fc
        .tuple(fc.constantFrom(a, r, h, a + h, r - a, a + r, a + h - r), fc.integer({ min: -1, max: 1 }))
        .map(([base, d]) => Math.max(0, base + d)),
    },
  );
}

const scenarioArb: fc.Arbitrary<Scenario> = filtersArb.chain((filters) =>
  fc.record({
    filters: fc.constant(filters),
    segs: fc.array(fc.record({ gap: durationArb(filters), len: durationArb(filters) }), { maxLength: 12 }),
    open: fc.boolean(),
    extra: fc.integer({ min: 0, max: 8000 }),
  }),
);

/** One flat list of calls; the replay of a Scenario into an engine. */
type Call =
  | { readonly kind: 'raw'; readonly on: boolean; readonly t: number }
  | { readonly kind: 'advance'; readonly t: number };

function toCalls(sc: Scenario): { calls: Call[]; periods: Period[]; endTime: number } {
  const calls: Call[] = [];
  const periods: Period[] = [];
  let cur = 0;
  sc.segs.forEach((seg, i) => {
    const start = cur + seg.gap;
    const end = start + seg.len;
    const isOpen = sc.open && i === sc.segs.length - 1;
    calls.push({ kind: 'raw', on: true, t: start });
    if (!isOpen) calls.push({ kind: 'raw', on: false, t: end });
    periods.push({ start, end, open: isOpen });
    cur = isOpen ? start : end;
  });
  const endTime = cur + sc.extra;
  calls.push({ kind: 'advance', t: endTime });
  // Open periods run to the end of the replay.
  const fixed = periods.map((p) => (p.open ? { ...p, end: endTime } : p));
  return { calls, periods: fixed, endTime };
}

function apply(engine: SignalEngine, call: Call): SignalEvent[] {
  return call.kind === 'raw' ? engine.setRaw(call.on, call.t) : engine.advanceTo(call.t);
}

function replay(engine: SignalEngine, calls: readonly Call[]): SignalEvent[] {
  return calls.flatMap((c) => apply(engine, c));
}

/** Independent reference model of the requirements (no mute). */
function expectedEvents(f: FilterSettings, periods: readonly Period[]): SignalEvent[] {
  const out: SignalEvent[] = [];
  let lastPress: number | null = null;
  for (const p of periods) {
    const due = p.start + f.acceptanceDelayMs;
    if (lastPress !== null && due - lastPress < f.ignoreRepeatMs) continue; // suppressed whole period
    if (p.end < due) continue; // shorter than the acceptance delay
    out.push({ type: 'press', timestamp: due });
    lastPress = due;
    const holdDue = due + f.holdThresholdMs;
    if (p.end >= holdDue) out.push({ type: 'hold', timestamp: holdDue });
    if (!p.open) out.push({ type: 'release', timestamp: p.end });
  }
  return out;
}

function presses(events: readonly SignalEvent[]): number[] {
  return events.filter((e) => e.type === 'press').map((e) => e.timestamp);
}

// ---------------------------------------------------------------------------

describe('signal engine properties', () => {
  // Feature: signal-engine, Property 9: Filter clamping
  // Validates: Requirements 3.1, 3.2, 4.1, 4.2, 5.1, 5.2
  it('Property 9: Filter clamping', () => {
    const num = (lo: number, hi: number): fc.Arbitrary<number> =>
      fc.oneof(
        fc.constantFrom(lo, hi, lo - 1, hi + 1, 0, -1, Infinity, -Infinity),
        fc.integer({ min: -10000, max: 10000 }),
        fc.double({ min: -1e9, max: 1e9, noNaN: true }),
      );
    const rawArb = fc.record({
      acceptanceDelayMs: num(0, 2000),
      ignoreRepeatMs: num(0, 3000),
      holdThresholdMs: num(300, 5000),
    });
    const clampTo = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

    fc.assert(
      fc.property(rawArb, scenarioArb, (raw, sc) => {
        const expected = {
          acceptanceDelayMs: clampTo(raw.acceptanceDelayMs, 0, 2000),
          ignoreRepeatMs: clampTo(raw.ignoreRepeatMs, 0, 3000),
          holdThresholdMs: clampTo(raw.holdThresholdMs, 300, 5000),
        };
        expect(clampFilterSettings(raw)).toEqual(expected);

        // The engine behaves as if built from the clamped values, via constructor and via update.
        const { calls } = toCalls(sc);
        const reference = replay(new SignalEngine(expected), calls);
        expect(replay(new SignalEngine(raw), calls)).toEqual(reference);
        const updated = new SignalEngine({ acceptanceDelayMs: 7, ignoreRepeatMs: 7, holdThresholdMs: 777 });
        updated.setFilterSettings(raw, 0);
        expect(replay(updated, calls)).toEqual(reference);
      }),
      RUNS,
    );
  });

  // Feature: signal-engine, Property 1: Acceptance delay gate
  // Validates: Requirements 1.2, 1.4, 1.6, 3.3, 3.4
  it('Property 1: Acceptance delay gate', () => {
    fc.assert(
      fc.property(scenarioArb, (sc) => {
        const { calls, periods } = toCalls(sc);
        const events = replay(new SignalEngine(sc.filters), calls);
        const a = sc.filters.acceptanceDelayMs;
        const pressTimes = presses(events);

        // An on-period shorter than the acceptance delay never produces a press.
        for (const p of periods) {
          if (p.end - p.start < a) {
            expect(pressTimes.some((t) => t > p.start && t <= p.end)).toBe(false);
          }
        }
        // Every press is stamped at some on-time + acceptance delay.
        for (const t of pressTimes) {
          expect(periods.some((p) => p.start + a === t)).toBe(true);
        }
        // A press happens iff the period is long enough and not suppressed (reference model).
        expect(pressTimes).toEqual(presses(expectedEvents(sc.filters, periods)));
      }),
      RUNS,
    );
  });

  // Feature: signal-engine, Property 2: Minimum press spacing
  // Validates: Requirements 4.3, 4.4, 4.5, 4.6
  it('Property 2: Minimum press spacing', () => {
    fc.assert(
      fc.property(scenarioArb, (sc) => {
        const { calls, periods } = toCalls(sc);
        const events = replay(new SignalEngine(sc.filters), calls);
        const times = presses(events);
        for (let i = 1; i < times.length; i++) {
          expect((times[i] as number) - (times[i - 1] as number)).toBeGreaterThanOrEqual(sc.filters.ignoreRepeatMs);
        }
        // Suppressed periods produce no press, hold or release: the whole stream matches the model.
        expect(events).toEqual(expectedEvents(sc.filters, periods));
        // Releases and holds never outnumber presses.
        expect(events.filter((e) => e.type === 'release').length).toBeLessThanOrEqual(times.length);
      }),
      RUNS,
    );
  });

  // Feature: signal-engine, Property 5: Hold mechanism
  // Validates: Requirements 1.5, 1.8, 5.3, 5.4, 5.5
  it('Property 5: Hold mechanism', () => {
    fc.assert(
      fc.property(scenarioArb, (sc) => {
        const { calls, periods } = toCalls(sc);
        const events = replay(new SignalEngine(sc.filters), calls);
        const h = sc.filters.holdThresholdMs;

        // Hold iff press-to-release (or to replay end) >= threshold, stamped press + threshold, at most one per period.
        let i = 0;
        const holds = events.filter((e) => e.type === 'hold');
        const expectedHolds = expectedEvents(sc.filters, periods).filter((e) => e.type === 'hold');
        expect(holds).toEqual(expectedHolds);
        for (const hold of holds) {
          const prior = events.slice(0, events.indexOf(hold)).filter((e) => e.type === 'press');
          expect((prior[prior.length - 1] as SignalEvent).timestamp + h).toBe(hold.timestamp);
          i++;
        }
        expect(i).toBeLessThanOrEqual(presses(events).length);
      }),
      RUNS,
    );

    // A due hold fires when time is advanced to it, with no further raw input; never earlier, never twice.
    fc.assert(
      fc.property(
        filtersArb,
        fc.integer({ min: 0, max: 5000 }),
        fc.integer({ min: 0, max: 3000 }),
        (f, start, tail) => {
          const engine = new SignalEngine(f);
          const press = start + f.acceptanceDelayMs;
          const holdDue = press + f.holdThresholdMs;
          const first = engine.setRaw(true, start);
          expect(first.some((e) => e.type === 'hold')).toBe(false);
          const early = engine.advanceTo(holdDue - 1);
          expect(early.some((e) => e.type === 'hold')).toBe(false);
          const due = engine.advanceTo(holdDue);
          expect(due.filter((e) => e.type === 'hold')).toEqual([{ type: 'hold', timestamp: holdDue }]);
          expect(engine.advanceTo(holdDue + tail).some((e) => e.type === 'hold')).toBe(false);
        },
      ),
      RUNS,
    );
  });

  // Feature: signal-engine, Property 6: Event ordering per on-period
  // Validates: Requirements 1.7
  it('Property 6: Event ordering per on-period', () => {
    fc.assert(
      fc.property(scenarioArb, (sc) => {
        const { calls } = toCalls(sc);
        const events = replay(new SignalEngine(sc.filters), calls);
        // Per on-period the sequence is a prefix of [press, hold, release].
        let state: 'idle' | 'pressed' | 'held' = 'idle';
        let lastTs = -Infinity;
        for (const e of events) {
          expect(e.timestamp).toBeGreaterThanOrEqual(lastTs);
          lastTs = e.timestamp;
          if (e.type === 'press') {
            expect(state).toBe('idle');
            state = 'pressed';
          } else if (e.type === 'hold') {
            expect(state).toBe('pressed');
            state = 'held';
          } else {
            expect(state === 'pressed' || state === 'held').toBe(true);
            state = 'idle';
          }
        }
      }),
      RUNS,
    );
  });

  // Feature: signal-engine, Property 7: Replay determinism
  // Validates: Requirements 2.4
  it('Property 7: Replay determinism', () => {
    fc.assert(
      fc.property(scenarioArb, (sc) => {
        const { calls } = toCalls(sc);
        const a = new SignalEngine(sc.filters);
        const b = new SignalEngine({ ...sc.filters });
        expect(replay(a, calls)).toEqual(replay(b, calls));
        expect(a.pressCount).toBe(b.pressCount);
      }),
      RUNS,
    );
  });

  // Feature: signal-engine, Property 8: Invalid input is a no-op
  // Validates: Requirements 2.5, 2.6
  it('Property 8: Invalid input is a no-op', () => {
    const noiseArb = fc.array(
      fc.record({
        kind: fc.constantFrom('stale-raw-on', 'stale-raw-off', 'stale-advance', 'repeat-raw', 'repeat-raw-late'),
        back: fc.integer({ min: 1, max: 5000 }),
        ahead: fc.integer({ min: 0, max: 5000 }),
      }),
      { minLength: 1, maxLength: 12 },
    );
    fc.assert(
      fc.property(scenarioArb, noiseArb, (sc, noise) => {
        const { calls } = toCalls(sc);
        const clean = new SignalEngine(sc.filters);
        const noisy = new SignalEngine(sc.filters);
        let raw = false;
        const cleanEvents: SignalEvent[] = [];
        const noisyEvents: SignalEvent[] = [];
        calls.forEach((call, idx) => {
          cleanEvents.push(...apply(clean, call));
          noisyEvents.push(...apply(noisy, call));
          if (call.kind === 'raw') raw = call.on;
          const n = noise[idx % noise.length]!;
          let out: SignalEvent[];
          switch (n.kind) {
            case 'stale-raw-on':
              out = noisy.setRaw(true, call.t - n.back);
              break;
            case 'stale-raw-off':
              out = noisy.setRaw(false, call.t - n.back);
              break;
            case 'stale-advance':
              out = noisy.advanceTo(call.t - n.back);
              break;
            case 'repeat-raw':
              out = noisy.setRaw(raw, call.t);
              break;
            default:
              out = noisy.setRaw(raw, call.t + n.ahead);
          }
          expect(out).toEqual([]);
        });
        expect(noisyEvents).toEqual(cleanEvents);
        expect(noisy.pressCount).toBe(clean.pressCount);
      }),
      RUNS,
    );
  });
});

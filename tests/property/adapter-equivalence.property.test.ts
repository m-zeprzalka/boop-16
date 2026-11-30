import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  PressAdapter,
  type PressEventListener,
  type PressEventTarget,
} from '../../skeleton/src/adapters/press-adapter';
import { SAMPLE_INTERVAL_MS } from '../../skeleton/src/adapters/sound-adapter';
import { SignalEngine, type FilterSettings, type SignalEvent } from '../../skeleton/src/engine';
import { startSoundAdapter } from '../helpers/sound-fakes';

class FakeTarget implements PressEventTarget {
  private readonly listeners = new Map<string, Set<PressEventListener>>();
  addEventListener(type: string, listener: PressEventListener): void {
    const set = this.listeners.get(type) ?? new Set<PressEventListener>();
    set.add(listener);
    this.listeners.set(type, set);
  }
  removeEventListener(type: string, listener: PressEventListener): void {
    this.listeners.get(type)?.delete(listener);
  }
  dispatch(type: string, timeStamp: number): void {
    for (const l of [...(this.listeners.get(type) ?? [])]) l({ timeStamp, code: 'Space' });
  }
}

interface Change {
  readonly timestamp: number;
  readonly on: boolean;
}

/** Alternating on/off changes, starting with on, at distinct multiples of the sample interval. */
const timelineArb = fc
  .array(fc.integer({ min: 1, max: 150 }), { minLength: 0, maxLength: 24 })
  .map((steps): Change[] => {
    let t = 0;
    return steps.map((step, i) => {
      t += step * SAMPLE_INTERVAL_MS;
      return { timestamp: t, on: i % 2 === 0 };
    });
  });

const filtersArb = fc.record({
  acceptanceDelayMs: fc.integer({ min: 0, max: 2000 }),
  ignoreRepeatMs: fc.integer({ min: 0, max: 3000 }),
  holdThresholdMs: fc.integer({ min: 300, max: 5000 }),
});

function run(changes: readonly Change[], end: number, filters: FilterSettings): SignalEvent[] {
  const engine = new SignalEngine(filters);
  const events: SignalEvent[] = [];
  for (const c of changes) events.push(...engine.setRaw(c.on, c.timestamp));
  events.push(...engine.advanceTo(end));
  return events;
}

// Feature: signal-engine, Property 3: Engine output is adapter-independent
// Validates: Requirements 10.1, 14.1
describe('Property 3: engine output is adapter-independent', () => {
  it('the same on/off timeline gives the same events through the press and sound adapters', async () => {
    await fc.assert(
      fc.asyncProperty(timelineArb, filtersArb, async (timeline, filters) => {
        const end = (timeline[timeline.length - 1]?.timestamp ?? 0) + 10_000;

        // Press adapter: key down / key up at the timeline timestamps.
        const target = new FakeTarget();
        const pressChanges: Change[] = [];
        const press = new PressAdapter({ target });
        press.start((timestamp, on) => pressChanges.push({ timestamp, on }));
        for (const c of timeline) target.dispatch(c.on ? 'keydown' : 'keyup', c.timestamp);
        press.stop();

        // Sound adapter: a loud or silent level at each sample tick.
        const { clock, mic, raw } = await startSoundAdapter({
          // The gate path itself: the release hangover is tested on its own (sound-adapter.test.ts).
          releaseMs: 0,
          initialGate: { gate: 0.5, hysteresisMargin: 0.2 },
        });
        let next = 0;
        mic.level = () => {
          while (next < timeline.length && (timeline[next]?.timestamp ?? Infinity) <= clock.time) {
            next += 1;
          }
          return next > 0 && timeline[next - 1]?.on === true ? 0.9 : 0;
        };
        while (clock.time < end) clock.tick();

        expect(raw).toEqual(pressChanges);
        expect(run(raw, end, filters)).toEqual(run(pressChanges, end, filters));
        expect(pressChanges).toEqual(timeline);
      }),
      { numRuns: 100 },
    );
  });
});

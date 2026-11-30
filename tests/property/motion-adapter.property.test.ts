import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { MOTION_HYSTERESIS_DEG, MotionAdapter } from '../../skeleton/src/adapters/motion-adapter';
import { PressAdapter, type PressEventListener, type PressEventTarget } from '../../skeleton/src/adapters/press-adapter';
import { SignalEngine, type FilterSettings, type SignalEvent } from '../../skeleton/src/engine';
import { FakeMotionTarget, tilted } from '../helpers/motion-fakes';

const FRAME_MS = 20;
/** Readings per steady pose: long enough for the low-pass filter to settle. */
const SETTLE_FRAMES = 25;

class FakeKeys implements PressEventTarget {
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

const filtersArb: fc.Arbitrary<FilterSettings> = fc.record({
  acceptanceDelayMs: fc.integer({ min: 0, max: 2000 }),
  ignoreRepeatMs: fc.integer({ min: 0, max: 3000 }),
  holdThresholdMs: fc.integer({ min: 300, max: 5000 }),
});

/**
 * One lift: from the rest pose (wobbling below the off line) up past the target and back down.
 * `peak` is how far past the target, `wobble` small shakes that stay inside the hysteresis band.
 */
const liftArb = fc.record({
  peak: fc.integer({ min: 2, max: 60 }),
  restWobble: fc.integer({ min: 0, max: 3 }),
  topWobble: fc.integer({ min: 0, max: MOTION_HYSTERESIS_DEG - 2 }),
});

function run(changes: ReadonlyArray<readonly [number, boolean]>, end: number, filters: FilterSettings): SignalEvent[] {
  const engine = new SignalEngine(filters);
  const events: SignalEvent[] = [];
  for (const [t, on] of changes) events.push(...engine.setRaw(on, t));
  events.push(...engine.advanceTo(end));
  return events;
}

describe('motion adapter properties', () => {
  // Feature: motion-adapter, Property 1: one repetition per pass over the target angle and back
  it('Property 1: each lift past the target angle and back is exactly one on-period, so one press', () => {
    fc.assert(
      fc.property(fc.integer({ min: 10, max: 90 }), fc.array(liftArb, { minLength: 0, maxLength: 8 }), (target, lifts) => {
        const source = new FakeMotionTarget();
        const adapter = new MotionAdapter({ target: source, getTargetAngle: () => target });
        const changes: Array<readonly [number, boolean]> = [];
        adapter.start((t, on) => changes.push([t, on]));
        let t = 0;
        const pose = (deg: number): void => {
          for (let i = 0; i < SETTLE_FRAMES; i++) source.emit((t += FRAME_MS), tilted(deg));
        };
        const rest = 0;
        pose(rest);
        for (const lift of lifts) {
          pose(rest + lift.restWobble);
          pose(rest + target + lift.peak);
          pose(rest + Math.max(target + 1, target + lift.peak - lift.topWobble));
          pose(rest);
        }
        adapter.stop();
        expect(changes.filter(([, on]) => on).length).toBe(lifts.length);
        const engine = run(changes, t + 10_000, { acceptanceDelayMs: 0, ignoreRepeatMs: 0, holdThresholdMs: 300 });
        expect(engine.filter((e) => e.type === 'press').length).toBe(lifts.length);
      }),
      { numRuns: 100 },
    );
  });

  // Feature: motion-adapter, Property 2: the same on/off timeline gives the same events as the press adapter
  it('Property 2: the same on/off timeline gives the same engine events through the motion and press adapters', () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: SETTLE_FRAMES + 2, max: 120 }), { maxLength: 16 }),
        fc.integer({ min: 15, max: 75 }),
        filtersArb,
        (steps, target, filters) => {
          // The motion adapter: the phone held at rest or tilted far past the target, frame by frame.
          const source = new FakeMotionTarget();
          const motion = new MotionAdapter({ target: source, getTargetAngle: () => target });
          const motionChanges: Array<readonly [number, boolean]> = [];
          motion.start((t, on) => motionChanges.push([t, on]));
          let t = 0;
          for (let i = 0; i < SETTLE_FRAMES; i++) source.emit((t += FRAME_MS), tilted(0));
          steps.forEach((frames, i) => {
            const deg = i % 2 === 0 ? target + 15 : 0;
            for (let f = 0; f < frames; f++) source.emit((t += FRAME_MS), tilted(deg));
          });
          const end = t + 10_000;
          motion.stop();

          // The press adapter: key down and up at exactly the times the motion signal changed.
          const keys = new FakeKeys();
          const press = new PressAdapter({ target: keys });
          const pressChanges: Array<readonly [number, boolean]> = [];
          press.start((ts, on) => pressChanges.push([ts, on]));
          for (const [ts, on] of motionChanges) keys.dispatch(on ? 'keydown' : 'keyup', ts);
          press.stop();

          expect(pressChanges).toEqual(motionChanges);
          expect(run(motionChanges, end, filters)).toEqual(run(pressChanges, end, filters));
          // One on-period per tilt, and none while the phone rests.
          expect(motionChanges.filter(([, on]) => on).length).toBe(Math.ceil(steps.length / 2));
        },
      ),
      { numRuns: 100 },
    );
  });
});

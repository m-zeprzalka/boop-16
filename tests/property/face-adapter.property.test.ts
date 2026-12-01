import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  FACE_COUNTDOWN_MS,
  FACE_GATE_IDLE,
  faceGateParams,
  stepFaceGate,
  type FaceGateState,
  type FaceGesture,
} from '../../skeleton/src/adapters/face-gate';
import { PressAdapter, type PressEventListener, type PressEventTarget } from '../../skeleton/src/adapters/press-adapter';
import { SignalEngine, type FilterSettings, type SignalEvent } from '../../skeleton/src/engine';
import { createFaceRig } from '../helpers/face-fakes';

/** A camera at 30 frames a second. */
const FRAME_MS = 33;
/** Frames per steady pose: long enough for the smoothing, the hold and the release of every gesture and sensitivity. */
const SETTLE_FRAMES = 40;
/** Calm frames first: the start countdown (the face in view before anything counts). */
const COUNTDOWN_FRAMES = Math.ceil(FACE_COUNTDOWN_MS / FRAME_MS) + 2;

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
const gestureArb = fc.constantFrom<FaceGesture>('mouth', 'eyes');
const sensitivityArb = fc.integer({ min: 0, max: 100 });

function engineEvents(changes: ReadonlyArray<readonly [number, boolean]>, end: number, filters: FilterSettings): SignalEvent[] {
  const engine = new SignalEngine(filters);
  const events: SignalEvent[] = [];
  for (const [t, on] of changes) events.push(...engine.setRaw(on, t));
  events.push(...engine.advanceTo(end));
  return events;
}

/** A score clearly over the on line (`share` 0..1 of the room above it) and one clearly under the off line. */
const over = (on: number, share: number): number => Math.min(1, on * 1.25 + 0.05 + share * (1 - Math.min(1, on * 1.25 + 0.05)));
const under = (off: number, share: number): number => off * 0.5 * share;

describe('face adapter properties', () => {
  // Feature: face-adapter, Property 1: one gesture made and relaxed is one repetition
  it('Property 1: each gesture held past the on line and relaxed is exactly one on-period, so one press', async () => {
    await fc.assert(
      fc.asyncProperty(
        gestureArb,
        sensitivityArb,
        fc.array(fc.record({ peak: fc.double({ min: 0, max: 1, noNaN: true }), rest: fc.double({ min: 0, max: 1, noNaN: true }), wobble: fc.boolean() }), { maxLength: 8 }),
        async (gesture, sensitivity, gestures) => {
          const rig = createFaceRig();
          rig.gesture = gesture;
          rig.sensitivity = sensitivity;
          await rig.start();
          const p = faceGateParams(gesture, sensitivity);
          const pose = (score: (i: number) => number): void => {
            for (let i = 0; i < SETTLE_FRAMES; i++) rig.frame(FRAME_MS, score(i));
          };
          for (let i = 0; i < COUNTDOWN_FRAMES; i++) rig.frame(FRAME_MS, under(p.off, 0));
          pose(() => under(p.off, 0));
          for (const g of gestures) {
            const top = over(p.on, g.peak);
            const low = under(p.off, g.rest);
            // Small shakes stay on their side of the lines (the hysteresis band is never crossed).
            pose((i) => (g.wobble && i % 3 === 0 ? Math.max(over(p.on, 0), top - 0.05) : top));
            pose((i) => (g.wobble && i % 4 === 0 ? low * 0.5 : low));
          }
          rig.adapter.stop();
          expect(rig.changes.filter(([, on]) => on).length).toBe(gestures.length);
          const events = engineEvents(rig.changes, rig.clock + 10_000, { acceptanceDelayMs: 0, ignoreRepeatMs: 0, holdThresholdMs: 300 });
          expect(events.filter((e) => e.type === 'press').length).toBe(gestures.length);
        },
      ),
      { numRuns: 100 },
    );
  });

  // Feature: face-adapter, Property 2: the same on/off timeline gives the same events as the press adapter
  it('Property 2: the same on/off timeline gives the same engine events through the face and press adapters', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(fc.integer({ min: SETTLE_FRAMES, max: 120 }), { maxLength: 16 }),
        gestureArb,
        sensitivityArb,
        filtersArb,
        async (steps, gesture, sensitivity, filters) => {
          // The face adapter: the gesture made and relaxed, frame by frame.
          const rig = createFaceRig();
          rig.gesture = gesture;
          rig.sensitivity = sensitivity;
          await rig.start();
          const p = faceGateParams(gesture, sensitivity);
          for (let i = 0; i < COUNTDOWN_FRAMES + SETTLE_FRAMES; i++) rig.frame(FRAME_MS, 0);
          steps.forEach((frames, i) => {
            const score = i % 2 === 0 ? over(p.on, 0.5) : 0;
            for (let f = 0; f < frames; f++) rig.frame(FRAME_MS, score);
          });
          const end = rig.clock + 10_000;
          rig.adapter.stop();
          const faceChanges = rig.changes;

          // The press adapter: key down and up at exactly the times the face signal changed.
          const keys = new FakeKeys();
          const press = new PressAdapter({ target: keys });
          const pressChanges: Array<readonly [number, boolean]> = [];
          press.start((ts, on) => pressChanges.push([ts, on]));
          for (const [ts, on] of faceChanges) keys.dispatch(on ? 'keydown' : 'keyup', ts);
          press.stop();

          expect(pressChanges).toEqual(faceChanges);
          expect(engineEvents(faceChanges, end, filters)).toEqual(engineEvents(pressChanges, end, filters));
          // One on-period per gesture, and none at rest.
          expect(faceChanges.filter(([, on]) => on).length).toBe(Math.ceil(steps.length / 2));
        },
      ),
      { numRuns: 100 },
    );
  });

  /** Arbitrary frames: a gap (ms) and a score, or no face. */
  const framesArb = fc.array(
    fc.record({
      gap: fc.integer({ min: 0, max: 400 }),
      score: fc.oneof(fc.constant(null), fc.double({ min: -0.5, max: 1.5, noNaN: false })),
    }),
    { maxLength: 200 },
  );

  /** The gate's states over the frames, each with its frame. */
  function trace(frames: ReadonlyArray<{ gap: number; score: number | null }>, gesture: FaceGesture, sensitivity: number) {
    const params = faceGateParams(gesture, sensitivity);
    let t = 0;
    let state: FaceGateState = FACE_GATE_IDLE;
    const out: Array<{ t: number; score: number | null; state: FaceGateState }> = [];
    for (const f of frames) {
      t += f.gap;
      state = stepFaceGate(state, { timestamp: t, score: f.score }, params);
      out.push({ t, score: f.score, state });
    }
    return { params, out };
  }

  // Feature: face-adapter, Property 3: with no face found the signal is never on
  it('Property 3: with no face it is never on; on, a face was seen within the release time', () => {
    fc.assert(
      fc.property(framesArb, gestureArb, sensitivityArb, (frames, gesture, sensitivity) => {
        const noFace = trace(frames.map((f) => ({ ...f, score: null })), gesture, sensitivity);
        expect(noFace.out.every(({ state }) => !state.on && !state.face)).toBe(true);
        const { params, out } = trace(frames, gesture, sensitivity);
        let lastFace = Number.NEGATIVE_INFINITY;
        for (const { t, score, state } of out) {
          if (score !== null && Number.isFinite(score)) lastFace = t;
          if (state.on) expect(t - lastFace).toBeLessThan(params.releaseMs);
        }
      }),
      { numRuns: 300 },
    );
  });

  // Feature: face-adapter, Property 4: every change is earned: the hold before on, the release before off
  it('Property 4: the signal turns on only after the hold time over the on line, and off only after the release time', () => {
    fc.assert(
      fc.property(framesArb, gestureArb, sensitivityArb, (frames, gesture, sensitivity) => {
        const { params, out } = trace(frames, gesture, sensitivity);
        let prev: FaceGateState = FACE_GATE_IDLE;
        out.forEach(({ t, state }, i) => {
          if (state.on && !prev.on) {
            // The level has been at or over the on line, with a face, for at least holdMs.
            const since = prev.aboveSince ?? t;
            expect(t - since).toBeGreaterThanOrEqual(params.holdMs);
            for (let j = i; j >= 0 && out[j]!.t >= since; j--) {
              expect(out[j]!.state.face).toBe(true);
              expect(out[j]!.state.level).toBeGreaterThanOrEqual(params.on);
            }
          }
          if (!state.on && prev.on) {
            // Off: under the off line (or no face) since at least releaseMs ago.
            expect(prev.belowSince).not.toBeNull();
            expect(t - (prev.belowSince as number)).toBeGreaterThanOrEqual(params.releaseMs);
          }
          prev = state;
        });
      }),
      { numRuns: 300 },
    );
  });

  it('a natural movement shorter than the hold never counts (example: talking, a quick glance)', () => {
    for (const gesture of ['mouth', 'eyes'] as const) {
      const params = faceGateParams(gesture, 50);
      let state: FaceGateState = FACE_GATE_IDLE;
      let t = 0;
      for (let word = 0; word < 20; word++) {
        // A syllable: two frames wide open, then the mouth closes for a moment.
        for (const score of [1, 1, 0, 0, 0, 0, 0, 0]) {
          t += FRAME_MS;
          state = stepFaceGate(state, { timestamp: t, score }, params);
          expect(state.on).toBe(false);
        }
      }
    }
  });
});

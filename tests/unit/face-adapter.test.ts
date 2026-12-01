import { describe, expect, it } from 'vitest';
import {
  FACE_MAX_DETECT_FAILURES,
  FaceAdapter,
  classifyCameraError,
  type FaceCamera,
  type FaceDetector,
} from '../../skeleton/src/adapters/face-adapter';
import { FACE_COUNTDOWN_MS, FACE_SETTLE_MS } from '../../skeleton/src/adapters/face-gate';
import { createFaceRig, FakeCamera, FakeScheduler } from '../helpers/face-fakes';

// Feature: face-adapter, Requirements 1 and 2: the adapter around the camera and the face model.

const named = (name: string): Error => Object.assign(new Error(name), { name });
/** A calm face in view long enough for the start countdown and the settling, before a gesture. */
const settle = (rig: ReturnType<typeof createFaceRig>): void => {
  for (let t = 0; t <= Math.max(FACE_COUNTDOWN_MS, FACE_SETTLE_MS) + 100; t += 50) rig.frame(50, 0);
};

describe('face adapter', () => {
  it('opens the camera, loads the model, then reads frames: starting, loading, searching, found', async () => {
    const rig = createFaceRig();
    await rig.start();
    expect(rig.statuses).toEqual(['starting', 'loading', 'searching']);
    expect(rig.adapter.running).toBe(true);
    rig.frame(50, 0.05);
    expect(rig.statuses.at(-1)).toBe('found');
    rig.frame(50, null);
    expect(rig.statuses.at(-1)).toBe('searching');
    expect(rig.readings).toHaveLength(2);
    expect(rig.readings[0]!.face).toBe(true);
    expect(rig.readings[1]!.face).toBe(false);
  });

  it('turns the signal on after the hold time and off after the release, on the clock of the frames', async () => {
    const rig = createFaceRig();
    await rig.start();
    settle(rig);
    const calm = rig.clock;
    for (let i = 0; i < 6; i++) rig.frame(50, 0.05);
    for (let i = 0; i < 12; i++) rig.frame(50, 0.9);
    for (let i = 0; i < 12; i++) rig.frame(50, 0.0);
    expect(rig.changes.map(([, on]) => on)).toEqual([true, false]);
    const [on, off] = rig.changes;
    expect(on![0]).toBeGreaterThanOrEqual(calm + 300 + 150);
    expect(off![0]).toBeGreaterThan(on![0]);
  });

  it('skips a tick with no new camera frame, and keeps the frame interval', async () => {
    const rig = createFaceRig({ frameIntervalMs: 50 });
    await rig.start();
    rig.frame(50, undefined);
    expect(rig.readings).toHaveLength(0);
    rig.frame(20, 0.1);
    rig.frame(20, 0.1); // 20 ms after the last detection: too soon
    expect(rig.readings).toHaveLength(1);
    rig.frame(30, 0.1); // 50 ms after it
    expect(rig.readings).toHaveLength(2);
  });

  it('reads the gesture and the sensitivity on every frame', async () => {
    const rig = createFaceRig();
    await rig.start();
    rig.frame(50, 0.2);
    expect(rig.readings.at(-1)!.params.on).toBeCloseTo(0.3, 5);
    rig.sensitivity = 100;
    rig.frame(50, 0.2);
    expect(rig.readings.at(-1)!.params.on).toBeCloseTo(0.1, 5);
    rig.gesture = 'eyes';
    rig.frame(50, 0.2);
    expect(rig.readings.at(-1)!.params.on).toBeCloseTo(0.08, 5);
  });

  it('stop turns the camera off, stops the frames and reports a held signal off', async () => {
    const rig = createFaceRig();
    await rig.start();
    settle(rig);
    for (let i = 0; i < 10; i++) rig.frame(50, 0.9);
    expect(rig.adapter.on).toBe(true);
    rig.adapter.stop();
    expect(rig.changes.at(-1)).toEqual([rig.clock, false]);
    expect(rig.camera.stopped).toBe(1);
    expect(rig.adapter.running).toBe(false);
    expect(rig.scheduler.waiting).toBe(false);
    rig.adapter.stop();
    expect(rig.camera.stopped).toBe(1);
  });

  it('release (the page hidden) reports off and starts the gate over', async () => {
    const rig = createFaceRig();
    await rig.start();
    settle(rig);
    for (let i = 0; i < 10; i++) rig.frame(50, 0.9);
    rig.adapter.release(rig.clock + 5);
    expect(rig.changes.at(-1)).toEqual([rig.clock + 5, false]);
    rig.frame(50, 0.9);
    expect(rig.adapter.on).toBe(false);
    expect(rig.adapter.running).toBe(true);
  });

  it('a camera that opens after stop is turned off at once', async () => {
    const camera = new FakeCamera();
    let resolve!: (c: FaceCamera) => void;
    const adapter = new FaceAdapter({
      openCamera: () => new Promise<FaceCamera>((r) => (resolve = r)),
      loadDetector: () => Promise.resolve({ detect: () => null } satisfies FaceDetector),
      getGesture: () => 'mouth',
      getSensitivity: () => 50,
      scheduler: new FakeScheduler(),
      now: () => 0,
    });
    const starting = adapter.start(() => undefined);
    adapter.stop();
    resolve(camera);
    await starting;
    expect(camera.stopped).toBe(1);
    expect(adapter.running).toBe(false);
  });

  it.each([
    ['NotAllowedError', 'denied'],
    ['SecurityError', 'denied'],
    ['NotReadableError', 'busy'],
    ['NotFoundError', 'no-device'],
    ['OverconstrainedError', 'no-device'],
    ['NotSupportedError', 'no-api'],
    ['WeirdError', 'other'],
  ] as const)('a camera error %s is reported as %s, with the signal off and no frames', async (name, reason) => {
    const rig = createFaceRig({ openCamera: () => Promise.reject(named(name)) });
    await rig.start();
    expect(rig.errors).toEqual([{ reason, name }]);
    expect(rig.adapter.running).toBe(false);
    expect(rig.changes).toEqual([]);
  });

  it('a model that cannot load is a model error, and the camera is turned off', async () => {
    const rig = createFaceRig({ loadDetector: () => Promise.reject(named('TypeError')) });
    await rig.start();
    expect(rig.errors).toEqual([{ reason: 'model', name: 'TypeError' }]);
    expect(rig.camera.stopped).toBe(1);
  });

  it('a model that keeps failing on frames is a model error; one failure is just no face', async () => {
    const rig = createFaceRig();
    await rig.start();
    settle(rig);
    for (let i = 0; i < 10; i++) rig.frame(50, 0.9);
    rig.detector.throws = true;
    rig.frame(50, 0.9);
    expect(rig.errors).toEqual([]);
    for (let i = 1; i < FACE_MAX_DETECT_FAILURES; i++) rig.frame(50, 0.9);
    expect(rig.errors).toEqual([{ reason: 'model', name: 'GpuError', message: 'lost context' }]);
    expect(rig.changes.at(-1)![1]).toBe(false);
    expect(rig.camera.stopped).toBe(1);
  });

  it('classifies an error without a name as other', () => {
    expect(classifyCameraError(null)).toEqual({ reason: 'other' });
    expect(classifyCameraError({ name: '' })).toEqual({ reason: 'other' });
  });
});

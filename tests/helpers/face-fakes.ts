/**
 * Fakes for the face adapter: a camera, a face model that reads a scripted score, a frame
 * scheduler and a clock driven by the test. Pure: no DOM, no model, no camera.
 */
import { FaceAdapter, type FaceAdapterError, type FaceAdapterOptions, type FaceCamera, type FaceDetector, type FaceReading, type FaceStatus } from '../../skeleton/src/adapters/face-adapter';
import type { FaceCategory, FaceGesture } from '../../skeleton/src/adapters/face-gate';

/** One scripted frame: the gesture's score, or null for no face, or undefined for no new camera frame. */
export type ScriptedFrame = number | null | undefined;

export class FakeCamera implements FaceCamera {
  readonly frame = { fake: 'video' };
  stopped = 0;
  stop(): void {
    this.stopped += 1;
  }
}

/** A face model that returns the next scripted frame as blendshapes of the gesture. */
export class FakeDetector implements FaceDetector {
  next: ScriptedFrame = null;
  throws = false;
  calls = 0;
  constructor(private readonly gesture: () => FaceGesture) {}
  detect(_frame: unknown, _timestamp: number): readonly FaceCategory[] | null | undefined {
    this.calls += 1;
    if (this.throws) throw Object.assign(new Error('lost context'), { name: 'GpuError' });
    const score = this.next;
    if (score === undefined || score === null) return score;
    return this.gesture() === 'eyes'
      ? [
          { categoryName: 'eyeWideLeft', score },
          { categoryName: 'eyeWideRight', score },
        ]
      : [{ categoryName: 'jawOpen', score }];
  }
}

/** A scheduler the test ticks by hand: each tick runs the callback waiting for the next frame. */
export class FakeScheduler {
  private pending: (() => void) | null = null;
  private seq = 0;
  cancelled = 0;
  request(callback: () => void): unknown {
    this.pending = callback;
    this.seq += 1;
    return this.seq;
  }
  cancel(): void {
    this.cancelled += 1;
    this.pending = null;
  }
  get waiting(): boolean {
    return this.pending !== null;
  }
  tick(): void {
    const cb = this.pending;
    this.pending = null;
    cb?.();
  }
}

/** A face adapter wired to fakes, with every callback recorded. */
export interface FaceRig {
  readonly adapter: FaceAdapter;
  readonly camera: FakeCamera;
  readonly detector: FakeDetector;
  readonly scheduler: FakeScheduler;
  readonly changes: Array<readonly [number, boolean]>;
  readonly statuses: FaceStatus[];
  readonly errors: FaceAdapterError[];
  readonly readings: FaceReading[];
  clock: number;
  gesture: FaceGesture;
  sensitivity: number;
  /** Starts the adapter and lets the camera and the model promises settle. */
  start(): Promise<void>;
  /** One camera frame at `clock += stepMs` with `frame` (score, null: no face, undefined: no new frame). */
  frame(stepMs: number, frame: ScriptedFrame): void;
}

export function createFaceRig(overrides: Partial<FaceAdapterOptions> = {}): FaceRig {
  const camera = new FakeCamera();
  const scheduler = new FakeScheduler();
  const rig = {
    camera,
    scheduler,
    changes: [] as Array<readonly [number, boolean]>,
    statuses: [] as FaceStatus[],
    errors: [] as FaceAdapterError[],
    readings: [] as FaceReading[],
    clock: 0,
    gesture: 'mouth' as FaceGesture,
    sensitivity: 50,
  } as FaceRig & { detector: FakeDetector; adapter: FaceAdapter };
  rig.detector = new FakeDetector(() => rig.gesture);
  rig.adapter = new FaceAdapter({
    openCamera: () => Promise.resolve(camera),
    loadDetector: () => Promise.resolve(rig.detector),
    getGesture: () => rig.gesture,
    getSensitivity: () => rig.sensitivity,
    scheduler,
    now: () => rig.clock,
    frameIntervalMs: 0,
    onStatus: (status) => rig.statuses.push(status),
    onError: (error) => rig.errors.push(error),
    onReading: (reading) => rig.readings.push(reading),
    ...overrides,
  });
  rig.start = async () => {
    await rig.adapter.start((timestamp, on) => rig.changes.push([timestamp, on]));
  };
  rig.frame = (stepMs, frame) => {
    rig.clock += stepMs;
    rig.detector.next = frame;
    scheduler.tick();
  };
  return rig;
}

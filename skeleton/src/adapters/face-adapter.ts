/**
 * Face adapter: a face gesture seen by the front camera as an on/off signal, for
 * children who can neither tap nor speak.
 *
 * It opens the camera, loads the face model (MediaPipe Face Landmarker, on the
 * device: frames are never stored or sent), and on every new camera frame (at
 * most one detection per `frameIntervalMs`) reads the gesture's score from the
 * model's blendshapes and steps the pure face gate (`face-gate.ts`). Every
 * change of the gate calls `onChange(timestamp, on)`, on the same clock as the
 * other adapters (`performance.now()` by default).
 *
 * A thin wrapper like the other adapters: it only turns a source into an on/off
 * timeline for the signal engine and carries no source identity. The camera,
 * the model, the frame scheduler and the clock are injected, so it is tested
 * with fakes; nothing touches the DOM at module load. The browser parts live in
 * `skeleton/src/console/face-camera.ts` (the camera, opened inside the click
 * that chose Face) and `skeleton/src/console/face-landmarker.ts` (the model,
 * loaded lazily, only when the face is chosen).
 *
 * _Requirements: face-adapter 1.1-1.7, 2.1-2.6, 4.1-4.4_
 */
import type { Adapter, RawSignalCallback } from './adapter';
import {
  FACE_GATE_IDLE,
  faceCountdownLeft,
  faceGateParams,
  gestureScore,
  stepFaceGate,
  type FaceCategory,
  type FaceGateParams,
  type FaceGateState,
  type FaceGesture,
} from './face-gate';

/**
 * Why the face could not start, so the therapist gets a message that says what to do:
 * `no-api` (the browser has no camera API: an in-app browser, or a page not served over
 * HTTPS), `denied` (camera access blocked), `busy` (another app holds the camera),
 * `no-device` (no camera), `model` (the face model could not load or run), `other`.
 */
export type FaceAdapterErrorReason = 'no-api' | 'denied' | 'busy' | 'no-device' | 'model' | 'other';

export interface FaceAdapterError {
  readonly reason: FaceAdapterErrorReason;
  /** The browser's error name (e.g. NotAllowedError), for the therapist's report. */
  readonly name?: string;
  /** For a model error: the start of the error's own message, for the report (it says what failed). */
  readonly message?: string;
}

/** The longest message kept from a model error. */
export const FACE_ERROR_MESSAGE_MAX = 120;

/** A model error with the error's name and the start of its message (when it says more than the name). */
export function modelError(error: unknown): FaceAdapterError {
  const e = error as { name?: unknown; message?: unknown } | null;
  const name = typeof e?.name === 'string' && e.name !== '' ? e.name : undefined;
  const raw = typeof e?.message === 'string' ? e.message : typeof error === 'string' ? error : '';
  const message = raw.replace(/\s+/g, ' ').trim().slice(0, FACE_ERROR_MESSAGE_MAX);
  return {
    reason: 'model',
    ...(name === undefined ? {} : { name }),
    ...(message === '' || message === name ? {} : { message }),
  };
}

/** Sorts a camera (getUserMedia) error by what the person can do about it. */
export function classifyCameraError(error: unknown): FaceAdapterError {
  const raw = (error as { name?: unknown } | null)?.name;
  const name = typeof raw === 'string' && raw !== '' ? raw : undefined;
  const withName = name === undefined ? {} : { name };
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
    return { reason: 'denied', ...withName };
  }
  if (name === 'NotReadableError' || name === 'TrackStartError' || name === 'AbortError') {
    return { reason: 'busy', ...withName };
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError' || name === 'OverconstrainedError') {
    return { reason: 'no-device', ...withName };
  }
  if (name === 'NotSupportedError' || name === 'TypeError') return { reason: 'no-api', ...withName };
  return { reason: 'other', ...withName };
}

/** Where the face source stands, for the preview: opening the camera, loading the model, looking for a face, found. */
export type FaceStatus = 'starting' | 'loading' | 'searching' | 'found';

/** An open camera: its frame source (a video element in the browser) and how to turn it off. */
export interface FaceCamera {
  readonly frame: unknown;
  stop(): void;
}

/**
 * The face model as the adapter uses it. `detect` returns the first face's blendshapes,
 * `null` when no face is in the frame, or `undefined` when there is no new camera frame yet.
 */
export interface FaceDetector {
  detect(frame: unknown, timestamp: number): readonly FaceCategory[] | null | undefined;
}

export interface FaceFrameScheduler {
  request(callback: () => void): unknown;
  cancel(handle: unknown): void;
}

/** What the preview shows after every detection. */
export interface FaceReading {
  readonly timestamp: number;
  /** A face is in the camera view. */
  readonly face: boolean;
  /** The smoothed score of the gesture (NaN with no face). */
  readonly level: number;
  /** The signal. */
  readonly on: boolean;
  /** The thresholds in force. */
  readonly params: FaceGateParams;
  /** The start countdown's time left (ms) while it runs (the face in view, nothing counts yet), else null. */
  readonly countdownMs: number | null;
}

export interface FaceAdapterOptions {
  /** Opens the front camera. Called at once in `start`, so inside the click that chose the face. */
  readonly openCamera: () => Promise<FaceCamera>;
  /** Loads the face model (lazily, the first time the face is chosen). */
  readonly loadDetector: () => Promise<FaceDetector>;
  /** The therapist's gesture and face sensitivity, read on every frame (a change applies at once). */
  readonly getGesture: () => FaceGesture;
  readonly getSensitivity: () => number;
  /** Defaults to requestAnimationFrame, resolved in `start()`. */
  readonly scheduler?: FaceFrameScheduler;
  /** Monotonic time in ms. Defaults to `performance.now()`. */
  readonly now?: () => number;
  /** The least time between two detections (ms). Default FACE_FRAME_INTERVAL_MS. */
  readonly frameIntervalMs?: number;
  readonly onError?: (error: FaceAdapterError) => void;
  readonly onStatus?: (status: FaceStatus) => void;
  readonly onReading?: (reading: FaceReading) => void;
}

/** At most one detection every 50 ms (20 a second): smooth enough, and kind to a phone's battery. */
export const FACE_FRAME_INTERVAL_MS = 50;
/** The model failing this many frames in a row (a lost GPU, a broken build) is an error, not "no face". */
export const FACE_MAX_DETECT_FAILURES = 30;

function defaultScheduler(): FaceFrameScheduler {
  const g = globalThis as {
    requestAnimationFrame?: (cb: () => void) => number;
    cancelAnimationFrame?: (handle: number) => void;
  };
  if (typeof g.requestAnimationFrame === 'function' && typeof g.cancelAnimationFrame === 'function') {
    const raf = g.requestAnimationFrame.bind(globalThis);
    const caf = g.cancelAnimationFrame.bind(globalThis);
    return { request: (cb) => raf(cb), cancel: (handle) => caf(handle as number) };
  }
  return {
    request: (cb) => globalThis.setTimeout(cb, 16),
    cancel: (handle) => globalThis.clearTimeout(handle as ReturnType<typeof setTimeout>),
  };
}

function defaultNow(): number {
  return (globalThis as { performance: { now(): number } }).performance.now();
}

export class FaceAdapter implements Adapter {
  private readonly options: FaceAdapterOptions;
  private readonly now: () => number;
  private readonly interval: number;
  private scheduler: FaceFrameScheduler | null = null;

  private generation = 0;
  private callback: RawSignalCallback | null = null;
  private camera: FaceCamera | null = null;
  private detector: FaceDetector | null = null;
  private handle: unknown = null;
  private state: FaceGateState = FACE_GATE_IDLE;
  private lastDetect = Number.NEGATIVE_INFINITY;
  private failures = 0;
  private status: FaceStatus | null = null;

  constructor(options: FaceAdapterOptions) {
    this.options = options;
    this.now = options.now ?? defaultNow;
    const interval = options.frameIntervalMs;
    this.interval = interval !== undefined && Number.isFinite(interval) && interval >= 0 ? interval : FACE_FRAME_INTERVAL_MS;
  }

  /** True while the camera is open and frames are read. */
  get running(): boolean {
    return this.handle !== null;
  }

  /** True while the signal is on. */
  get on(): boolean {
    return this.state.on;
  }

  /**
   * Opens the camera and loads the model (both at once), then reads frames. Never rejects:
   * a failure goes to `onError` (the signal stays off) and the adapter stops.
   */
  async start(onChange: RawSignalCallback): Promise<void> {
    this.stop();
    const generation = this.generation;
    this.callback = onChange;
    this.setStatus('starting');
    // Both start now: the camera inside the click that chose the face, the model at the same time.
    let cameraPromise: Promise<FaceCamera>;
    let detectorPromise: Promise<FaceDetector>;
    try {
      cameraPromise = this.options.openCamera();
    } catch (error) {
      cameraPromise = Promise.reject(error);
    }
    try {
      detectorPromise = this.options.loadDetector();
    } catch (error) {
      detectorPromise = Promise.reject(error);
    }
    // A model that fails while the camera is still opening is reported once the camera is settled.
    detectorPromise.catch(() => undefined);

    let camera: FaceCamera;
    try {
      camera = await cameraPromise;
    } catch (error) {
      if (generation === this.generation) this.fail(classifyCameraError(error));
      return;
    }
    if (generation !== this.generation) {
      camera.stop();
      return;
    }
    this.camera = camera;
    this.setStatus('loading');

    let detector: FaceDetector;
    try {
      detector = await detectorPromise;
    } catch (error) {
      if (generation === this.generation) {
        this.fail(modelError(error));
      }
      return;
    }
    if (generation !== this.generation) return;
    this.detector = detector;
    this.setStatus('searching');
    this.scheduler = this.options.scheduler ?? defaultScheduler();
    this.schedule(generation);
  }

  /** Turns the camera off and stops reading frames; a signal that was on is reported off. The model stays loaded. */
  stop(): void {
    this.generation += 1;
    if (this.handle !== null) this.scheduler?.cancel(this.handle);
    this.handle = null;
    this.camera?.stop();
    this.camera = null;
    this.detector = null;
    this.release(this.state.lastTimestamp);
    this.callback = null;
    this.lastDetect = Number.NEGATIVE_INFINITY;
    this.failures = 0;
    this.status = null;
  }

  /**
   * The signal goes off now (if it was on) and the gate starts over: the gesture must be seen
   * again before it counts. Used when the page is hidden (no frames come then).
   */
  release(timestamp: number = this.now()): void {
    const wasOn = this.state.on;
    const at = Number.isFinite(timestamp) ? timestamp : this.now();
    this.state = FACE_GATE_IDLE;
    if (wasOn) this.callback?.(at, false);
  }

  private setStatus(status: FaceStatus): void {
    if (status === this.status) return;
    this.status = status;
    this.options.onStatus?.(status);
  }

  /** Stops (a signal that was on is reported off) and reports the error. */
  private fail(error: FaceAdapterError): void {
    this.stop();
    this.options.onError?.(error);
  }

  private schedule(generation: number): void {
    const scheduler = this.scheduler;
    if (scheduler === null || generation !== this.generation) return;
    this.handle = scheduler.request(() => {
      if (generation !== this.generation) return;
      this.handle = null;
      this.tick();
      this.schedule(generation);
    });
  }

  /** One scheduler tick: a detection when the interval has passed and the camera has a new frame. */
  private tick(): void {
    const camera = this.camera;
    const detector = this.detector;
    if (camera === null || detector === null) return;
    const now = this.now();
    if (now - this.lastDetect < this.interval) return;
    let categories: readonly FaceCategory[] | null | undefined;
    try {
      categories = detector.detect(camera.frame, now);
      this.failures = 0;
    } catch (error) {
      this.failures += 1;
      if (this.failures >= FACE_MAX_DETECT_FAILURES) {
        this.fail(modelError(error));
        return;
      }
      categories = null;
    }
    if (categories === undefined) return; // no new camera frame yet
    this.lastDetect = now;
    this.push(now, categories);
  }

  /** Steps the gate with one detection and reports a change. */
  private push(timestamp: number, categories: readonly FaceCategory[] | null): void {
    const gesture = this.options.getGesture();
    const params = faceGateParams(gesture, this.options.getSensitivity());
    const score = categories === null ? null : gestureScore(categories, gesture);
    const before = this.state;
    const next = stepFaceGate(before, { timestamp, score: score !== null && Number.isFinite(score) ? score : null }, params);
    this.state = next;
    if (next.on !== before.on) this.callback?.(next.lastTimestamp, next.on);
    this.setStatus(next.face ? 'found' : 'searching');
    this.options.onReading?.({
      timestamp: next.lastTimestamp,
      face: next.face,
      level: next.level,
      on: next.on,
      params,
      countdownMs: faceCountdownLeft(next, params),
    });
  }
}

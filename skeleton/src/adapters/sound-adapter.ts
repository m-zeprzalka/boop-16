import type { Adapter, RawSignalCallback } from './adapter';
import {
  applySensitivity,
  computeHysteresisMargin,
  finishCalibration,
  type CalibrationResult,
} from './calibration';
import { addDuckWindow, applyHysteresis, gateSettingsAt, type DuckWindow, type GateSettings } from './level-gate';

/** Silence phase length of calibration. */
export const CALIBRATION_SILENCE_MS = 2000;
/** Sound phase length of calibration. */
export const CALIBRATION_SOUND_MS = 3000;
/** Time between level reads. 20 ms is 50 Hz, above the 30 Hz minimum. */
export const SAMPLE_INTERVAL_MS = 20;

/**
 * Gate used until a calibration succeeds. A normal voice close to the device (30-50 cm,
 * about 0.15 on a laptop in our tests) counts; a whisper and quiet talk from across the room
 * (1.5-3 m, about 10-15 dB lower at the microphone) do not. It is about 7 dB over the earlier
 * 0.045, which let an adult's quiet voice across a therapy room move the game. Microphone
 * sensitivity 100 % halves it (0.05) for a very quiet child. A calibration replaces it.
 */
export const DEFAULT_GATE_SETTINGS: GateSettings = { gate: 0.1, hysteresisMargin: 0.035 };

/**
 * A level below the off threshold turns the signal off only after this long,
 * so the small dips of a held voice or breath (between syllables, a breath
 * catch) do not break a hold. Short enough that a release still feels at once.
 */
export const SOUND_RELEASE_MS = 120;

export type SoundAdapterErrorKind = 'permission-denied' | 'unavailable';

/**
 * Why the microphone could not start, so the therapist gets a message that says
 * what to do: `no-api` (the browser has no microphone API: an in-app browser,
 * or a page not served over HTTPS), `denied` (access blocked), `busy` (another
 * app holds the microphone), `no-device` (no microphone), `audio` (the audio
 * graph could not be built), `other`.
 */
export type SoundAdapterErrorReason = 'no-api' | 'denied' | 'busy' | 'no-device' | 'audio' | 'other';

export interface SoundAdapterError {
  readonly kind: SoundAdapterErrorKind;
  readonly reason?: SoundAdapterErrorReason;
  /** The browser's error name (e.g. NotAllowedError), for the therapist's report. */
  readonly name?: string;
}

/** Sorts a getUserMedia error by what the user can do about it. */
export function classifyMicrophoneError(error: unknown): SoundAdapterError {
  const raw = (error as { name?: unknown } | null)?.name;
  const name = typeof raw === 'string' && raw !== '' ? raw : undefined;
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
    return { kind: 'permission-denied', reason: 'denied', name };
  }
  if (name === 'NotReadableError' || name === 'TrackStartError' || name === 'AbortError') {
    return { kind: 'unavailable', reason: 'busy', name };
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError' || name === 'OverconstrainedError') {
    return { kind: 'unavailable', reason: 'no-device', name };
  }
  return { kind: 'unavailable', reason: 'other', ...(name === undefined ? {} : { name }) };
}

export type CalibrationPhase = 'silence' | 'sound';

export interface CalibrationProgress {
  readonly phase: CalibrationPhase;
  /** Current Sound_Level, 0..1. */
  readonly level: number;
}

export type CalibrationProgressCallback = (progress: CalibrationProgress) => void;

/**
 * The microphone constraints the adapter requests: echo cancellation on, so the app's
 * own music and chimes mostly cancel out of the microphone and the child can speak while
 * they play; noise suppression and auto gain off, so a quiet voice is not swallowed and
 * the level stays honest.
 */
export interface SoundAudioConstraints {
  readonly echoCancellation: true;
  readonly noiseSuppression: false;
  readonly autoGainControl: false;
}

export interface MediaTrackLike {
  stop(): void;
  /** The track's settings; the sample rate helps build a matching audio graph. */
  getSettings?(): { sampleRate?: number };
}

export interface MediaStreamLike {
  getTracks(): MediaTrackLike[];
}

export interface MediaSource {
  getUserMedia(constraints: { audio: SoundAudioConstraints | true }): Promise<MediaStreamLike>;
}

export interface AnalyserLike {
  fftSize: number;
  getFloatTimeDomainData(array: Float32Array<ArrayBuffer>): void;
}

export interface AudioContextLike {
  /** Samples per second of the microphone audio (48000 when missing). */
  readonly sampleRate?: number;
  createMediaStreamSource(stream: MediaStreamLike): { connect(destination: AnalyserLike): unknown };
  createAnalyser(): AnalyserLike;
  resume?(): Promise<void>;
  close(): Promise<void>;
}

export type MediaFactory = () => MediaSource | undefined;
export type AudioContextFactory = (options?: { sampleRate?: number }) => AudioContextLike | undefined;

export interface SoundScheduler {
  setInterval(callback: () => void, ms: number): unknown;
  clearInterval(handle: unknown): void;
}

export interface SoundAdapterOptions {
  /** Defaults to `navigator.mediaDevices`, resolved in `start()`. */
  mediaFactory?: MediaFactory;
  /** Defaults to `new AudioContext()`, resolved in `start()`. */
  audioContextFactory?: AudioContextFactory;
  /** Monotonic time in ms. Defaults to `performance.now()`. */
  now?: () => number;
  /** Defaults to global `setInterval` / `clearInterval`. */
  scheduler?: SoundScheduler;
  /** Called when microphone access fails. */
  onError?: (error: SoundAdapterError) => void;
  /** Called with every level read, for display. */
  onLevel?: (level: number, timestamp: number) => void;
  /** Gate used before the first successful calibration. */
  initialGate?: GateSettings;
  /**
   * Weighs every frame's level before the gate, 0..1 (for example `createBlowFilter()`
   * of the unused blow detector: only blowing would get through). No filter: every frame counts.
   */
  frameFilter?: (frame: Float32Array<ArrayBuffer>, sampleRate: number, timestamp: number) => number;
  /** The release hangover in ms (default SOUND_RELEASE_MS; 0: off as soon as the level drops). */
  releaseMs?: number;
}

/** RMS of one frame of samples, 0..1 for normalized audio. */
export function computeRms(frame: ArrayLike<number>): number {
  const n = frame.length;
  if (n === 0) {
    return 0;
  }
  let sumOfSquares = 0;
  for (let i = 0; i < n; i += 1) {
    const v = frame[i] ?? 0;
    sumOfSquares += v * v;
  }
  return Math.min(1, Math.sqrt(sumOfSquares / n));
}

const AUDIO_CONSTRAINTS: SoundAudioConstraints = {
  echoCancellation: true,
  noiseSuppression: false,
  autoGainControl: false,
};

function defaultMediaFactory(): MediaSource | undefined {
  const nav = (globalThis as { navigator?: { mediaDevices?: MediaSource } }).navigator;
  return nav?.mediaDevices;
}

function defaultAudioContextFactory(options?: { sampleRate?: number }): AudioContextLike | undefined {
  const g = globalThis as unknown as {
    AudioContext?: new (options?: { sampleRate?: number }) => AudioContextLike;
    webkitAudioContext?: new (options?: { sampleRate?: number }) => AudioContextLike;
  };
  const Ctor = g.AudioContext ?? g.webkitAudioContext;
  if (Ctor === undefined) return undefined;
  return options?.sampleRate === undefined ? new Ctor() : new Ctor(options);
}

function defaultNow(): number {
  return (globalThis as { performance: { now(): number } }).performance.now();
}

const defaultScheduler: SoundScheduler = {
  setInterval: (callback, ms) => globalThis.setInterval(callback, ms),
  clearInterval: (handle) => globalThis.clearInterval(handle as ReturnType<typeof setInterval>),
};

interface CalibrationRun {
  phase: CalibrationPhase;
  phaseStart: number;
  silence: number[];
  sound: number[];
  onProgress: CalibrationProgressCallback | undefined;
  resolve: (result: CalibrationResult) => void;
}

export class SoundAdapter implements Adapter {
  private readonly mediaFactory: MediaFactory;
  private readonly audioContextFactory: AudioContextFactory;
  private readonly now: () => number;
  private readonly scheduler: SoundScheduler;
  private readonly onError: ((error: SoundAdapterError) => void) | undefined;
  private readonly onLevel: ((level: number, timestamp: number) => void) | undefined;
  private readonly frameFilter: SoundAdapterOptions['frameFilter'];
  private readonly releaseMs: number;

  private gateSettings: GateSettings;
  /** When the app plays its own sound (plus a margin): the gate is raised then (`duck`). */
  private duckWindows: readonly DuckWindow[] = [];
  private sensitivity = 0.5;
  private calibratedLevels: { silence: number; sound: number } | null = null;

  private generation = 0;
  private running = false;
  private on = false;
  /** When the level fell below the off threshold while on (the release hangover), else null. */
  private belowSince: number | null = null;
  private onChange: RawSignalCallback | null = null;
  private stream: MediaStreamLike | null = null;
  private context: AudioContextLike | null = null;
  private timer: unknown = null;
  private frame: Float32Array<ArrayBuffer> | null = null;
  private analyser: AnalyserLike | null = null;
  private calibration: CalibrationRun | null = null;

  constructor(options: SoundAdapterOptions = {}) {
    this.mediaFactory = options.mediaFactory ?? defaultMediaFactory;
    this.audioContextFactory = options.audioContextFactory ?? defaultAudioContextFactory;
    this.now = options.now ?? defaultNow;
    this.scheduler = options.scheduler ?? defaultScheduler;
    this.onError = options.onError;
    this.onLevel = options.onLevel;
    this.frameFilter = options.frameFilter;
    this.releaseMs =
      options.releaseMs !== undefined && Number.isFinite(options.releaseMs) && options.releaseMs >= 0
        ? options.releaseMs
        : SOUND_RELEASE_MS;
    this.gateSettings = options.initialGate ?? DEFAULT_GATE_SETTINGS;
  }

  /** The gate and hysteresis margin currently in use. */
  getGateSettings(): GateSettings {
    return this.gateSettings;
  }

  /**
   * Sets the gate and hysteresis margin directly. Used to restore a gate computed from
   * calibration levels the host keeps in memory when a new adapter is created.
   */
  setGateSettings(settings: GateSettings): void {
    this.gateSettings = { gate: settings.gate, hysteresisMargin: settings.hysteresisMargin };
  }

  /**
   * The app plays its own sound from `startMs` to `endMs` (on this adapter's clock,
   * `performance.now()` by default, the clock of the beep player's sound intervals). In
   * that window the gate is raised (`duckedGateSettings`): the rest of the music in the
   * microphone does not count, a child's voice clearly over it does. Overlapping windows
   * merge; the normal gate is back when the window ends.
   */
  duck(startMs: number, endMs: number): void {
    this.duckWindows = addDuckWindow(this.duckWindows, startMs, endMs, this.now());
  }

  /**
   * Requests the microphone and starts reading levels. Never rejects: failures
   * go to `onError` and the raw signal is reported off.
   */
  async start(onChange: RawSignalCallback): Promise<void> {
    this.stop();
    const generation = this.generation;
    this.onChange = onChange;

    const media = this.mediaFactory();
    if (media === undefined || typeof media.getUserMedia !== 'function') {
      this.fail({ kind: 'unavailable', reason: 'no-api' }, onChange);
      return;
    }

    let stream: MediaStreamLike;
    try {
      stream = await media.getUserMedia({ audio: AUDIO_CONSTRAINTS });
    } catch (first) {
      if (generation !== this.generation) return;
      const firstError = classifyMicrophoneError(first);
      if (firstError.reason === 'denied') {
        this.fail(firstError, onChange);
        return;
      }
      // Some phones refuse a microphone with these processing constraints: ask once more
      // for the plain microphone.
      try {
        stream = await media.getUserMedia({ audio: true });
      } catch (second) {
        if (generation === this.generation) this.fail(classifyMicrophoneError(second), onChange);
        return;
      }
    }

    if (generation !== this.generation) {
      stopTracks(stream);
      return;
    }

    // The audio graph. Some browsers (Firefox with a headset) refuse a microphone whose
    // sample rate differs from the context's: then try once more at the track's rate.
    const trackRate = stream.getTracks()[0]?.getSettings?.().sampleRate;
    const attempts: Array<{ sampleRate?: number } | undefined> =
      trackRate !== undefined && Number.isFinite(trackRate) && trackRate > 0 ? [undefined, { sampleRate: trackRate }] : [undefined];
    let built = false;
    let context: AudioContextLike | undefined;
    for (const options of attempts) {
      try {
        context = this.audioContextFactory(options);
        if (context === undefined) break;
        const analyser = context.createAnalyser();
        analyser.fftSize = 1024;
        context.createMediaStreamSource(stream).connect(analyser);
        this.stream = stream;
        this.context = context;
        this.analyser = analyser;
        this.frame = new Float32Array(new ArrayBuffer(analyser.fftSize * 4));
        built = true;
        break;
      } catch {
        if (context !== undefined) void context.close().catch(() => undefined);
        context = undefined;
      }
    }
    if (!built || context === undefined) {
      stopTracks(stream);
      this.stream = null;
      this.context = null;
      this.analyser = null;
      this.fail({ kind: 'unavailable', reason: 'audio' }, onChange);
      return;
    }

    if (context.resume !== undefined) {
      void context.resume().catch(() => undefined);
    }
    this.running = true;
    this.timer = this.scheduler.setInterval(() => this.readFrame(), SAMPLE_INTERVAL_MS);
  }

  /** Stops every track, closes the audio context and reports the signal off. */
  stop(): void {
    this.generation += 1;
    if (this.timer !== null) {
      this.scheduler.clearInterval(this.timer);
      this.timer = null;
    }
    if (this.stream !== null) {
      stopTracks(this.stream);
      this.stream = null;
    }
    if (this.context !== null) {
      void this.context.close().catch(() => undefined);
      this.context = null;
    }
    this.analyser = null;
    this.frame = null;
    this.running = false;
    this.finishCalibrationRun({ ok: false, reason: 'insufficient-samples' });
    this.on = false;
    this.belowSince = null;
    this.onChange = null;
  }

  /**
   * Measures 2000 ms of silence, then 3000 ms of sound, and sets the gate.
   * On failure the previous gate is kept. Needs a started adapter.
   */
  calibrate(onProgress?: CalibrationProgressCallback): Promise<CalibrationResult> {
    if (!this.running) {
      return Promise.resolve({ ok: false, reason: 'insufficient-samples' });
    }
    this.finishCalibrationRun({ ok: false, reason: 'insufficient-samples' });
    return new Promise<CalibrationResult>((resolve) => {
      this.calibration = {
        phase: 'silence',
        phaseStart: this.now(),
        silence: [],
        sound: [],
        onProgress,
        resolve,
      };
    });
  }

  /** Cancels a running calibration. The previous gate is kept and the promise resolves as a failure. */
  cancelCalibration(): void {
    this.finishCalibrationRun({ ok: false, reason: 'insufficient-samples' });
  }

  /** Sets sensitivity 0..1 (0 = gate at silence level, 1 = at sound level). */
  setSensitivity(sensitivity: number): void {
    this.sensitivity = Number.isNaN(sensitivity) ? 0 : Math.min(1, Math.max(0, sensitivity));
    this.applyCalibratedGate();
  }

  private applyCalibratedGate(): void {
    if (this.calibratedLevels === null) {
      return;
    }
    const { silence, sound } = this.calibratedLevels;
    const gate = applySensitivity(silence, sound, this.sensitivity);
    this.gateSettings = { gate, hysteresisMargin: computeHysteresisMargin(silence, gate) };
  }

  private fail(error: SoundAdapterError, onChange: RawSignalCallback): void {
    this.on = false;
    this.belowSince = null;
    onChange(this.now(), false);
    this.onError?.(error);
  }

  private readFrame(): void {
    if (this.analyser === null || this.frame === null) {
      return;
    }
    this.analyser.getFloatTimeDomainData(this.frame);
    const timestamp = this.now();
    let level = computeRms(this.frame);
    if (this.frameFilter !== undefined) {
      const weight = this.frameFilter(this.frame, this.context?.sampleRate ?? 48000, timestamp);
      level *= Number.isFinite(weight) ? Math.min(1, Math.max(0, weight)) : 0;
    }
    this.handleLevel(level, timestamp);
  }

  /** Converts one level to a raw on/off change (on at once; off after SOUND_RELEASE_MS below the gate). */
  private handleLevel(level: number, timestamp: number): void {
    this.onLevel?.(level, timestamp);
    this.advanceCalibration(level, timestamp);
    const next = applyHysteresis(this.on, level, gateSettingsAt(this.gateSettings, this.duckWindows, timestamp));
    if (next) {
      this.belowSince = null;
      if (!this.on) {
        this.on = true;
        this.onChange?.(timestamp, true);
      }
      return;
    }
    if (!this.on) return;
    if (this.belowSince === null) this.belowSince = timestamp;
    if (timestamp - this.belowSince >= this.releaseMs) {
      this.on = false;
      this.belowSince = null;
      this.onChange?.(timestamp, false);
    }
  }

  private advanceCalibration(level: number, timestamp: number): void {
    const run = this.calibration;
    if (run === null) {
      return;
    }
    if (run.phase === 'silence') {
      run.silence.push(level);
    } else {
      run.sound.push(level);
    }
    run.onProgress?.({ phase: run.phase, level });

    const duration = run.phase === 'silence' ? CALIBRATION_SILENCE_MS : CALIBRATION_SOUND_MS;
    if (timestamp - run.phaseStart < duration) {
      return;
    }
    if (run.phase === 'silence') {
      run.phase = 'sound';
      run.phaseStart = timestamp;
      return;
    }
    const result = finishCalibration(run.silence, run.sound);
    if (result.ok) {
      this.calibratedLevels = { silence: result.silenceLevel, sound: result.soundLevel };
      this.applyCalibratedGate();
    }
    this.finishCalibrationRun(result);
  }

  private finishCalibrationRun(result: CalibrationResult): void {
    const run = this.calibration;
    this.calibration = null;
    run?.resolve(result);
  }
}

function stopTracks(stream: MediaStreamLike): void {
  for (const track of stream.getTracks()) {
    track.stop();
  }
}

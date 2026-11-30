import type { Adapter, RawSignalCallback } from './adapter';
import {
  applySensitivity,
  computeHysteresisMargin,
  finishCalibration,
  type CalibrationResult,
} from './calibration';
import { applyHysteresis, type GateSettings } from './level-gate';

/** Silence phase length of calibration. */
export const CALIBRATION_SILENCE_MS = 2000;
/** Sound phase length of calibration. */
export const CALIBRATION_SOUND_MS = 3000;
/** Time between level reads. 20 ms is 50 Hz, above the 30 Hz minimum. */
export const SAMPLE_INTERVAL_MS = 20;

/** Gate used until a calibration succeeds. */
export const DEFAULT_GATE_SETTINGS: GateSettings = { gate: 0.2, hysteresisMargin: 0.05 };

export type SoundAdapterErrorKind = 'permission-denied' | 'unavailable';

export interface SoundAdapterError {
  readonly kind: SoundAdapterErrorKind;
}

export type CalibrationPhase = 'silence' | 'sound';

export interface CalibrationProgress {
  readonly phase: CalibrationPhase;
  /** Current Sound_Level, 0..1. */
  readonly level: number;
}

export type CalibrationProgressCallback = (progress: CalibrationProgress) => void;

/** The microphone constraints the adapter requests. */
export interface SoundAudioConstraints {
  readonly echoCancellation: false;
  readonly noiseSuppression: false;
  readonly autoGainControl: false;
}

export interface MediaTrackLike {
  stop(): void;
}

export interface MediaStreamLike {
  getTracks(): MediaTrackLike[];
}

export interface MediaSource {
  getUserMedia(constraints: { audio: SoundAudioConstraints }): Promise<MediaStreamLike>;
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
export type AudioContextFactory = () => AudioContextLike | undefined;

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
   * Weighs every frame's level before the gate, 0..1 (the "blow" source passes
   * `createBlowFilter()`: only blowing gets through). No filter: every frame counts.
   */
  frameFilter?: (frame: Float32Array<ArrayBuffer>, sampleRate: number, timestamp: number) => number;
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
  echoCancellation: false,
  noiseSuppression: false,
  autoGainControl: false,
};

function defaultMediaFactory(): MediaSource | undefined {
  const nav = (globalThis as { navigator?: { mediaDevices?: MediaSource } }).navigator;
  return nav?.mediaDevices;
}

function defaultAudioContextFactory(): AudioContextLike | undefined {
  const g = globalThis as unknown as {
    AudioContext?: new () => AudioContextLike;
    webkitAudioContext?: new () => AudioContextLike;
  };
  const Ctor = g.AudioContext ?? g.webkitAudioContext;
  return Ctor === undefined ? undefined : new Ctor();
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

  private gateSettings: GateSettings;
  private sensitivity = 0.5;
  private calibratedLevels: { silence: number; sound: number } | null = null;

  private generation = 0;
  private running = false;
  private on = false;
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
   * Requests the microphone and starts reading levels. Never rejects: failures
   * go to `onError` and the raw signal is reported off.
   */
  async start(onChange: RawSignalCallback): Promise<void> {
    this.stop();
    const generation = this.generation;
    this.onChange = onChange;

    const media = this.mediaFactory();
    if (media === undefined) {
      this.fail('unavailable', onChange);
      return;
    }

    let stream: MediaStreamLike;
    try {
      stream = await media.getUserMedia({ audio: AUDIO_CONSTRAINTS });
    } catch (error) {
      if (generation === this.generation) {
        this.fail(isPermissionError(error) ? 'permission-denied' : 'unavailable', onChange);
      }
      return;
    }

    if (generation !== this.generation) {
      stopTracks(stream);
      return;
    }

    let context: AudioContextLike | undefined;
    try {
      context = this.audioContextFactory();
      if (context === undefined) {
        stopTracks(stream);
        this.fail('unavailable', onChange);
        return;
      }
      const analyser = context.createAnalyser();
      analyser.fftSize = 1024;
      context.createMediaStreamSource(stream).connect(analyser);
      this.stream = stream;
      this.context = context;
      this.analyser = analyser;
      this.frame = new Float32Array(new ArrayBuffer(analyser.fftSize * 4));
    } catch {
      stopTracks(stream);
      if (context !== undefined) {
        void context.close().catch(() => undefined);
      }
      this.stream = null;
      this.context = null;
      this.analyser = null;
      this.fail('unavailable', onChange);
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

  private fail(kind: SoundAdapterErrorKind, onChange: RawSignalCallback): void {
    this.on = false;
    onChange(this.now(), false);
    this.onError?.({ kind });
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

  /** Converts one level to a raw on/off change. */
  private handleLevel(level: number, timestamp: number): void {
    this.onLevel?.(level, timestamp);
    this.advanceCalibration(level, timestamp);
    const next = applyHysteresis(this.on, level, this.gateSettings);
    if (next !== this.on) {
      this.on = next;
      this.onChange?.(timestamp, next);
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

function isPermissionError(error: unknown): boolean {
  const name = (error as { name?: unknown } | null)?.name;
  return name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError';
}

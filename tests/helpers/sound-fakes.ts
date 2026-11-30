import {
  SAMPLE_INTERVAL_MS,
  SoundAdapter,
  type AnalyserLike,
  type AudioContextLike,
  type MediaStreamLike,
  type SoundAdapterError,
  type SoundAdapterOptions,
  type SoundAudioConstraints,
  type SoundScheduler,
} from '../../skeleton/src/adapters/sound-adapter';

/** Manual clock + interval scheduler. `tick()` advances time by one interval and runs the callback. */
export class FakeClock implements SoundScheduler {
  time = 0;
  intervalMs = 0;
  private callback: (() => void) | null = null;
  cleared = 0;

  readonly now = (): number => this.time;

  setInterval(callback: () => void, ms: number): unknown {
    this.callback = callback;
    this.intervalMs = ms;
    return 1;
  }

  clearInterval(): void {
    this.callback = null;
    this.cleared += 1;
  }

  get active(): boolean {
    return this.callback !== null;
  }

  tick(): void {
    this.time += this.intervalMs || SAMPLE_INTERVAL_MS;
    this.callback?.();
  }
}

export class FakeMic {
  constraints: { audio: SoundAudioConstraints | true } | null = null;
  /** Every getUserMedia request, in order. */
  readonly requests: Array<{ audio: SoundAudioConstraints | true }> = [];
  /** Failures for the first requests only (then the microphone opens), e.g. a phone that refuses the processing constraints. */
  failFirst: Array<{ name: string }> = [];
  tracksStopped = 0;
  contextClosed = 0;
  /** Level the analyser reports on the next read. A function is evaluated per read. */
  level: number | (() => number) = 0;
  /** A whole frame of samples to report instead of a flat level (for spectral filters). */
  frame: Float32Array | null = null;

  readonly stream: MediaStreamLike = {
    getTracks: () => [{ stop: () => { this.tracksStopped += 1; } }],
  };

  readonly analyser: AnalyserLike = {
    fftSize: 0,
    getFloatTimeDomainData: (array) => {
      if (this.frame !== null) {
        array.fill(0);
        array.set(this.frame.subarray(0, Math.min(array.length, this.frame.length)));
        return;
      }
      array.fill(typeof this.level === 'function' ? this.level() : this.level);
    },
  };

  readonly context: AudioContextLike = {
    createAnalyser: () => this.analyser,
    createMediaStreamSource: () => ({ connect: () => undefined }),
    close: () => {
      this.contextClosed += 1;
      return Promise.resolve();
    },
  };

  /** Builds adapter options wired to this fake mic and the given clock. */
  options(
    clock: FakeClock,
    extra: Partial<SoundAdapterOptions> = {},
    failure?: { name: string } | 'no-media',
  ): SoundAdapterOptions {
    return {
      mediaFactory: () =>
        failure === 'no-media'
          ? undefined
          : {
              getUserMedia: (constraints) => {
                this.constraints = constraints;
                this.requests.push(constraints);
                const early = this.failFirst.shift();
                if (early !== undefined) return Promise.reject(early);
                return failure === undefined
                  ? Promise.resolve(this.stream)
                  : Promise.reject(failure);
              },
            },
      audioContextFactory: () => this.context,
      now: clock.now,
      scheduler: clock,
      ...extra,
    };
  }
}

export interface Started {
  adapter: SoundAdapter;
  clock: FakeClock;
  mic: FakeMic;
  raw: Array<{ timestamp: number; on: boolean }>;
  errors: SoundAdapterError[];
}

export async function startSoundAdapter(extra: Partial<SoundAdapterOptions> = {}): Promise<Started> {
  const clock = new FakeClock();
  const mic = new FakeMic();
  const errors: SoundAdapterError[] = [];
  const raw: Array<{ timestamp: number; on: boolean }> = [];
  const adapter = new SoundAdapter(mic.options(clock, { onError: (e) => errors.push(e), ...extra }));
  await adapter.start((timestamp, on) => raw.push({ timestamp, on }));
  return { adapter, clock, mic, raw, errors };
}

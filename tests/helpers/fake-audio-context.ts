/**
 * A small fake Web Audio context for the beep player tests. It records every
 * node and every AudioParam call so tests can check scheduling without a
 * browser. No Phaser, no DOM.
 */
import { createBeepPlayer, type BeepPlayer, type SoundInterval } from '../../skeleton/src/console/beep';

export type ParamCall =
  | { readonly kind: 'value'; readonly value: number }
  | { readonly kind: 'setValueAtTime'; readonly value: number; readonly time: number }
  | { readonly kind: 'linearRampToValueAtTime'; readonly value: number; readonly time: number }
  | { readonly kind: 'exponentialRampToValueAtTime'; readonly value: number; readonly time: number };

export class FakeParam {
  readonly calls: ParamCall[] = [];
  private current = 0;

  get value(): number {
    return this.current;
  }
  set value(value: number) {
    this.current = value;
    this.calls.push({ kind: 'value', value });
  }
  setValueAtTime(value: number, time: number): this {
    this.calls.push({ kind: 'setValueAtTime', value, time });
    return this;
  }
  linearRampToValueAtTime(value: number, time: number): this {
    this.calls.push({ kind: 'linearRampToValueAtTime', value, time });
    return this;
  }
  exponentialRampToValueAtTime(value: number, time: number): this {
    // Real Web Audio throws for a non-positive target.
    if (!(value > 0)) throw new RangeError('exponential ramp target must be positive');
    this.calls.push({ kind: 'exponentialRampToValueAtTime', value, time });
    return this;
  }
  /** The highest value this param is set or ramped to. */
  peak(): number {
    return this.calls.reduce((max, c) => Math.max(max, c.value), 0);
  }
}

class FakeNode {
  readonly connections: unknown[] = [];
  disconnected = false;
  connect(node: unknown): unknown {
    this.connections.push(node);
    return node;
  }
  disconnect(): void {
    this.disconnected = true;
  }
}

export class FakeOscillator extends FakeNode {
  type: OscillatorType = 'sine';
  readonly frequency = new FakeParam();
  onended: (() => void) | null = null;
  startAt: number | undefined;
  stopAt: number | undefined;
  start(time = 0): void {
    this.startAt = time;
  }
  stop(time = 0): void {
    this.stopAt = time;
  }
}

export class FakeGain extends FakeNode {
  readonly gain = new FakeParam();
}

export class FakeCompressor extends FakeNode {
  readonly threshold = new FakeParam();
  readonly knee = new FakeParam();
  readonly ratio = new FakeParam();
  readonly attack = new FakeParam();
  readonly release = new FakeParam();
}

export class FakeAudioContext {
  currentTime: number;
  state: AudioContextState = 'running';
  readonly destination = { kind: 'destination' };
  readonly oscillators: FakeOscillator[] = [];
  readonly gains: FakeGain[] = [];
  readonly compressors: FakeCompressor[] = [];

  constructor(currentTime = 0) {
    this.currentTime = currentTime;
  }
  createOscillator(): FakeOscillator {
    const osc = new FakeOscillator();
    this.oscillators.push(osc);
    return osc;
  }
  createGain(): FakeGain {
    const gain = new FakeGain();
    this.gains.push(gain);
    return gain;
  }
  createDynamicsCompressor(): FakeCompressor {
    const comp = new FakeCompressor();
    this.compressors.push(comp);
    return comp;
  }
  resume(): Promise<void> {
    this.state = 'running';
    return Promise.resolve();
  }
}

export interface FakeBeepRig {
  readonly player: BeepPlayer;
  readonly audio: FakeAudioContext;
  readonly intervals: SoundInterval[];
  /** How many times the player asked for a new AudioContext. */
  contextsCreated(): number;
}

/** A beep player wired to one fake context, a fixed `now` clock and an interval log. */
export function createFakeBeepRig(
  volume = 1,
  options: { currentTime?: number; nowMs?: number } = {},
): FakeBeepRig {
  const audio = new FakeAudioContext(options.currentTime ?? 0);
  let created = 0;
  const player = createBeepPlayer(volume, {
    createContext: () => {
      created += 1;
      return audio as unknown as AudioContext;
    },
    now: () => options.nowMs ?? 0,
  });
  const intervals: SoundInterval[] = [];
  player.onSound((interval) => intervals.push(interval));
  return { player, audio, intervals, contextsCreated: () => created };
}

/**
 * Synthesized sound helper. Web Audio only, no audio files.
 * Every tone goes through one DynamicsCompressor used as an output limiter.
 * Nothing touches DOM globals at module load; the AudioContext is created lazily.
 */

/** A sound interval in milliseconds on the `now` clock (performance.now by default). */
export interface SoundInterval {
  startMs: number;
  durationMs: number;
}

export type SoundIntervalListener = (interval: SoundInterval) => void;

export interface BeepOptions {
  /** Frequency in Hz. Default 660. */
  frequency?: number;
  /**
   * Glide target in Hz. When set, the pitch glides from `frequency` to this
   * value over the whole beep (an exponential ramp). Ignored unless both
   * frequencies are finite and above 0.
   */
  endFrequency?: number;
  /** Duration in ms. Default 80. */
  durationMs?: number;
  /** Oscillator shape. Default 'triangle' (soft; no square or saw edges). */
  type?: OscillatorType;
  /** Loudness of this beep relative to a full beep, 0..1. Default 1. */
  gain?: number;
}

/** One note of a phrase. Times are in ms from the start of the phrase. */
export interface PhraseNote {
  /** Frequency in Hz. Notes with a non-finite or non-positive frequency are skipped. */
  readonly frequency: number;
  /** Start in ms after the phrase starts. Negative values count as 0. */
  readonly startMs: number;
  /** Duration in ms, clamped to 10-5000. */
  readonly durationMs: number;
  /** Oscillator shape of the note. Default 'triangle'. */
  readonly type?: OscillatorType;
}

export interface BeepPlayer {
  beep(options?: BeepOptions): void;
  /**
   * Schedules a phrase of soft music-box notes on the audio clock and reports
   * ONE sound interval from the first note's start to the last note's end.
   * Plays and reports nothing at volume 0.
   */
  playPhrase(notes: readonly PhraseNote[]): void;
  setVolume(volume: number): void;
  getVolume(): number;
  /** Register a listener for every sound interval. Returns an unsubscribe function. */
  onSound(listener: SoundIntervalListener): () => void;
}

export interface BeepPlayerDeps {
  /** Creates the audio context. Called lazily on the first sound. */
  createContext?: () => AudioContext | null;
  /** Clock in ms for reported intervals. */
  now?: () => number;
}

const DEFAULT_FREQUENCY = 660;
const DEFAULT_DURATION_MS = 80;
const MIN_DURATION_MS = 10;
const MAX_DURATION_MS = 5000;
/**
 * Peak gain of one voice at volume 100. Kept low on purpose: children with
 * sensory sensitivities play these games, so every sound is soft, round and
 * well under the limiter (which then only guards against stacked notes); and
 * a soft sound leaves room for a child's voice when the voice is the signal.
 */
export const PEAK_GAIN = 0.065;
const ATTACK_S = 0.005;
const RELEASE_S = 0.02;

/** Music-box voice: a plucked fundamental plus a quiet octave partial. Shares sum to 1. */
const FUNDAMENTAL_SHARE = 0.8;
const PARTIAL_SHARE = 0.2;
/** The octave partial fades out sooner than the fundamental, like a struck tine. */
const PARTIAL_LENGTH = 0.6;
const PLUCK_ATTACK_S = 0.004;
/** Level the pluck decays to (relative to its peak) before the final release. */
const DECAY_FLOOR = 0.1;
const DEFAULT_NOTE_TYPE: OscillatorType = 'triangle';

/**
 * An original music-box phrase for the end of a game (the Ghost Hop finale).
 * Eight notes in C major, 2,320 ms in total, triangle tones, ending on the
 * tonic with a longer note. Our own tune, not an arrangement of a known one.
 */
export const FINALE_JINGLE: readonly PhraseNote[] = Object.freeze([
  { frequency: 659.26, startMs: 0, durationMs: 220, type: 'triangle' }, // E5
  { frequency: 783.99, startMs: 220, durationMs: 220, type: 'triangle' }, // G5
  { frequency: 1046.5, startMs: 440, durationMs: 320, type: 'triangle' }, // C6
  { frequency: 880, startMs: 760, durationMs: 220, type: 'triangle' }, // A5
  { frequency: 1174.66, startMs: 980, durationMs: 220, type: 'triangle' }, // D6
  { frequency: 987.77, startMs: 1200, durationMs: 320, type: 'triangle' }, // B5
  { frequency: 783.99, startMs: 1520, durationMs: 200, type: 'triangle' }, // G5
  { frequency: 1046.5, startMs: 1720, durationMs: 600, type: 'triangle' }, // C6
] as const satisfies readonly PhraseNote[]);

export function clampVolume(volume: number): number {
  if (!Number.isFinite(volume)) return 0;
  return Math.min(1, Math.max(0, volume));
}

function clampDurationMs(durationMs: number | undefined): number {
  const d = durationMs ?? DEFAULT_DURATION_MS;
  if (Number.isNaN(d)) return DEFAULT_DURATION_MS;
  return Math.min(MAX_DURATION_MS, Math.max(MIN_DURATION_MS, d));
}

function isPositiveFinite(value: number | undefined): value is number {
  return value !== undefined && Number.isFinite(value) && value > 0;
}

interface PlayableNote {
  frequency: number;
  startMs: number;
  durationMs: number;
  type: OscillatorType;
}

function playableNotes(notes: readonly PhraseNote[]): PlayableNote[] {
  const out: PlayableNote[] = [];
  for (const note of notes) {
    if (!isPositiveFinite(note.frequency) || !Number.isFinite(note.startMs)) continue;
    out.push({
      frequency: note.frequency,
      startMs: Math.max(0, note.startMs),
      durationMs: clampDurationMs(note.durationMs),
      type: note.type ?? DEFAULT_NOTE_TYPE,
    });
  }
  return out;
}

function defaultCreateContext(): AudioContext | null {
  const g = globalThis as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  const Ctor = g.AudioContext ?? g.webkitAudioContext;
  return Ctor ? new Ctor() : null;
}

function defaultNow(): number {
  const p = (globalThis as { performance?: { now(): number } }).performance;
  return p ? p.now() : Date.now();
}

/** Starts an oscillator into `out` and frees both nodes when it ends. */
function startVoice(osc: OscillatorNode, gain: GainNode, out: AudioNode, at: number, stopAt: number): void {
  osc.connect(gain);
  gain.connect(out);
  osc.onended = () => {
    osc.disconnect();
    gain.disconnect();
  };
  osc.start(at);
  osc.stop(stopAt);
}

/** One plucked music-box voice: quick attack, exponential decay, short release. */
function pluck(
  audio: AudioContext,
  out: AudioNode,
  type: OscillatorType,
  frequency: number,
  at: number,
  durationS: number,
  peak: number,
): void {
  const osc = audio.createOscillator();
  osc.type = type;
  osc.frequency.value = frequency;
  const gain = audio.createGain();
  const attackEnd = at + Math.min(PLUCK_ATTACK_S, durationS / 2);
  const decayEnd = Math.max(attackEnd, at + durationS - RELEASE_S);
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(peak, attackEnd);
  if (decayEnd > attackEnd) gain.gain.exponentialRampToValueAtTime(peak * DECAY_FLOOR, decayEnd);
  gain.gain.linearRampToValueAtTime(0, at + durationS);
  startVoice(osc, gain, out, at, at + durationS + 0.01);
}

export function createBeepPlayer(
  initialVolume = 1,
  deps: BeepPlayerDeps = {},
): BeepPlayer {
  const createContext = deps.createContext ?? defaultCreateContext;
  const now = deps.now ?? defaultNow;
  const listeners = new Set<SoundIntervalListener>();
  let volume = clampVolume(initialVolume);
  let ctx: AudioContext | null = null;
  let limiter: DynamicsCompressorNode | null = null;
  let failed = false;

  function ensure(): AudioContext | null {
    if (ctx) return ctx;
    if (failed) return null;
    try {
      const created = createContext();
      if (!created) {
        failed = true;
        return null;
      }
      const comp = created.createDynamicsCompressor();
      comp.threshold.value = -12;
      comp.knee.value = 0;
      comp.ratio.value = 20;
      comp.attack.value = 0.001;
      comp.release.value = 0.1;
      comp.connect(created.destination);
      ctx = created;
      limiter = comp;
      return ctx;
    } catch {
      failed = true;
      return null;
    }
  }

  function wake(audio: AudioContext): void {
    if (audio.state === 'suspended') {
      void audio.resume().catch(() => undefined);
    }
  }

  function report(interval: SoundInterval): void {
    for (const listener of [...listeners]) listener(interval);
  }

  function beep(options: BeepOptions = {}): void {
    if (volume <= 0) return;
    const audio = ensure();
    if (!audio || !limiter) return;
    wake(audio);
    const frequency = options.frequency ?? DEFAULT_FREQUENCY;
    const durationMs = clampDurationMs(options.durationMs);
    const durationS = durationMs / 1000;
    const t0 = audio.currentTime;
    const relative = Number.isFinite(options.gain) ? Math.min(1, Math.max(0, options.gain as number)) : 1;
    const peak = PEAK_GAIN * volume * relative;
    if (peak <= 0) return;

    const osc = audio.createOscillator();
    osc.type = options.type ?? 'triangle';
    if (isPositiveFinite(frequency) && isPositiveFinite(options.endFrequency)) {
      osc.frequency.setValueAtTime(frequency, t0);
      osc.frequency.exponentialRampToValueAtTime(options.endFrequency, t0 + durationS);
    } else {
      osc.frequency.value = frequency;
    }
    const gain = audio.createGain();
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(peak, t0 + Math.min(ATTACK_S, durationS / 2));
    gain.gain.setValueAtTime(peak, t0 + Math.max(0, durationS - RELEASE_S));
    gain.gain.linearRampToValueAtTime(0, t0 + durationS);
    startVoice(osc, gain, limiter, t0, t0 + durationS + 0.01);

    report({ startMs: now(), durationMs });
  }

  function playPhrase(notes: readonly PhraseNote[]): void {
    if (volume <= 0) return;
    const playable = playableNotes(notes);
    if (playable.length === 0) return;
    const audio = ensure();
    if (!audio || !limiter) return;
    wake(audio);
    const t0 = audio.currentTime;
    const peak = PEAK_GAIN * volume;
    let firstMs = Infinity;
    let lastMs = -Infinity;
    for (const note of playable) {
      const at = t0 + note.startMs / 1000;
      const durationS = note.durationMs / 1000;
      pluck(audio, limiter, note.type, note.frequency, at, durationS, peak * FUNDAMENTAL_SHARE);
      pluck(audio, limiter, 'sine', note.frequency * 2, at, durationS * PARTIAL_LENGTH, peak * PARTIAL_SHARE);
      firstMs = Math.min(firstMs, note.startMs);
      lastMs = Math.max(lastMs, note.startMs + note.durationMs);
    }
    report({ startMs: now() + firstMs, durationMs: lastMs - firstMs });
  }

  return {
    beep,
    playPhrase,
    setVolume(v: number): void {
      volume = clampVolume(v);
    },
    getVolume(): number {
      return volume;
    },
    onSound(listener: SoundIntervalListener): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

let sharedPlayer: BeepPlayer | null = null;

/**
 * The one beep player of the page. The console listens to its `onSound` to
 * raise the voice gate while the app plays its own sound (Requirement 15.9),
 * so Game_Scenes should play their sounds through it. Created on first use.
 */
export function getSharedBeepPlayer(): BeepPlayer {
  sharedPlayer ??= createBeepPlayer(1);
  return sharedPlayer;
}

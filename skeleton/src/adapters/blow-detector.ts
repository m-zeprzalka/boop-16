/**
 * Blow detector: tells blowing into the microphone from voice, humming and
 * hissing.
 *
 * Withdrawn source (2026-11-30): blowing is no longer a way to play, because a
 * child blowing hard into the microphone can get dizzy. No signal source, panel
 * choice or manifest uses this module any more; it stays as a documented,
 * tested, unused module (spec `.kiro/specs/blow-adapter/`), and the sound
 * adapter keeps its generic `frameFilter` option.
 *
 * Blowing on a microphone makes wind noise: loud, with most of its energy at
 * low frequencies, and with no pitch. So one audio frame is "blow-like" when
 *   - most of its energy is below about 500 Hz (`lowBandShare`), which leaves
 *     out "sss" and "shh" and most of an open vowel, and
 *   - it has no pitch (`periodicity` is low), which leaves out voice and humming.
 * The level gate (calibrated like the sound source) decides "loud enough", and
 * `BlowDebounce` turns the frame verdicts into a steady on/off: on after
 * BLOW_ON_MS of blow-like frames, off after BLOW_OFF_MS without them.
 *
 * Pure functions and a small state machine: no DOM, no audio graph. Passed as
 * the sound adapter's `frameFilter` (`createBlowFilter()`), it would weigh every
 * frame before the level gate.
 */

/** The upper edge of "low frequencies" in Hz. */
export const BLOW_LOW_CUTOFF_HZ = 500;
/** A blow puts at least this share of the frame's energy below the cutoff. */
export const BLOW_LOW_SHARE_MIN = 0.45;
/** A blow has no pitch: its strongest normalized autocorrelation in the voice range stays below this. */
export const BLOW_PERIODICITY_MAX = 0.5;
/** Blow-like frames this long turn the blow on: short, so a small child's soft breath counts quickly, still long enough to ignore a single noisy frame. */
export const BLOW_ON_MS = 100;
/** No blow-like frame for this long turns the blow off again. */
export const BLOW_OFF_MS = 100;
/** The voice pitch range searched for periodicity, Hz. */
const PITCH_MIN_HZ = 90;
const PITCH_MAX_HZ = 400;

function safeRate(sampleRate: number): number {
  return Number.isFinite(sampleRate) && sampleRate >= 8000 ? sampleRate : 48000;
}

/**
 * Share of the frame's energy below BLOW_LOW_CUTOFF_HZ, 0..1, from a one-pole
 * low-pass filter: (energy of the low-passed frame) / (energy of the frame).
 * 0 for a silent or empty frame.
 */
export function lowBandShare(frame: ArrayLike<number>, sampleRate: number): number {
  const n = frame.length;
  if (n === 0) return 0;
  const rate = safeRate(sampleRate);
  const a = Math.exp((-2 * Math.PI * BLOW_LOW_CUTOFF_HZ) / rate);
  let y = 0;
  let low = 0;
  let total = 0;
  for (let i = 0; i < n; i++) {
    const x = Number.isFinite(frame[i]) ? (frame[i] as number) : 0;
    y = (1 - a) * x + a * y;
    low += y * y;
    total += x * x;
  }
  if (total <= 1e-12) return 0;
  return Math.min(1, low / total);
}

/**
 * How periodic the frame is in the voice pitch range: the largest normalized
 * autocorrelation over lags of PITCH_MAX_HZ..PITCH_MIN_HZ, 0..1. Voice and
 * humming score high, wind noise low. Every second sample and lag, which is
 * plenty for these frequencies and keeps it cheap on a phone.
 */
export function periodicity(frame: ArrayLike<number>, sampleRate: number): number {
  const n = frame.length;
  const rate = safeRate(sampleRate);
  const minLag = Math.max(2, Math.floor(rate / PITCH_MAX_HZ));
  const maxLag = Math.min(Math.floor(n / 2), Math.ceil(rate / PITCH_MIN_HZ));
  if (maxLag <= minLag) return 0;
  const at = (i: number): number => (Number.isFinite(frame[i]) ? (frame[i] as number) : 0);
  let best = 0;
  for (let lag = minLag; lag <= maxLag; lag += 2) {
    let xy = 0;
    let xx = 0;
    let yy = 0;
    for (let i = 0; i + lag < n; i += 2) {
      const a = at(i);
      const b = at(i + lag);
      xy += a * b;
      xx += a * a;
      yy += b * b;
    }
    if (xx <= 1e-12 || yy <= 1e-12) continue;
    const r = xy / Math.sqrt(xx * yy);
    if (r > best) best = r;
  }
  return Math.min(1, best);
}

/** True when one frame sounds like blowing: mostly low frequencies and no pitch. */
export function isBlowFrame(frame: ArrayLike<number>, sampleRate: number): boolean {
  return lowBandShare(frame, sampleRate) >= BLOW_LOW_SHARE_MIN && periodicity(frame, sampleRate) < BLOW_PERIODICITY_MAX;
}

/**
 * Steady blow on/off from per-frame verdicts: on once the frames have been
 * blow-like for BLOW_ON_MS without a break, off once none has been for
 * BLOW_OFF_MS. Timestamps in ms; a timestamp going back counts as no time.
 */
export class BlowDebounce {
  private on = false;
  private since: number | null = null;
  private lastBlow = -Infinity;
  private last = -Infinity;

  constructor(
    private readonly onMs: number = BLOW_ON_MS,
    private readonly offMs: number = BLOW_OFF_MS,
  ) {}

  update(blowLike: boolean, timestamp: number): boolean {
    const t = Number.isFinite(timestamp) ? Math.max(timestamp, this.last === -Infinity ? timestamp : this.last) : this.last;
    this.last = t;
    if (blowLike) {
      this.lastBlow = t;
      if (this.since === null) this.since = t;
      if (!this.on && t - this.since >= this.onMs) this.on = true;
    } else if (this.on) {
      if (t - this.lastBlow >= this.offMs) {
        this.on = false;
        this.since = null;
      }
    } else {
      this.since = null;
    }
    return this.on;
  }

  reset(): void {
    this.on = false;
    this.since = null;
    this.lastBlow = -Infinity;
    this.last = -Infinity;
  }
}

/**
 * A frame filter for the sound adapter: the frame's level counts only while a
 * blow is on (1), else it is 0, so the calibrated level gate only ever sees
 * blowing.
 */
export function createBlowFilter(): (frame: ArrayLike<number>, sampleRate: number, timestamp: number) => number {
  const debounce = new BlowDebounce();
  return (frame, sampleRate, timestamp) => (debounce.update(isBlowFrame(frame, sampleRate), timestamp) ? 1 : 0);
}

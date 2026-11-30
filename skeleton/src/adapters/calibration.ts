/** Minimum distance (0..1 scale) between the sound level and the silence level. */
export const MIN_SEPARATION = 0.03;
/** Fraction of the silence-to-gate distance used as the hysteresis margin. */
export const HYSTERESIS_FRACTION = 0.3;
/** Minimum number of samples each calibration phase needs. */
export const MIN_PHASE_SAMPLES = 10;

export type CalibrationResult =
  | {
      ok: true;
      gate: number;
      hysteresisMargin: number;
      silenceLevel: number;
      soundLevel: number;
    }
  | { ok: false; reason: 'insufficient-separation' | 'insufficient-samples' };

/** Root-mean-square of the samples. Returns 0 for an empty list. */
export function summarize(samples: readonly number[]): number {
  if (samples.length === 0) {
    return 0;
  }
  let sumOfSquares = 0;
  for (const sample of samples) {
    sumOfSquares += sample * sample;
  }
  return Math.sqrt(sumOfSquares / samples.length);
}

/** Midpoint between the silence level and the sound level. */
export function computeGate(silenceLevel: number, soundLevel: number): number {
  return (silenceLevel + soundLevel) / 2;
}

/** HYSTERESIS_FRACTION of the distance from the silence level up to the gate. */
export function computeHysteresisMargin(silenceLevel: number, gate: number): number {
  return HYSTERESIS_FRACTION * (gate - silenceLevel);
}

export function finishCalibration(
  silenceSamples: readonly number[],
  soundSamples: readonly number[],
): CalibrationResult {
  if (silenceSamples.length < MIN_PHASE_SAMPLES || soundSamples.length < MIN_PHASE_SAMPLES) {
    return { ok: false, reason: 'insufficient-samples' };
  }
  const silenceLevel = summarize(silenceSamples);
  const soundLevel = summarize(soundSamples);
  if (soundLevel - silenceLevel < MIN_SEPARATION) {
    return { ok: false, reason: 'insufficient-separation' };
  }
  const gate = computeGate(silenceLevel, soundLevel);
  const hysteresisMargin = computeHysteresisMargin(silenceLevel, gate);
  return { ok: true, gate, hysteresisMargin, silenceLevel, soundLevel };
}

/**
 * Moves the gate between silenceLevel (sensitivity 0) and soundLevel
 * (sensitivity 1). Sensitivity is clamped to 0..1 and the result is clamped
 * to the silence..sound range. Never decreases as sensitivity increases.
 */
export function applySensitivity(
  silenceLevel: number,
  soundLevel: number,
  sensitivity: number,
): number {
  const s = Number.isNaN(sensitivity) ? 0 : Math.min(1, Math.max(0, sensitivity));
  const gate = silenceLevel + s * (soundLevel - silenceLevel);
  const lo = Math.min(silenceLevel, soundLevel);
  const hi = Math.max(silenceLevel, soundLevel);
  return Math.min(hi, Math.max(lo, gate));
}

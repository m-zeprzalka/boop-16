import { describe, it, expect } from 'vitest';
import { finishCalibration, MIN_SEPARATION } from '../../skeleton/src/adapters/calibration';

const fill = (v: number, n: number): number[] => new Array<number>(n).fill(v);

describe('finishCalibration', () => {
  it('accepts exactly the minimum separation and rejects just below it', () => {
    // Low on purpose: a child's quiet voice or a soft blow is enough to calibrate.
    expect(MIN_SEPARATION).toBe(0.03);
    // Silence at 0 keeps the RMS exact, so the difference is exactly 0.03.
    expect(finishCalibration(fill(0, 10), fill(0.03, 10)).ok).toBe(true);
    expect(finishCalibration(fill(0, 10), fill(0.029, 10))).toEqual({
      ok: false,
      reason: 'insufficient-separation',
    });
  });

  it('accepts exactly 10 samples and rejects 9 in either phase', () => {
    expect(finishCalibration(fill(0.1, 10), fill(0.6, 10)).ok).toBe(true);
    expect(finishCalibration(fill(0.1, 9), fill(0.6, 10))).toEqual({
      ok: false,
      reason: 'insufficient-samples',
    });
    expect(finishCalibration(fill(0.1, 10), fill(0.6, 9))).toEqual({
      ok: false,
      reason: 'insufficient-samples',
    });
  });

  it('computes gate and margin for a worked example', () => {
    const r = finishCalibration(fill(0.2, 10), fill(0.6, 10));
    if (!r.ok) throw new Error('expected success');
    expect(r.gate).toBeCloseTo(0.4, 10);
    expect(r.hysteresisMargin).toBeCloseTo(0.06, 10);
  });
});

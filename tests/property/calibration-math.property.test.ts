import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import {
  MIN_PHASE_SAMPLES,
  MIN_SEPARATION,
  applySensitivity,
  computeGate,
  computeHysteresisMargin,
  finishCalibration,
} from '../../skeleton/src/adapters/calibration';

const level = fc.double({ min: 0, max: 1, noNaN: true });

const separatedArb = fc
  .tuple(level, level)
  .filter(([silence, sound]) => sound - silence >= MIN_SEPARATION);

const samples = (value: number, length: number): number[] => new Array<number>(length).fill(value);

describe('calibration math properties', () => {
  // Feature: signal-engine, Property 15: Calibration gate midpoint and margin
  // Validates: Requirements 9.3, 9.4, 9.7, 14.2
  it('gate lies strictly between the levels and gate minus margin stays above silence', () => {
    fc.assert(
      fc.property(separatedArb, ([silence, sound]) => {
        const gate = computeGate(silence, sound);
        const margin = computeHysteresisMargin(silence, gate);
        expect(gate).toBeGreaterThan(silence);
        expect(gate).toBeLessThan(sound);
        expect(margin).toBeGreaterThan(0);
        expect(gate - margin).toBeGreaterThan(silence);
      }),
      { numRuns: 200 },
    );
  });

  // Feature: signal-engine, Property 16: Calibration failure preserves the previous gate
  // Validates: Requirements 9.5, 9.6
  it('fails without a gate when separation is too small', () => {
    fc.assert(
      fc.property(
        level,
        fc.double({ min: -1, max: MIN_SEPARATION - 0.01, noNaN: true }),
        fc.integer({ min: MIN_PHASE_SAMPLES, max: 40 }),
        fc.integer({ min: MIN_PHASE_SAMPLES, max: 40 }),
        (silence, delta, nSilence, nSound) => {
          const sound = Math.min(1, Math.max(0, silence + delta));
          fc.pre(sound - silence < MIN_SEPARATION - 0.005);
          const result = finishCalibration(samples(silence, nSilence), samples(sound, nSound));
          expect(result.ok).toBe(false);
          expect(result).not.toHaveProperty('gate');
        },
      ),
      { numRuns: 200 },
    );
  });

  it('fails without a gate when either phase has fewer than 10 samples', () => {
    fc.assert(
      fc.property(
        fc.array(level, { maxLength: MIN_PHASE_SAMPLES - 1 }),
        fc.array(level, { minLength: MIN_PHASE_SAMPLES, maxLength: 30 }),
        fc.boolean(),
        (few, many, fewIsSilence) => {
          const result = fewIsSilence ? finishCalibration(few, many) : finishCalibration(many, few);
          expect(result.ok).toBe(false);
          expect(result).not.toHaveProperty('gate');
        },
      ),
      { numRuns: 200 },
    );
  });

  // Feature: signal-engine, Property 17: Sensitivity adjustment stays in range and moves monotonically
  // Validates: Requirements 9.9
  it('keeps the gate within silence..sound and never lowers it as sensitivity rises', () => {
    fc.assert(
      fc.property(
        separatedArb,
        fc.double({ min: 0, max: 1, noNaN: true }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        ([silence, sound], a, b) => {
          const lo = Math.min(a, b);
          const hi = Math.max(a, b);
          const gLo = applySensitivity(silence, sound, lo);
          const gHi = applySensitivity(silence, sound, hi);
          expect(gLo).toBeGreaterThanOrEqual(silence);
          expect(gLo).toBeLessThanOrEqual(sound);
          expect(gHi).toBeGreaterThanOrEqual(silence);
          expect(gHi).toBeLessThanOrEqual(sound);
          expect(gHi).toBeGreaterThanOrEqual(gLo);
        },
      ),
      { numRuns: 200 },
    );
  });
});

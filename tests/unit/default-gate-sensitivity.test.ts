import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { defaultGateForSensitivity } from '../../skeleton/src/console/calibration-wizard';
import { DEFAULT_GATE_SETTINGS } from '../../skeleton/src/adapters/sound-adapter';
import { DEFAULT_CONSOLE_SETTINGS } from '../../skeleton/src/settings/console-settings';

describe('the microphone sensitivity without a calibration', () => {
  it('the default sensitivity gives the default gate', () => {
    const g = defaultGateForSensitivity(DEFAULT_CONSOLE_SETTINGS.sensitivity);
    expect(g.gate).toBeCloseTo(DEFAULT_GATE_SETTINGS.gate, 12);
    expect(g.hysteresisMargin).toBeCloseTo(DEFAULT_GATE_SETTINGS.hysteresisMargin, 12);
  });

  it('100 needs half as loud a sound, 0 three times as loud', () => {
    expect(defaultGateForSensitivity(100).gate).toBeCloseTo(DEFAULT_GATE_SETTINGS.gate / 2, 12);
    expect(defaultGateForSensitivity(0).gate).toBeCloseTo(DEFAULT_GATE_SETTINGS.gate * 3, 12);
  });

  it('higher sensitivity never needs a louder sound; the margin stays under the gate; bad input is the default', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 100 }), fc.integer({ min: 0, max: 100 }), (a, b) => {
        const [lo, hi] = a <= b ? [a, b] : [b, a];
        expect(defaultGateForSensitivity(hi).gate).toBeLessThanOrEqual(defaultGateForSensitivity(lo).gate);
        const g = defaultGateForSensitivity(a);
        expect(g.gate).toBeGreaterThan(0);
        expect(g.hysteresisMargin).toBeLessThan(g.gate);
      }),
    );
    expect(defaultGateForSensitivity(Number.NaN)).toEqual(defaultGateForSensitivity(DEFAULT_CONSOLE_SETTINGS.sensitivity));
    expect(defaultGateForSensitivity(500)).toEqual(defaultGateForSensitivity(100));
    expect(defaultGateForSensitivity(-5)).toEqual(defaultGateForSensitivity(0));
  });
});

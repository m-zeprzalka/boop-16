import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { STEPPER_LADDERS, canStep, stepValue, type StepperField } from '../../skeleton/src/console/panel-stepper';
import { DEFAULT_CONSOLE_SETTINGS, clampConsoleSettings, type ConsoleSettings } from '../../skeleton/src/settings/console-settings';

const FIELDS = Object.keys(STEPPER_LADDERS) as StepperField[];

/** The setting `field` clamped from `value` (the repetition count only counts with the automatic length off). */
function clamped(field: StepperField, value: number): number {
  const settings = { ...DEFAULT_CONSOLE_SETTINGS, repetitionsAuto: false, [field]: value } as ConsoleSettings;
  return clampConsoleSettings(settings)[field];
}

describe('panel steppers: the ladders', () => {
  it('every ladder is strictly increasing whole numbers from the setting\'s minimum to its maximum', () => {
    for (const field of FIELDS) {
      const ladder = STEPPER_LADDERS[field];
      expect(ladder.every(Number.isInteger), field).toBe(true);
      for (let i = 1; i < ladder.length; i++) expect(ladder[i]!, field).toBeGreaterThan(ladder[i - 1]!);
      expect(ladder[0], field).toBe(clamped(field, -1e6));
      expect(ladder[ladder.length - 1], field).toBe(clamped(field, 1e6));
      for (const v of ladder) expect(clamped(field, v), `${field} ${v}`).toBe(v);
    }
  });

  it('every default value is on its ladder, and every value is a few presses away', () => {
    for (const field of FIELDS) {
      expect(STEPPER_LADDERS[field], field).toContain(DEFAULT_CONSOLE_SETTINGS[field]);
      expect(STEPPER_LADDERS[field].length, field).toBeLessThanOrEqual(40);
    }
    // The two alphabets are reachable as a game's length.
    expect(STEPPER_LADDERS.repetitionTarget).toEqual(expect.arrayContaining([26, 32]));
  });

  it('a press moves one ladder step and stops at the ends', () => {
    const volume = STEPPER_LADDERS.volume;
    expect(stepValue(volume, 50, 1)).toBe(60);
    expect(stepValue(volume, 50, -1)).toBe(40);
    expect(stepValue(volume, 100, 1)).toBe(100);
    expect(stepValue(volume, 0, -1)).toBe(0);
    expect(canStep(volume, 100, 1)).toBe(false);
    expect(canStep(volume, 100, -1)).toBe(true);
    expect(canStep(volume, 0, -1)).toBe(false);
    // A value from a link that is not on the ladder moves to the nearest ladder value that way.
    expect(stepValue(volume, 55, 1)).toBe(60);
    expect(stepValue(volume, 55, -1)).toBe(50);
    expect(stepValue(STEPPER_LADDERS.repetitionTarget, 30, 1)).toBe(32);
    expect(stepValue(STEPPER_LADDERS.holdThresholdMs, 300, 1)).toBe(400);
    expect(stepValue(volume, Number.NaN, 1)).toBe(100);
  });

  it('the panel has no slider and no wheel handler: a drag or a scroll never changes a value', () => {
    const source = readFileSync(join(__dirname, '..', '..', 'skeleton/src/console/therapist-panel-view.ts'), 'utf8');
    expect(source).not.toMatch(/type\s*=\s*['"]range['"]|input\[type=range\]/);
    expect(source).not.toMatch(/['"]wheel['"]|onwheel/);
    expect(source).toContain('buildStepper(');
  });
});

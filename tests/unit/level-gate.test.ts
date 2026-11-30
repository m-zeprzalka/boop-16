import { describe, it, expect } from 'vitest';
import { applyHysteresis } from '../../skeleton/src/adapters/level-gate';

describe('applyHysteresis', () => {
  const settings = { gate: 0.5, hysteresisMargin: 0.25 };

  it('follows a worked example', () => {
    // [level, expected state]: off until 0.5, stays on down to 0.25.
    const steps: Array<[number, boolean]> = [
      [0.1, false],
      [0.49, false],
      [0.5, true],
      [0.4, true],
      [0.26, true],
      [0.25, false],
      [0.4, false],
      [0.6, true],
    ];
    let state = false;
    for (const [level, expected] of steps) {
      state = applyHysteresis(state, level, settings);
      expect(state).toBe(expected);
    }
  });
});

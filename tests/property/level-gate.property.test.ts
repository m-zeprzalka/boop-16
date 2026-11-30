import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { applyHysteresis } from '../../skeleton/src/adapters/level-gate';

// Gate in (0,1], margin in [0, gate].
const settingsArb = fc
  .tuple(fc.double({ min: 0.01, max: 1, noNaN: true }), fc.double({ min: 0, max: 1, noNaN: true }))
  .map(([gate, f]) => ({ gate, hysteresisMargin: f * gate }));

const levelsArb = fc.array(fc.double({ min: 0, max: 1, noNaN: true }), { maxLength: 60 });

describe('level gate properties', () => {
  // Feature: signal-engine, Property 14: Hysteresis conversion mechanism
  // Validates: Requirements 8.6, 8.7, 8.8
  it('turns on at the gate, off at gate minus margin, and holds in between', () => {
    fc.assert(
      fc.property(settingsArb, levelsArb, fc.boolean(), (settings, levels, initial) => {
        let state = initial;
        const offAt = settings.gate - settings.hysteresisMargin;
        for (const level of levels) {
          const next = applyHysteresis(state, level, settings);
          if (!state && level >= settings.gate) {
            expect(next).toBe(true);
          } else if (state && level <= offAt) {
            expect(next).toBe(false);
          } else {
            expect(next).toBe(state);
          }
          state = next;
        }
      }),
      { numRuns: 200 },
    );
  });
});

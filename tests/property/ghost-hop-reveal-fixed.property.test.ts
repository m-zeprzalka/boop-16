import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { logic } from '../../apps/ghost-hop/logic';
import { NUM_RUNS, runStates, settingsArb, stepsArb } from '../helpers/ghost-hop-arbs';

describe('Ghost Hop: reveal kind and language', () => {
  // Feature: ghost-hop, Property 9: The reveal kind and language are fixed for the run
  // **Validates: Requirements 7.6, 8.10**
  it('keep the values given at create for every step, presses while complete included', () => {
    fc.assert(
      fc.property(settingsArb(fc.integer({ min: 1, max: 8 })), stepsArb(60), (settings, steps) => {
        for (const state of runStates(settings, steps)) {
          expect(state.reveal).toBe(settings.stepReveal);
          expect(state.language).toBe(settings.language);
        }
        // The value a game sees is fixed at create; new settings reach only a new state.
        expect(logic.create(settings).reveal).toBe(settings.stepReveal);
      }),
      NUM_RUNS,
    );
  });
});

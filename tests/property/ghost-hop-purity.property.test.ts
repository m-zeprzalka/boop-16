import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { logic } from '../../apps/ghost-hop/logic';
import { NUM_RUNS, deepFreeze, elapsedArb, eventArb, reachableStateArb } from '../helpers/ghost-hop-arbs';

describe('Ghost Hop: purity', () => {
  // Feature: ghost-hop, Property 3: Update is pure (input state unchanged)
  // **Validates: Requirements 21.1, 21.2**
  it('update returns a new state and leaves its input state and events unchanged', () => {
    fc.assert(
      fc.property(reachableStateArb(), fc.array(eventArb, { maxLength: 10 }), elapsedArb, (state, events, dt) => {
        const stateBefore = structuredClone(state);
        const eventsBefore = structuredClone(events);
        // Frozen inputs: any write throws in strict mode.
        const next = logic.update(deepFreeze(state), deepFreeze(events), dt);
        expect(next).not.toBe(state);
        expect(state).toEqual(stateBefore);
        expect(events).toEqual(eventsBefore);
        // Same input, same output: the state changes only through events and elapsed time.
        expect(logic.update(state, events, dt)).toEqual(next);
      }),
      NUM_RUNS,
    );
  });
});

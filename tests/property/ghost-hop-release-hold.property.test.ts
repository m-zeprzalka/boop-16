import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { logic } from '../../apps/ghost-hop/logic';
import { NUM_RUNS, elapsedArb, eventArb, reachableStateArb, releaseOrHoldArb } from '../helpers/ghost-hop-arbs';

describe('Ghost Hop: release and hold', () => {
  // Feature: ghost-hop, Property 2: Release and hold events change nothing
  // **Validates: Requirements 4.1, 4.2**
  it('a list of only release and hold events gives the same state as no events', () => {
    fc.assert(
      fc.property(reachableStateArb(), fc.array(releaseOrHoldArb, { maxLength: 10 }), elapsedArb, (state, events, dt) => {
        expect(logic.update(state, events, dt)).toEqual(logic.update(state, [], dt));
      }),
      NUM_RUNS,
    );
  });

  // Feature: ghost-hop, Property 2: Release and hold events change nothing
  // **Validates: Requirements 4.1, 4.2**
  it('leaving every release and hold out of a mixed list gives the same state', () => {
    fc.assert(
      fc.property(reachableStateArb(), fc.array(eventArb, { maxLength: 12 }), elapsedArb, (state, events, dt) => {
        const pressesOnly = events.filter((e) => e.type === 'press');
        expect(logic.update(state, events, dt)).toEqual(logic.update(state, pressesOnly, dt));
      }),
      NUM_RUNS,
    );
  });
});

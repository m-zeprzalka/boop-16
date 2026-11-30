import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import {
  reduceDownSources,
  type DownSourceAction,
  type DownSourceId,
} from '../../skeleton/src/adapters/press-adapter';

const idArb = fc.constantFrom('key:Space', 'key:KeyA', 'key:Enter', 'pointer:0', 'pointer:1', 'pointer:7');

const actionArb: fc.Arbitrary<DownSourceAction> = fc.oneof(
  fc.record({ id: idArb, down: fc.boolean() }),
  fc.constant<DownSourceAction>({ type: 'release-all' }),
);

describe('press adapter properties', () => {
  // Feature: signal-engine, Property 20: Press adapter down-source reducer
  // Validates: Requirements 7.1, 7.2, 7.3, 7.4, 7.5
  it('is non-empty iff a source is down, and release-all always empties it', () => {
    fc.assert(
      fc.property(fc.array(actionArb, { maxLength: 80 }), (actions) => {
        let state: ReadonlySet<DownSourceId> = new Set();
        const held = new Map<DownSourceId, boolean>();
        for (const action of actions) {
          const before = new Set(state);
          state = reduceDownSources(state, action);
          expect(new Set(before)).toEqual(before); // input not mutated
          if ('type' in action) {
            held.clear();
            expect(state.size).toBe(0);
          } else {
            held.set(action.id, action.down);
          }
          const anyDown = [...held.values()].some(Boolean);
          expect(state.size > 0).toBe(anyDown);
          for (const [id, down] of held) {
            expect(state.has(id)).toBe(down);
          }
        }
      }),
      { numRuns: 200 },
    );
  });
});

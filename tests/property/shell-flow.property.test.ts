import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import {
  createShellFlow,
  reduceShellFlow,
  type ShellEvent,
  type ShellState,
} from '../../skeleton/src/console/shell-flow';

const idArb = fc.string({ minLength: 1, maxLength: 12 });
const eventArb: fc.Arbitrary<ShellEvent> = fc.oneof(
  idArb.map((cartridgeId): ShellEvent => ({ type: 'pick', cartridgeId })),
  fc.constant<ShellEvent>({ type: 'transitionEnd' }),
  fc.constant<ShellEvent>({ type: 'acceptedPress' }),
  fc.constant<ShellEvent>({ type: 'eject' }),
  fc.constant<ShellEvent>({ type: 'summaryDismissed' }),
  idArb.map((cartridgeId): ShellEvent => ({ type: 'startStandalone', cartridgeId })),
);

// Pairs defined in the transition table (startStandalone is defined for every screen).
const defined = (s: ShellState, e: ShellEvent): boolean =>
  e.type === 'startStandalone' ||
  (e.type === 'pick' && s.screen === 'home') ||
  ((e.type === 'transitionEnd' || e.type === 'acceptedPress') && s.screen === 'inserting') ||
  (e.type === 'eject' && (s.screen === 'inserting' || s.screen === 'playing')) ||
  (e.type === 'summaryDismissed' && s.screen === 'summary');

describe('Shell_Flow properties', () => {
  // Feature: console-shell, Property 9: Shell_Flow is a total, single-state function
  // **Validates: Requirements 5.9, 5.10**
  it('Property 9: invariants hold and undefined events are no-ops', () => {
    fc.assert(
      fc.property(fc.array(eventArb, { maxLength: 40 }), (events) => {
        let state = createShellFlow();
        for (const e of events) {
          const next = reduceShellFlow(state, e);
          if (!defined(state, e)) expect(next).toEqual(state);
          expect(['home', 'inserting', 'playing', 'summary']).toContain(next.screen);
          expect(next.cartridgeId !== null).toBe(next.screen !== 'home');
          state = next;
        }
      }),
      { numRuns: 200 },
    );
  });

  // Feature: console-shell, Property 10: Shell_Flow returns to Home after a full cycle
  // **Validates: Requirements 5.11**
  it('Property 10: pick, transitionEnd, eject, summaryDismissed returns to home', () => {
    fc.assert(
      fc.property(idArb, (cartridgeId) => {
        const events: ShellEvent[] = [
          { type: 'pick', cartridgeId },
          { type: 'transitionEnd' },
          { type: 'eject' },
          { type: 'summaryDismissed' },
        ];
        const end = events.reduce(reduceShellFlow, createShellFlow());
        expect(end.screen).toBe('home');
      }),
      { numRuns: 100 },
    );
  });
});

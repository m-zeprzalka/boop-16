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
  fc.constant<ShellEvent>({ type: 'controlChosen' }),
  fc.constant<ShellEvent>({ type: 'eject' }),
  fc.constant<ShellEvent>({ type: 'backToGames' }),
  fc.constant<ShellEvent>({ type: 'replay' }),
  fc.constant<ShellEvent>({ type: 'summaryDismissed' }),
  idArb.map((cartridgeId): ShellEvent => ({ type: 'startStandalone', cartridgeId })),
  idArb.map((cartridgeId): ShellEvent => ({ type: 'switchGame', cartridgeId })),
);

// Pairs defined in the transition table (startStandalone is defined for every screen).
const defined = (s: ShellState, e: ShellEvent): boolean =>
  e.type === 'startStandalone' ||
  (e.type === 'pick' && s.screen === 'home') ||
  ((e.type === 'transitionEnd' || e.type === 'acceptedPress') && s.screen === 'inserting') ||
  (e.type === 'controlChosen' && s.screen === 'choosing') ||
  (e.type === 'eject' && (s.screen === 'inserting' || s.screen === 'choosing' || s.screen === 'playing')) ||
  (e.type === 'backToGames' && s.screen === 'playing') ||
  (e.type === 'replay' && s.screen === 'summary') ||
  (e.type === 'summaryDismissed' && s.screen === 'summary') ||
  (e.type === 'switchGame' && (s.screen === 'summary' || s.screen === 'playing') && e.cartridgeId !== s.cartridgeId);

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
          expect(['home', 'inserting', 'choosing', 'playing', 'summary']).toContain(next.screen);
          // A game is played only after a way to play was chosen (or Play again on a summary).
          if (next.screen === 'playing' && state.screen !== 'playing') {
            expect(['controlChosen', 'replay']).toContain(e.type);
          }
          expect(next.cartridgeId !== null).toBe(next.screen !== 'home');
          state = next;
        }
      }),
      { numRuns: 200 },
    );
  });

  // Feature: console-shell, Property 10: Shell_Flow returns to Home after a full cycle
  // **Validates: Requirements 5.11**
  it('Property 10: pick, transitionEnd, controlChosen, eject, summaryDismissed returns to home', () => {
    fc.assert(
      fc.property(idArb, (cartridgeId) => {
        const events: ShellEvent[] = [
          { type: 'pick', cartridgeId },
          { type: 'transitionEnd' },
          { type: 'controlChosen' },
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

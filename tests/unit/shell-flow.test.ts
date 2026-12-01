import { describe, it, expect } from 'vitest';
import {
  createShellFlow,
  reduceShellFlow,
  type ShellState,
  type ShellScreen,
} from '../../skeleton/src/console/shell-flow';

const at = (screen: ShellScreen, cartridgeId: string | null): ShellState => ({ screen, cartridgeId });

describe('Shell_Flow transitions', () => {
  it('starts at home with no cartridge', () => {
    expect(createShellFlow()).toEqual(at('home', null));
  });
  it('pick at home moves to inserting (5.3)', () => {
    expect(reduceShellFlow(createShellFlow(), { type: 'pick', cartridgeId: 'a' })).toEqual(at('inserting', 'a'));
  });
  it('transitionEnd moves inserting to choosing (5.4, 31.1)', () => {
    expect(reduceShellFlow(at('inserting', 'a'), { type: 'transitionEnd' })).toEqual(at('choosing', 'a'));
  });
  it('acceptedPress skips inserting to choosing (5.5, 31.1)', () => {
    expect(reduceShellFlow(at('inserting', 'a'), { type: 'acceptedPress' })).toEqual(at('choosing', 'a'));
  });
  it('the game starts only when a way to play is chosen (31.3)', () => {
    expect(reduceShellFlow(at('choosing', 'a'), { type: 'controlChosen' })).toEqual(at('playing', 'a'));
    expect(reduceShellFlow(at('choosing', 'a'), { type: 'transitionEnd' })).toEqual(at('choosing', 'a'));
    expect(reduceShellFlow(at('choosing', 'a'), { type: 'acceptedPress' })).toEqual(at('choosing', 'a'));
  });
  it('End during a game moves to the summary (5.7, 32.1)', () => {
    expect(reduceShellFlow(at('playing', 'a'), { type: 'eject' })).toEqual(at('summary', 'a'));
  });
  it('End before the game starts goes straight back to the games (32.2)', () => {
    expect(reduceShellFlow(at('inserting', 'a'), { type: 'eject' })).toEqual(at('home', null));
    expect(reduceShellFlow(at('choosing', 'a'), { type: 'eject' })).toEqual(at('home', null));
  });
  it('"Back to the games" on the completion choice goes home; "Play again" on the summary plays again (32.3)', () => {
    expect(reduceShellFlow(at('playing', 'a'), { type: 'backToGames' })).toEqual(at('home', null));
    expect(reduceShellFlow(at('summary', 'a'), { type: 'replay' })).toEqual(at('playing', 'a'));
  });
  it('a click on another game after the session ended switches straight to its insert (36.1)', () => {
    expect(reduceShellFlow(at('summary', 'a'), { type: 'switchGame', cartridgeId: 'b' })).toEqual(at('inserting', 'b'));
    expect(reduceShellFlow(at('playing', 'a'), { type: 'switchGame', cartridgeId: 'b' })).toEqual(at('inserting', 'b'));
    // Not the same game, and never from the games list, the insert or the choice.
    expect(reduceShellFlow(at('summary', 'a'), { type: 'switchGame', cartridgeId: 'a' })).toEqual(at('summary', 'a'));
    for (const screen of ['home', 'inserting', 'choosing'] as const) {
      const state = at(screen, screen === 'home' ? null : 'a');
      expect(reduceShellFlow(state, { type: 'switchGame', cartridgeId: 'b' })).toEqual(state);
    }
  });
  it('summaryDismissed returns home with no cartridge (5.8, 5.10)', () => {
    expect(reduceShellFlow(at('summary', 'a'), { type: 'summaryDismissed' })).toEqual(at('home', null));
  });
  it('undefined events leave the state unchanged (5.9)', () => {
    expect(reduceShellFlow(at('playing', 'a'), { type: 'pick', cartridgeId: 'b' })).toEqual(at('playing', 'a'));
    expect(reduceShellFlow(createShellFlow(), { type: 'eject' })).toEqual(createShellFlow());
    expect(reduceShellFlow(createShellFlow(), { type: 'controlChosen' })).toEqual(createShellFlow());
    expect(reduceShellFlow(at('playing', 'a'), { type: 'replay' })).toEqual(at('playing', 'a'));
    expect(reduceShellFlow(at('summary', 'a'), { type: 'backToGames' })).toEqual(at('summary', 'a'));
  });
  it.each<ShellState>([
    at('home', null),
    at('inserting', 'x'),
    at('choosing', 'x'),
    at('playing', 'x'),
    at('summary', 'x'),
  ])('startStandalone from %o goes to inserting (16.2)', (s) => {
    expect(reduceShellFlow(s, { type: 'startStandalone', cartridgeId: 'g' })).toEqual(at('inserting', 'g'));
  });
});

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
  it('transitionEnd moves inserting to playing (5.4)', () => {
    expect(reduceShellFlow(at('inserting', 'a'), { type: 'transitionEnd' })).toEqual(at('playing', 'a'));
  });
  it('acceptedPress skips inserting to playing (5.5)', () => {
    expect(reduceShellFlow(at('inserting', 'a'), { type: 'acceptedPress' })).toEqual(at('playing', 'a'));
  });
  it('eject from inserting or playing moves to summary (5.7)', () => {
    expect(reduceShellFlow(at('inserting', 'a'), { type: 'eject' })).toEqual(at('summary', 'a'));
    expect(reduceShellFlow(at('playing', 'a'), { type: 'eject' })).toEqual(at('summary', 'a'));
  });
  it('summaryDismissed returns home with no cartridge (5.8, 5.10)', () => {
    expect(reduceShellFlow(at('summary', 'a'), { type: 'summaryDismissed' })).toEqual(at('home', null));
  });
  it('undefined events leave the state unchanged (5.9)', () => {
    expect(reduceShellFlow(at('playing', 'a'), { type: 'pick', cartridgeId: 'b' })).toEqual(at('playing', 'a'));
    expect(reduceShellFlow(createShellFlow(), { type: 'eject' })).toEqual(createShellFlow());
  });
  it.each<ShellState>([
    at('home', null),
    at('inserting', 'x'),
    at('playing', 'x'),
    at('summary', 'x'),
  ])('startStandalone from %o goes to inserting (16.2)', (s) => {
    expect(reduceShellFlow(s, { type: 'startStandalone', cartridgeId: 'g' })).toEqual(at('inserting', 'g'));
  });
});
